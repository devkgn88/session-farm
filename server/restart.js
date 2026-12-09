// 세션 텃밭 서버 다시 시작 — bin/restart.bat 이 부른다.
// 단계마다 화면과 logs/restart.log 에 남겨서, 안 되면 왜 안 됐는지 바로 보이게 한다.
const fs = require('fs');
const path = require('path');
const { execFileSync, spawn } = require('child_process');

const PORT = Number(process.env.FARM_PORT || 7790);
const BASE = `http://127.0.0.1:${PORT}`;
const APP = path.join(__dirname, '..'); // 앱 폴더
const LOG = path.join(APP, 'logs', 'restart.log');
const NO_LAUNCH = !!process.env.FARM_NO_LAUNCH; // 테스트·설치 프로그램용: 새 창은 안 연다
const STOP_ONLY = process.argv.includes('--stop');  // 설치 프로그램(업데이트·제거)용: 끄기만 한다

function say(msg) {
  console.log('  ' + msg);
  try { fs.mkdirSync(path.dirname(LOG), { recursive: true }); fs.appendFileSync(LOG, `${new Date().toISOString()} ${msg}\n`); } catch {}
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

// 포트를 듣고 있는 프로세스 id (netstat — PowerShell 없이)
function pidOnPort() {
  try {
    const out = execFileSync('netstat', ['-ano', '-p', 'TCP'], { encoding: 'utf8', windowsHide: true });
    for (const line of out.split(/\r?\n/)) {
      const c = line.trim().split(/\s+/);
      if (c.length >= 5 && /LISTEN/i.test(c[3]) && c[1].endsWith(':' + PORT)) return Number(c[4]);
    }
  } catch (e) { say('netstat 실패: ' + e.message); }
  return null;
}
function commandLineOf(pid) {
  try {
    return execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine`],
      { encoding: 'utf8', windowsHide: true, timeout: 15000 }).trim();
  } catch (e) {
    // PowerShell이 막혀 있으면 이름만이라도 확인
    try { return execFileSync('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true }).trim(); }
    catch { say('프로세스 정보 확인 실패: ' + e.message); return ''; }
  }
}
async function getJson(p, opts) {
  // 서버는 POST에 비밀 토큰을 요구한다. 같은 폴더의 .farm-token을 읽어 헤더로 보낸다
  let token = '';
  try { token = fs.readFileSync(path.join(APP, '.farm-token'), 'utf8').trim(); } catch {}
  try { const r = await fetch(BASE + p, { ...opts, headers: { ...(opts?.headers || {}), 'x-farm-token': token }, signal: AbortSignal.timeout(4000) }); return { status: r.status, body: await r.json().catch(() => null) }; }
  catch { return { status: 0, body: null }; }
}

function launch() {
  if (NO_LAUNCH) { say('(테스트: 새 창 열기 생략)'); return; }
  const vbs = path.join(APP, 'bin', 'launch.vbs');
  const p = spawn('wscript.exe', [vbs], { detached: true, stdio: 'ignore', windowsHide: false });
  p.on('error', e => say('텃밭 창 열기 실패: ' + e.message));
  p.unref();
  say('텃밭 창을 여는 중이에요.');
}

(async () => {
  say(`=== ${STOP_ONLY ? '끄기' : '다시 시작'} (포트 ${PORT}) ===`);
  const pid = pidOnPort();
  if (!pid) { say('실행 중인 서버가 없어요.' + (STOP_ONLY ? '' : ' 새로 열게요.')); if (!STOP_ONLY) launch(); return; }
  const cmd = commandLineOf(pid);
  say(`지금 서버: pid ${pid}`);
  if (!/server\.js/i.test(cmd) && !/node\.exe/i.test(cmd)) {
    say(`이 포트는 다른 프로그램이 쓰고 있어서 건드리지 않았어요: ${cmd.slice(0, 200)}`);
    process.exitCode = STOP_ONLY ? 0 : 1; return;
  }
  if (STOP_ONLY) {
    try { execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true }); say(`서버(pid ${pid})를 껐어요.`); }
    catch (e) { say('서버를 못 껐어요: ' + String(e.stderr || e.message).trim()); process.exitCode = 1; }
    return;
  }

  // 1) 새 버전 서버면 안전한 재시작 API 사용 (자라는 중이면 거절)
  const v = await getJson('/api/version');
  if (v.status === 200) {
    const r = await getJson('/api/restart', { method: 'POST' });
    if (r.status === 409) { say('자라는 중이거나 대답을 기다리는 작물이 있어요. 끝난 뒤에 다시 실행해 주세요.'); process.exitCode = 1; return; }
    if (r.status !== 200) { say(`재시작 API 응답 이상 (${r.status}) → 강제로 다시 시작할게요.`); }
    else {
      for (let i = 0; i < 40; i++) {
        await sleep(250);
        const n = await getJson('/api/version');
        if (n.status === 200 && n.body?.startedAt !== v.body?.startedAt) { say('새 서버로 바꿨어요.'); launch(); return; }
      }
      say('새 서버가 안 떠서 강제로 다시 시작할게요.');
    }
  } else {
    say('예전 버전 서버예요 (재시작 기능 없음) → 강제로 끄고 다시 열게요.');
  }

  // 2) 강제: 서버와 그 아래 claude 연결까지 같이 종료 (/T)
  try {
    execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { encoding: 'utf8', windowsHide: true });
    say(`예전 서버(pid ${pid})를 껐어요. 텃밭에 연결된 세션은 다음에 보내면 이어서 열려요.`);
  } catch (e) {
    say('서버를 못 껐어요: ' + String(e.stderr || e.message).trim());
    say('작업 관리자 → 세부 정보에서 node.exe (pid ' + pid + ')를 직접 끝내 주세요.');
    process.exitCode = 1; return;
  }
  for (let i = 0; i < 20 && pidOnPort() === pid; i++) await sleep(250);
  if (pidOnPort() === pid) { say('서버가 아직 안 꺼졌어요. 잠시 후 다시 실행해 주세요.'); process.exitCode = 1; return; }
  launch();
})().catch(e => { say('예상 못 한 오류: ' + (e?.stack || e)); process.exitCode = 1; });
