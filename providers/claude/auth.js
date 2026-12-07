// 로그인 상태 — "로그인됨 / 로그인 필요"만 본다. 끊기면 다시 로그인할 창을 연다.
// ⚠️ 로그인 정보 파일은 열지 않는다. 로그인 여부는 공식 CLI(`claude auth status`)에 묻고,
//    실제로 인증이 실패했는지는 세션 결과·오류 메시지로만 판단한다.
// © 2026 김가남 (Ganam Kim) · MIT License
const { execFile, spawn } = require('child_process');

const STATUS_TTL = 10 * 60 * 1000; // 평소엔 CLI에 10분에 한 번만 묻는다
let statusCache = null;   // { at, loggedIn, method, missing }
let lastAuthError = null; // { at, message } — 실제로 인증 실패가 난 적이 있으면
let loginProc = null;     // 지금 열려 있는 로그인 창 (하나만)

// 지금 바로 묻기 → Promise<loggedIn>
function checkNow(claudeExe) {
  return new Promise(resolve => {
    if (!claudeExe) { statusCache = { at: Date.now(), loggedIn: null, method: null, missing: true }; return resolve(null); }
    const done = (err, out) => {
      try {
        const j = JSON.parse(out);
        statusCache = { at: Date.now(), loggedIn: !!j.loggedIn, method: typeof j.authMethod === 'string' ? j.authMethod : null };
        if (j.loggedIn && lastAuthError && Date.now() - lastAuthError.at > 5000) lastAuthError = null; // 다시 로그인했으면 실패 기록 지움
      } catch { statusCache = { at: Date.now(), loggedIn: err ? false : null, method: null }; }
      resolve(statusCache.loggedIn);
    };
    try { execFile(claudeExe, ['auth', 'status', '--json'], { timeout: 15000, windowsHide: true }, done); }
    catch (e) { done(e, ''); } // 실행 자체가 안 되면(경로 이상 등) 서버가 죽지 않고 "로그인 필요"로
  });
}
function refreshStatus(claudeExe, force) {
  if (!force && statusCache && Date.now() - statusCache.at < STATUS_TTL) return;
  statusCache = { at: Date.now(), loggedIn: statusCache?.loggedIn ?? null, method: statusCache?.method ?? null };
  checkNow(claudeExe);
}

// 인증 실패로 보이는지: assistant.error / result errors / auth_status error
const AUTH_RE = /authentication_failed|oauth.*(expired|revoked|invalid)|token.*(expired|revoked)|invalid.*(api[ _-]?key|bearer|credential)|\b401\b|unauthori[sz]ed|please run \/login|not logged in|log ?in again|login expired/i;
function isAuthError(text) { return AUTH_RE.test(String(text || '')); }
function noteAuthError(message) { lastAuthError = { at: Date.now(), message: String(message || '').slice(0, 500) }; }
function noteResult() {} // (예전 버전 호환용 — 만료일은 더 이상 다루지 않는다)

// level: ok(로그인됨) | expired(로그인 필요·인증 실패) | unknown(아직 모름) | missing(claude 실행 파일 없음)
function status(claudeExe) {
  if (process.env.ANTHROPIC_API_KEY) return { kind: 'apikey', level: 'ok', label: 'API 키 사용' };
  refreshStatus(claudeExe);
  if (statusCache?.missing) return { kind: 'login', level: 'missing', loggedIn: null };
  const level = lastAuthError || statusCache?.loggedIn === false ? 'expired' : statusCache?.loggedIn === true ? 'ok' : 'unknown';
  return { kind: 'login', level, loggedIn: statusCache?.loggedIn ?? null, method: statusCache?.method || null, authError: lastAuthError, loggingIn: !!loginProc };
}

// 로그인: 새 창에서 공식 `claude auth login` (브라우저 로그인 → 자동, 또는 원격 PC면 코드 붙여넣기).
// 텃밭이 그 창을 직접 지켜보다가, 창이 끝나는 순간 로그인됐는지 확인해서 화면에 바로 알린다(notify).
//   notify({ t:'auth', phase:'waiting' | 'ok' | 'failed' })
function openLogin(claudeExe, notify = () => {}) {
  if (process.platform !== 'win32' || !claudeExe) return Promise.resolve(false);
  if (loginProc) { notify({ t: 'auth', phase: 'waiting' }); return Promise.resolve(true); } // 이미 열려 있음
  // 로그인이 끝나면 창은 바로 닫히고 텃밭 화면에 "로그인됐어요"가 뜬다. 실패하면 오류를 읽을 수 있게 창을 멈춰 둔다.
  const cmd = `"title Claude login & "${claudeExe}" auth login || pause"`;
  const p = spawn('cmd.exe', ['/c', cmd], { detached: true, stdio: 'ignore', windowsVerbatimArguments: true, windowsHide: false });
  return new Promise(res => {
    p.on('error', () => { loginProc = null; res(false); });
    p.on('spawn', () => {
      loginProc = p;
      notify({ t: 'auth', phase: 'waiting' });
      res(true);
    });
    p.on('exit', async () => {
      loginProc = null;
      const ok = await checkNow(claudeExe);
      notify({ t: 'auth', phase: ok ? 'ok' : 'failed' });
    });
  });
}

module.exports = { status, noteResult, isAuthError, noteAuthError, openLogin };
