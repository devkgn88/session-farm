// 세션 텃밭 — AI 코딩 세션 기록을 읽어 내 PC 화면(127.0.0.1)에 보여주고, 텃밭에서 직접 질문도 보내는 서버.
// © 2026 김가남 (Ganam Kim) · MIT License
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
// 앱 폴더 = server/의 한 단계 위. 화면(public)·AI 부품(providers)·설정·기록은 앱 폴더에 있다
const APP = path.join(__dirname, '..');
const providers = require('../providers'); // 🔌 AI 연결 부품 (지금은 Claude)
const ai = providers.ai;
const security = require('./security'); // 울타리: 보내기 전 검사·이름표
const { flash, windowOpen } = require('./flash');
const { registerProtocol } = require('./protocol');
const { pickFolder } = require('./picker');

const PORT = Number(process.env.FARM_PORT || 7790);
const STATE_FILE = path.join(APP, 'state.json');
const PUBLIC_DIR = path.join(APP, 'public');

// ---------- 보안: 다른 웹사이트가 내 텃밭 서버를 조종하지 못하게 ----------
// 브라우저는 아무 사이트에서나 127.0.0.1로 요청을 보낼 수 있다. 그래서 3겹으로 막는다.
// 1) Host 검사: 주소가 127.0.0.1/localhost:포트일 때만 응답 (DNS 리바인딩 차단)
// 2) 출처 검사: 다른 사이트(Origin·Sec-Fetch-Site)에서 온 /api 요청은 거절
// 3) 비밀 토큰: 상태를 바꾸는 요청(POST)은 텃밭 화면이 받은 쿠키(SameSite=Strict)나
//    같은 폴더의 프로그램(restart.js)이 읽는 헤더 토큰이 있어야 통과
const crypto = require('crypto');
const TOKEN_FILE = path.join(APP, '.farm-token');
const TOKEN = (() => {
  try { const t = fs.readFileSync(TOKEN_FILE, 'utf8').trim(); if (/^[0-9a-f]{64}$/.test(t)) return t; } catch {}
  const t = crypto.randomBytes(32).toString('hex');
  try { fs.writeFileSync(TOKEN_FILE, t); } catch {}
  return t;
})();
const OK_HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
const OK_ORIGINS = new Set([...OK_HOSTS].map(h => 'http://' + h));
const sameToken = v => typeof v === 'string' && v.length === TOKEN.length && crypto.timingSafeEqual(Buffer.from(v), Buffer.from(TOKEN));
const cookieToken = req => (String(req.headers.cookie || '').match(/(?:^|;\s*)farm_token=([0-9a-f]{64})/) || [])[1];
function guard(req, url) {
  if (!OK_HOSTS.has(String(req.headers.host || '').toLowerCase())) return 'host';
  if (!url.pathname.startsWith('/api/')) return null;
  const origin = req.headers.origin;
  if (origin && !OK_ORIGINS.has(origin)) return 'origin';
  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') return 'site';
  if (req.method !== 'GET' && req.method !== 'HEAD' && !sameToken(cookieToken(req)) && !sameToken(req.headers['x-farm-token'])) return 'token';
  return null;
}
const IDLE_EXIT_MS = 3 * 60 * 1000; // 창을 닫아 폴링이 끊기고 연결된 세션도 없으면 서버 종료
const STARTED_AT = Date.now();
const PKG = (() => { try { return JSON.parse(fs.readFileSync(path.join(APP, 'package.json'), 'utf8')); } catch { return {}; } })();
// 서버 쪽 코드 — 이게 서버 시작 뒤에 바뀌었으면 "새 버전 적용" 버튼을 띄운다 (public/은 새로고침이면 바로 반영)
// 서버가 읽는 파일이 바뀌면 '새 버전 적용' — providers/ 아래는 폴더째 훑어서 새 연결 부품이 생겨도 빠지지 않게
function serverFiles() {
  const out = [path.join(APP, 'package.json')];
  const walk = d => { let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch {} for (const e of es) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith('.js')) out.push(p); } };
  walk(__dirname); walk(path.join(APP, 'providers'));
  return out;
}
const codeMtime = () => Math.max(...serverFiles().map(f => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } }));

// ---------- 설정 / 상태 ----------

function loadState() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { return { sessions: {} }; }
}
function saveState(st) {
  fs.writeFileSync(STATE_FILE, JSON.stringify(st, null, 2));
}

function view(s, st, now) {
  const age = (now - s.mtimeMs) / 86400000;
  const run = ai.findRun(s.id);
  // 튕김 기록: 프로세스가 죽었거나(crashed) 턴이 실패(보안 훅 차단·오류 result)한 경우. 새 질문을 보내면 지워진다
  const c = ai.getCrashes()[s.id];
  const crash = c ? { ...c, alive: !!run } : null;
  const status = run
    ? (run.pending.size ? 'waiting' : run.busy ? 'growing' : crash ? 'crashed' : 'done')
    : crash ? 'crashed' : ai.statusOf(s, now);
  return {
    id: s.id, project: s.project, cwd: s.cwd, title: s.title, renamed: !!s.customTitle,
    status, inFarm: !!run, crash,
    // 터미널에서 최근에 움직인 세션은 텃밭에서 동시에 보내지 않도록 잠근다
    // 지금 터미널 등 텃밭 밖에서 열려 있으면 텃밭에선 못 보낸다 (두 곳에서 쓰면 기록이 꼬임)
    openIn: !run ? ai.openElsewhere().get(s.id) || null : null,
    lastEntrypoint: s.lastEntrypoint,
    mtimeMs: s.mtimeMs, lastActivityMs: s.lastActivityTs ? Date.parse(s.lastActivityTs) : null, firstTs: s.firstTs, lastPromptTs: s.lastPromptTs, lastAnswerTs: s.lastAnswerTs,
    firstPrompt: s.prompts[0]?.text || '', lastPrompt: s.prompts.at(-1)?.text || '',
    prompts: s.prompts.map(p => ({ ts: p.ts, text: p.text.slice(0, 300) })),
    lastAnswer: s.lastAnswer, editedFiles: s.editedFiles, commits: s.commits,
    // 보안 검사 훅 메시지: 마지막 질문 뒤에 온 것만
    shieldMsgs: (ai.getShieldMsgs?.()[s.id] || []).filter(x => !s.lastPromptTs || x.at >= Date.parse(s.lastPromptTs) - 5000).map(x => x.text),
    lastShield: s.turns.at(-1) && (s.turns.at(-1).blocked || s.turns.at(-1).masked) ? { blocked: s.turns.at(-1).blocked || null, masked: s.turns.at(-1).masked || 0 } : null,
    daysLeft: Math.max(0, Math.ceil(ai.retentionDays - age)),
    mark: st.sessions[s.id] || null,
    model: s.lastModel, tokens: s.tokens,
  };
}

// ---------- HTTP ----------
let lastHit = Date.now();
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.ico': 'image/x-icon', '.png': 'image/png' };

function send(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : security.restoreJson(JSON.stringify(body))); // 화면에는 이름표 대신 원래 값
}

function readBody(req) {
  return new Promise(r => { const cs = []; req.on('data', c => cs.push(c)); req.on('end', () => { try { r(JSON.parse(Buffer.concat(cs).toString('utf8') || '{}')); } catch { r({}); } }); });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const blocked = guard(req, url);
  if (blocked) {
    console.warn(`[보안] 막음(${blocked}) ${req.method} ${url.pathname} host=${req.headers.host} origin=${req.headers.origin || '-'}`);
    return send(res, 403, { error: '텃밭 화면에서 온 요청이 아니라서 막았어요. 창을 새로고침(F5)해 주세요.', blocked, reload: blocked === 'token' });
  }
  lastHit = Date.now();

  if (url.pathname === '/api/session') {
    // 한 세션의 전체 대화(질문별 답변) — 목록 폴링과 분리해 선택했을 때만 내려준다
    const s = ai.collect().find(x => x.id === url.searchParams.get('id'));
    return s ? send(res, 200, { id: s.id, mtimeMs: s.mtimeMs, turns: s.turns }) : send(res, 404, { error: 'not found' });
  }

  if (url.pathname === '/api/sessions') {
    const now = Date.now(), st = loadState();
    const sessions = ai.collect().map(s => view(s, st, now));
    // 세션 id를 받기 전에 문제가 생긴 새 작물(기록 없음)도 따로 내려준다
    const known = new Set(sessions.map(s => s.id));
    const orphanCrashes = Object.entries(ai.getCrashes()).filter(([k]) => !known.has(k)).map(([key, c]) => ({ key, ...c }));
    return send(res, 200, { now, retentionDays: ai.retentionDays, sessions, orphanCrashes });
  }

  if (url.pathname === '/api/crash/dismiss' && req.method === 'POST') {
    const { id } = await readBody(req);
    ai.clearCrash(id);
    return send(res, 200, { ok: true });
  }

  if (url.pathname === '/api/log') {
    // 세션 로그(logs/<id>.log) — 튕긴 이유 자세히 보기
    const id = url.searchParams.get('id') || '';
    if (!/^[0-9A-Za-z._-]{1,80}$/.test(id)) return send(res, 400, 'bad id', 'text/plain; charset=utf-8');
    const text = ai.readLog(id);
    return text == null ? send(res, 404, '로그가 없어요.', 'text/plain; charset=utf-8') : send(res, 200, text.slice(-200000), 'text/plain; charset=utf-8');
  }

  if (url.pathname === '/api/rename' && req.method === 'POST') {
    // 세션 이름 바꾸기 — Claude Code와 같은 방식이라 터미널 /resume 목록에도 이 이름이 보인다
    const { id, title } = await readBody(req);
    if (!/^[0-9a-f-]{36}$/.test(id || '')) return send(res, 400, { error: 'bad id' });
    const t = String(title || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!t) return send(res, 400, { error: '이름이 비었어요.' });
    const s = ai.collect().find(x => x.id === id);
    if (!s) return send(res, 404, { error: '세션을 찾을 수 없어요.' });
    try { await ai.rename(id, t, s.cwd); } catch (e) { return send(res, 500, { error: '이름을 못 바꿨어요: ' + String(e.message || e).slice(0, 200) }); }
    return send(res, 200, { ok: true, title: t });
  }

  if (url.pathname === '/api/mark' && req.method === 'POST') {
    const { id, mark } = await readBody(req);
    if (!/^[0-9a-f-]{36}$/.test(id || '')) return send(res, 400, { error: 'bad id' });
    // 텃밭에 연결된 채 쉬고 있으면 연결도 닫는다 (안 닫으면 밭에 계속 남음). 자라는 중·대답 대기 중이면 거절
    if (mark === 'harvested') {
      const run = ai.findRun(id);
      if (run && (run.busy || run.pending.size)) return send(res, 409, { error: 'busy', message: '아직 자라는 중이거나 대답을 기다리는 작물이에요. 끝난 뒤에 수확해 주세요.' });
      if (run) ai.close(run.key, 'user');
    }
    const st = loadState();
    if (mark === 'harvested' || mark === 'pinned') st.sessions[id] = { mark, at: Date.now() };
    else delete st.sessions[id];
    saveState(st);
    // 수확·고정 기록을 남겨 둔다 (나중에 "분명 수확했는데?" 할 때 확인용)
    try { fs.mkdirSync(path.join(APP, 'logs'), { recursive: true }); fs.appendFileSync(path.join(APP, 'logs', 'marks.log'), `${new Date().toISOString()} ${mark || 'unmark'} ${id}
`); } catch {}
    return send(res, 200, { ok: true });
  }

  if (url.pathname === '/api/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    res.write(`data: ${security.restoreJson(JSON.stringify({ t: 'snapshot', runs: ai.snapshot() }))}\n\n`);
    ai.listeners.add(res);
    // 15초마다 신호 — 화면은 이게 끊기면(절전 뒤 등) 스스로 다시 연결한다
    const ka = setInterval(() => res.write(`data: {"t":"ping","at":${Date.now()}}\n\n`), 15000);
    req.on('close', () => { clearInterval(ka); ai.listeners.delete(res); });
    return;
  }

  if (url.pathname === '/api/send' && req.method === 'POST') {
    const { id, cwd, prompt, mode, model, secretOk } = await readBody(req);
    if (!prompt || !String(prompt).trim()) return send(res, 400, { error: '질문이 비었어요.' });
    const found = await security.scan(prompt);
    if (found.length && (!secretOk || security.blocksRaw(found))) return send(res, 422, { error: 'secret', message: '비밀키나 개인정보로 보이는 게 있어요.', secrets: found.map(f => ({ type: f.type, preview: f.preview })) });
    let workDir = cwd;
    if (id) {
      const s = ai.collect().find(x => x.id === id);
      if (!s && !ai.findRun(id)) return send(res, 404, { error: '세션을 찾을 수 없어요.' });
      if (s) {
        workDir = s.cwd;
        const v = view(s, loadState(), Date.now());
        if (v.openIn) return send(res, 409, { error: 'elsewhere', message: `이 세션은 지금 ${v.openIn.where}에 열려 있어요. 거기를 닫으면 여기서 이어서 할 수 있어요.` });
      }
    }
    try { return send(res, 200, await ai.send({ sessionId: id || null, cwd: workDir || cwd, prompt: String(prompt), mode, model })); }
    catch (e) { return send(res, 400, { error: String(e.message || e), policy: !!e.policy, original: e.original || '' }); }
  }

  if (url.pathname === '/api/answer' && req.method === 'POST') {
    const { run, reqId, allow, message, answers } = await readBody(req);
    return send(res, ai.answer(run, reqId, { allow, message, answers }) ? 200 : 404, { ok: true });
  }
  if (url.pathname === '/api/mode' && req.method === 'POST') {
    const { run, mode } = await readBody(req);
    try { return send(res, (await ai.setMode(run, mode)) ? 200 : 404, { ok: true }); }
    catch (e) { return send(res, 400, { error: String(e.message || e), policy: !!e.policy, original: e.original || '' }); }
  }
  if (url.pathname === '/api/interrupt' && req.method === 'POST') {
    const { run } = await readBody(req);
    return send(res, (await ai.interrupt(run)) ? 200 : 404, { ok: true });
  }
  if (url.pathname === '/api/close' && req.method === 'POST') {
    const { run } = await readBody(req);
    return send(res, ai.close(run) ? 200 : 404, { ok: true });
  }

  // 📂 새로 심기 작업 폴더: Windows 폴더 선택 창 (경로만 돌려줌)
  if (url.pathname === '/api/pick-folder' && req.method === 'POST') {
    const { start } = await readBody(req);
    return send(res, 200, await pickFolder(typeof start === 'string' ? start : ''));
  }
  // 보내기 전 검사 (울타리 단계에 따라)
  if (url.pathname === '/api/scan' && req.method === 'POST') {
    const { text } = await readBody(req);
    const found = await security.scan(String(text || '').slice(0, 200000));
    return send(res, 200, { found, blocksRaw: security.blocksRaw(found) });
  }
  // [가려서 보내기]: 개인정보·이름은 이름표([이름1] 등)로, 비밀키는 [가림]으로 바꾼 글을 돌려준다
  if (url.pathname === '/api/pseudonymize' && req.method === 'POST') {
    const { text, lang } = await readBody(req);
    const t = String(text || '').slice(0, 200000);
    const r = await security.pseudonymize(t, lang === 'en' ? 'en' : 'ko');
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(r)); // 이건 보낼 글이라 원래 값으로 되돌리지 않는다
  }
  // 🔌 연결 고르기: 목록 / 바꾸기 (바꾸면 서버 다시 시작이 필요)
  if (url.pathname === '/api/providers') {
    if (req.method === 'POST') {
      const { id } = await readBody(req);
      try { return send(res, 200, providers.choose(String(id || ''))); } catch (e) { return send(res, 400, { error: String(e.message || e) }); }
    }
    return send(res, 200, { current: ai.id, list: providers.list() });
  }
  // 울타리 설정: 단계(간편/표준/엄격) · 로그에 질문 남기기 · 외부 스캐너 경로
  if (url.pathname === '/api/security') {
    if (req.method === 'POST') {
      try { return send(res, 200, security.update(await readBody(req))); } catch (e) { return send(res, 400, { error: String(e.message || e) }); }
    }
    return send(res, 200, security.settings());
  }
  if (url.pathname === '/api/config') {
    const seen = new Map();
    for (const s of ai.collect().sort((a, b) => b.mtimeMs - a.mtimeMs)) if (s.cwd && !seen.has(s.cwd.toLowerCase()) && fs.existsSync(s.cwd)) seen.set(s.cwd.toLowerCase(), s.cwd);
    return send(res, 200, { projects: [...seen.values()], bypass: ai.bypassPolicy() });
  }
  if (url.pathname === '/api/policy') {
    // 세션 폴더의 프로젝트 설정까지 포함한 bypass 금지 여부
    const id = url.searchParams.get('id');
    const s = id && ai.collect().find(x => x.id === id);
    const run = id && ai.findRun(id);
    return send(res, 200, { bypass: ai.bypassPolicy(run?.cwd || s?.cwd || null) });
  }

  if (url.pathname === '/api/version') {
    const busy = [...ai.runs.values()].filter(r => r.busy || r.pending.size).length;
    return send(res, 200, { app: PKG.version || '', author: PKG.author || '', startedAt: STARTED_AT, codeMtime: codeMtime(), outdated: codeMtime() > STARTED_AT, connected: ai.runs.size, busy, queued: restartWhenIdle });
  }
  if (url.pathname === '/api/restart' && req.method === 'POST') {
    // 자라는 중·대답 기다리는 세션이 있으면 그 턴이 끝날 때까지 기다렸다가 자동으로 적용 (끊으면 그 턴이 날아감)
    const n = busyCount();
    if (n) { restartWhenIdle = true; return send(res, 202, { queued: true, busy: n }); }
    send(res, 200, { ok: true });
    doRestart();
    return;
  }

  if (url.pathname === '/api/models') {
    return send(res, 200, { models: await ai.models() });
  }
  if (url.pathname === '/api/model' && req.method === 'POST') {
    const { run, model } = await readBody(req);
    try { return send(res, (await ai.setModel(run, model)) ? 200 : 404, { ok: true }); }
    catch (e) { return send(res, 400, { error: String(e.message || e), original: e.original || '' }); }
  }

  if (url.pathname === '/api/flash' && req.method === 'POST') {
    // 작업 표시줄 깜빡이기 (창을 보고 있으면 건너뜀)
    return send(res, 200, { flashed: await flash() });
  }

  if (url.pathname === '/api/usage') {
    // 플랜 한도(캐시, 오래됐으면 뒤에서 새로 받음) + 오늘 모델별 토큰(모든 세션: 터미널·텃밭)
    const force = url.searchParams.get('refresh') === '1';
    const plan = await ai.usage(force); // 처음 한 번은 기다렸다 보여준다 (2초쯤)
    return send(res, 200, { plan, today: ai.todayTokens(ai.collect()) });
  }

  if (url.pathname === '/api/auth') {
    // 로그인 만료일·상태 (토큰 값은 절대 안 내보냄)
    return send(res, 200, ai.authStatus());
  }
  if (url.pathname === '/api/login' && req.method === 'POST') {
    const ok = await ai.openLogin();
    return send(res, ok ? 200 : 500, { ok });
  }


  let file = url.pathname === '/' ? '/index.html' : url.pathname;
  const full = path.normalize(path.join(PUBLIC_DIR, file));
  if (!full.startsWith(PUBLIC_DIR)) return send(res, 403, 'no');
  fs.readFile(full, (err, buf) => {
    if (err) return send(res, 404, 'not found', 'text/plain');
    // 텃밭 화면을 열 때 비밀 토큰 쿠키를 준다 (다른 사이트에서 보낸 요청엔 안 실려 감)
    if (path.extname(full) === '.html') res.setHeader('Set-Cookie', `farm_token=${TOKEN}; Path=/; HttpOnly; SameSite=Strict`);
    send(res, 200, buf, MIME[path.extname(full)] || 'application/octet-stream');
  });
});

// ---------- 새 버전 적용 (서버 재시작) ----------
let restartWhenIdle = false;
const busyCount = () => [...ai.runs.values()].filter(r => r.busy || r.pending.size).length;
function doRestart() {
  // 쉬는 연결은 닫아도 다음에 보내면 이어서 열린다
  for (const r of [...ai.runs.values()]) ai.close(r.key, 'restart');
  // 새 서버를 띄우고(포트가 빌 때까지 기다리게) 나는 종료
  const child = spawn(process.execPath, [path.join(__dirname, 'server.js')], {
    cwd: APP, detached: true, stdio: 'ignore', windowsHide: true, env: { ...process.env, FARM_RESTART: '1' },
  });
  child.unref();
  setTimeout(() => process.exit(0), 800);
}
setInterval(() => { if (restartWhenIdle && !busyCount()) { restartWhenIdle = false; doRestart(); } }, 2000);

// 이미 떠 있으면 그 서버를 쓰고 나는 종료. 단, 재시작으로 떴으면 예전 서버가 비켜줄 때까지 잠깐 재시도
let listenTries = 0;
server.on('error', e => {
  if (e.code === 'EADDRINUSE' && process.env.FARM_RESTART && ++listenTries < 40) return setTimeout(() => server.listen(PORT, '127.0.0.1'), 250);
  if (e.code === 'EADDRINUSE') process.exit(0);
  throw e;
});
server.listen(PORT, '127.0.0.1', () => {
  console.log(`session-farm http://127.0.0.1:${PORT}`);
  // 화면의 [🔌 다시 켜기] 버튼용 sessionfarm:// 링크 (폴더를 옮겨도 켤 때마다 다시 맞춘다)
  if (PORT === 7790) registerProtocol(path.join(APP, 'bin')).catch(() => {});
});
setInterval(() => {
  // 창이 열려 있거나(SSE 연결) 자라는 세션이 있으면 살아 있는다
  if (ai.listeners.size || ai.runs.size) { lastHit = Date.now(); return; }
  if (Date.now() - lastHit <= IDLE_EXIT_MS || exitCheck) return;
  // 창이 절전·백그라운드라 잠깐 조용한 것일 수 있다 → 텃밭 창이 아직 떠 있으면 끄지 않는다
  exitCheck = true;
  windowOpen().then(n => { exitCheck = false; if (n !== 0) lastHit = Date.now(); else process.exit(0); });
}, 15000);
let exitCheck = false;
