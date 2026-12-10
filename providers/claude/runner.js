// 텃밭에서 세션을 직접 키우는 실행기 — Claude Agent SDK(스트리밍 입력 모드).
// © 2026 김가남 (Ganam Kim) · MIT License
// 세션 하나당 claude 프로세스 하나를 열어두고, 후속 질문은 같은 프로세스로 밀어 넣는다.
const crypto = require('crypto');
const auth = require('./auth');
const security = require('../../server/security');
const rules = require('../../server/rules');
const usage = require('./usage');
const fs = require('fs');

const os = require('os');
const path = require('path');

// claude 실행 파일: 어느 PC든 똑같이 — 설치할 때 받은 Claude Agent SDK 안의 claude.exe 하나만 쓴다.
// (세션 실행·로그인·로그인 상태·사용량·모델 목록 모두 이것. PC에 따로 깔린 Claude CLI의 종류·위치·버전과 상관없이 같은 길로 돈다.
//  SDK와 짝이 맞는 버전이라 서로 어긋날 일도 없다. 로그인 정보는 CLI와 같은 곳을 쓰므로 터미널에서 로그인해도 그대로 통한다)
const CLAUDE_EXE = (() => {
  try {
    const pkg = require.resolve(`@anthropic-ai/claude-agent-sdk-${process.platform}-${process.arch}/package.json`);
    const p = path.join(path.dirname(pkg), process.platform === 'win32' ? 'claude.exe' : 'claude');
    return fs.existsSync(p) ? p : null;
  } catch { return null; } // 패키지가 제대로 안 깔림 → 화면에 "Claude 없음"(설치를 다시 하면 됨)
})();
const MODES = ['default', 'acceptEdits', 'plan', 'bypassPermissions'];
const IDLE_CLOSE_MS = 15 * 60 * 1000; // 쉬는 연결은 15분 뒤 자동으로 닫는다
const STDERR_KEEP = 50;               // 세션별로 보관하는 최근 stderr 줄 수
const APP_DIR = path.join(__dirname, '..', '..');
const LOG_DIR = path.join(APP_DIR, 'logs'); // 로그는 앱 폴더의 logs/ (git에 안 올라감)
const CRASH_FILE = path.join(LOG_DIR, 'crashes.json');

// ---------- 로그 ----------
const safeName = k => String(k).replace(/[^0-9A-Za-z._-]/g, '_');
const logFileOf = run => path.join(LOG_DIR, safeName(run.sessionId || run.tempKey) + '.log');
function log(run, text) {
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    const ts = new Date().toISOString();
    fs.appendFileSync(logFileOf(run), String(text).split(/\r?\n/).map(l => `${ts} ${l}`).join('\n') + '\n');
  } catch {}
}
// 새 세션은 session_id를 받기 전까지 임시 key로 쓰다가, 받으면 세션 로그로 합친다
function adoptLog(run, oldKey) {
  try {
    const from = path.join(LOG_DIR, safeName(oldKey) + '.log');
    if (!fs.existsSync(from) || from === logFileOf(run)) return;
    fs.appendFileSync(logFileOf(run), fs.readFileSync(from));
    fs.unlinkSync(from);
  } catch {}
}

// ---------- 튕긴 세션 기록 (서버를 껐다 켜도 남도록 파일에) ----------
// 보안 검사 훅이 남긴 메시지(터미널에선 노란 글씨로 보이는 것) — 세션별 최근 10개, 메모리에만
const shieldMsgs = {};
function noteShield(run, text, event) {
  const k = run.sessionId || run.tempKey;
  (shieldMsgs[k] ||= []).push({ at: Date.now(), text, event });
  if (shieldMsgs[k].length > 10) shieldMsgs[k].shift();
}
const getShieldMsgs = () => shieldMsgs;
// 훅 응답에서 사람에게 보여 줄 말: JSON이면 systemMessage·reason, 아니면 stderr·출력
function hookText(m) {
  let t = '';
  try { const j = JSON.parse(m.stdout || m.output || ''); t = j.systemMessage || j.reason || j.stopReason || j.hookSpecificOutput?.additionalContext || ''; } catch {}
  return String(t || m.stderr || m.output || m.stdout || '').trim().slice(0, 1500);
}
let crashes = (() => { try { return JSON.parse(fs.readFileSync(CRASH_FILE, 'utf8')); } catch { return {}; } })();
function saveCrashes() {
  try { fs.mkdirSync(LOG_DIR, { recursive: true }); fs.writeFileSync(CRASH_FILE, JSON.stringify(crashes, null, 2)); } catch {}
}
function clearCrash(key) { if (key && crashes[key]) { delete crashes[key]; saveCrashes(); } }

// ---------- 로그 정리 ----------
// 로그는 문제가 생겼을 때 원인을 보려고 남기는 것 → 오래된 건 지우고, 큰 건 끝부분만 남긴다.
// - 7일 동안 안 쓴 세션 로그·임시 로그 삭제 (지금 연결 중인 세션은 제외)
// - 한 파일이 1MB를 넘으면 마지막 256KB만 남김 (restart.log·install.log 포함)
// - 7일 지난 튕김 기록 삭제
const LOG_KEEP_DAYS = 7, LOG_MAX = 1024 * 1024, LOG_TAIL = 256 * 1024;
function cleanupLogs() {
  const now = Date.now(), cut = now - LOG_KEEP_DAYS * 86400000;
  const active = new Set([...runs.values()].flatMap(r => [r.sessionId, r.tempKey].filter(Boolean).map(k => safeName(k) + '.log')));
  let removed = 0, trimmed = 0;
  let files = [];
  try { files = fs.readdirSync(LOG_DIR).filter(f => f.endsWith('.log')); } catch { return { removed, trimmed }; }
  for (const f of files) {
    const p = path.join(LOG_DIR, f);
    let st; try { st = fs.statSync(p); } catch { continue; }
    const isSession = !['restart.log', 'install.log', 'marks.log'].includes(f);
    if (isSession && !active.has(f) && st.mtimeMs < cut) { try { fs.unlinkSync(p); removed++; } catch {} continue; }
    if (st.size > LOG_MAX) {
      try {
        const fd = fs.openSync(p, 'r'); const buf = Buffer.alloc(LOG_TAIL);
        fs.readSync(fd, buf, 0, LOG_TAIL, st.size - LOG_TAIL); fs.closeSync(fd);
        const text = buf.toString('utf8'); const cutAt = text.indexOf('\n') + 1; // 줄 중간에서 잘리지 않게
        fs.writeFileSync(p, `${new Date().toISOString()} [정리] 파일이 커서 앞부분을 지웠어요 (원래 ${Math.round(st.size / 1024)}KB)\n` + text.slice(cutAt));
        trimmed++;
      } catch {}
    }
  }
  let changed = false;
  for (const [k, c] of Object.entries(crashes)) if (!c?.endedAt || c.endedAt < cut) { delete crashes[k]; changed = true; }
  if (changed) saveCrashes();
  return { removed, trimmed };
}

// ---------- 정책: bypassPermissions 금지 여부 ----------
// 관리자 정책(managed/remote settings, policy-limits)과 사용자·프로젝트 설정의 disableBypassPermissionsMode를 본다
function managedSettingsFiles() {
  if (process.platform === 'win32') {
    const base = path.join(process.env.ProgramFiles || 'C:\\Program Files', 'ClaudeCode');
    return [path.join(base, 'managed-settings.json')];
  }
  if (process.platform === 'darwin') return ['/Library/Application Support/ClaudeCode/managed-settings.json'];
  return ['/etc/claude-code/managed-settings.json'];
}
const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
function bypassPolicy(cwd) {
  const home = path.join(os.homedir(), '.claude');
  const sources = [
    ...managedSettingsFiles().map(f => ['관리자 정책(managed-settings)', f]),
    ['원격 관리 설정(remote-settings)', path.join(home, 'remote-settings.json')],
    ['사용자 설정', path.join(home, 'settings.json')],
    ...(cwd ? [['프로젝트 설정', path.join(cwd, '.claude', 'settings.json')],
               ['프로젝트 로컬 설정', path.join(cwd, '.claude', 'settings.local.json')]] : []),
  ];
  for (const [label, f] of sources) {
    const j = readJson(f);
    if (j?.permissions?.disableBypassPermissionsMode === 'disable') return { blocked: true, source: label, file: f };
  }
  // policy-limits.json: 조직 제한 목록. bypass 관련 항목이 allowed:false면 막힌 것으로 본다
  const pl = readJson(path.join(home, 'policy-limits.json'));
  for (const [k, v] of Object.entries(pl?.restrictions || {})) {
    if (/bypass|skip_permission|dangerously/i.test(k) && v?.allowed === false) {
      return { blocked: true, source: `조직 제한(policy-limits: ${k})`, file: path.join(home, 'policy-limits.json') };
    }
  }
  return { blocked: false };
}
class ModeError extends Error {
  constructor(message, { policy, original } = {}) { super(message); this.policy = !!policy; this.original = original || ''; }
}

let sdk;
const loadSdk = async () => (sdk ||= await import('@anthropic-ai/claude-agent-sdk'));

// query()에 넘기는 입력 스트림: push한 메시지를 순서대로 흘려보낸다
class Inbox {
  constructor() { this.q = []; this.wait = null; this.closed = false; }
  push(m) { if (this.wait) { const w = this.wait; this.wait = null; w({ value: m, done: false }); } else this.q.push(m); }
  close() { this.closed = true; if (this.wait) { this.wait({ value: undefined, done: true }); this.wait = null; } }
  [Symbol.asyncIterator]() {
    return {
      next: () => this.q.length ? Promise.resolve({ value: this.q.shift(), done: false })
        : this.closed ? Promise.resolve({ value: undefined, done: true })
        : new Promise(r => (this.wait = r)),
    };
  }
}

const runs = new Map();       // key(세션 id, 새 세션은 임시 key) -> run
// 로그 정리: 켤 때 한 번, 그 뒤 6시간마다
setTimeout(() => cleanupLogs(), 5000).unref();
setInterval(() => cleanupLogs(), 6 * 3600 * 1000).unref();
const listeners = new Set();  // SSE 응답들

function broadcast(ev) {
  const line = `data: ${security.restoreJson(JSON.stringify(ev))}\n\n`; // 실시간 답도 이름표 → 원래 값
  for (const res of listeners) res.write(line);
}
function emit(run, ev) { broadcast({ ...ev, run: run.key, sessionId: run.sessionId }); }

function summarize(tool, input = {}) {
  if (input.command) return String(input.command).slice(0, 300);
  if (input.file_path) return String(input.file_path);
  if (input.pattern) return `${input.pattern}${input.path ? ' @ ' + input.path : ''}`;
  if (input.url) return String(input.url);
  if (input.description) return String(input.description);
  if (input.query) return String(input.query);
  return JSON.stringify(input).slice(0, 200);
}
function detailOf(tool, input = {}) {
  if (tool === 'Edit') return { old: String(input.old_string || '').slice(0, 3000), new: String(input.new_string || '').slice(0, 3000) };
  if (tool === 'Write') return { new: String(input.content || '').slice(0, 3000) };
  if (input.command) return { text: [input.description, input.command].filter(Boolean).join('\n\n').slice(0, 3000) };
  return { text: JSON.stringify(input, null, 2).slice(0, 3000) };
}

function publicPerm(p) {
  const { resolve, input, ...rest } = p;
  return rest;
}
function publicRun(run) {
  return {
    key: run.key, sessionId: run.sessionId, cwd: run.cwd, mode: run.mode, model: run.model || 'default', busy: run.busy,
    pending: [...run.pending.values()].map(publicPerm), items: run.items, prompt: run.prompt,
    lastErrors: run.lastErrors || null,
  };
}

function onStderr(run, chunk) {
  const lines = String(chunk).split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) return;
  run.stderr.push(...lines);
  if (run.stderr.length > STDERR_KEEP) run.stderr.splice(0, run.stderr.length - STDERR_KEEP);
  log(run, lines.map(l => '[stderr] ' + l).join('\n'));
}
function snapshot() { return [...runs.values()].map(publicRun); }
function findRun(keyOrSession) {
  return runs.get(keyOrSession) || [...runs.values()].find(r => r.sessionId === keyOrSession);
}

function makeCanUseTool(run) {
  return (tool, input, opts = {}) => new Promise(resolve => {
    const reqId = crypto.randomUUID();
    const kind = tool === 'AskUserQuestion' ? 'ask' : tool === 'ExitPlanMode' ? 'plan' : 'perm';
    const p = {
      reqId, tool, kind, resolve, input,
      title: opts.title || '', reason: opts.decisionReason || '',
      summary: summarize(tool, input), detail: detailOf(tool, input),
      questions: kind === 'ask' ? input.questions : undefined,
      plan: kind === 'plan' ? input.plan : undefined,
      at: Date.now(),
    };
    run.pending.set(reqId, p);
    emit(run, { t: 'perm', perm: publicPerm(p) });
    opts.signal?.addEventListener('abort', () => {
      if (!run.pending.delete(reqId)) return;
      emit(run, { t: 'permDone', reqId });
      resolve({ behavior: 'deny', message: 'aborted' });
    });
  });
}

// 한 턴 마무리: 실패면 "튕김" 기록으로 남겨 작물에 표시한다
function finishTurn(run, { subtype, errors = [], result = '', cost }) {
  if (!run.busy && run.lastResult?.at > (run.lastAction?.at || 0)) return; // 이미 마무리됨
  clearTimeout(run.blockTimer);
  run.busy = false;
  const ok = subtype === 'success' && !errors.length;
  run.lastResult = { subtype, errors, at: Date.now() };
  run.lastErrors = ok ? null : { subtype, errors };
  log(run, `[result] ${subtype}${errors.length ? '\n' + errors.join('\n') : ''}`);
  const authFail = !ok && (run.authFailed || errors.some(auth.isAuthError));
  if (authFail) auth.noteAuthError(errors[0] || run.authFailed);
  const shield = !ok && !authFail ? errors.map(rules.securityBlock).find(Boolean) || null : null;
  if (!ok) recordFailure(run, { kind: authFail ? 'auth' : subtype === 'blocked_by_hook' ? 'blocked' : shield ? 'security' : 'turn-error', shield, message: errors[0] || run.authFailed || subtype });
  run.blocked = null;
  emit(run, { t: 'done', ok, subtype, errors, result: result || '', cost, auth: !!authFail, shield });
  // 로그인이 끊긴 프로세스는 닫는다 → 다시 로그인한 뒤 보내면 새 프로세스가 새 로그인으로 이어서 연다
  if (authFail) { run.authFailed = null; close(run.key, 'auth'); }
}

function failureReason(run, { kind, message, crashed, shield }) {
  return {
    crashed: !!crashed,
    alive: !crashed && runs.has(run.key),
    kind, shield: shield || null, message: String(message || '').slice(0, 1500),
    lastResult: run.lastResult || null,
    notices: run.notices.slice(-5),
    stderrTail: run.stderr.slice(-12),
    mode: run.mode,
    lastAction: run.lastAction || null,
    prompt: security.logPrompts() ? String(run.prompt || '').slice(0, 300) : '', // 질문 내용은 설정에서 허락했을 때만 파일에 남긴다
    endedAt: Date.now(),
    sessionId: run.sessionId, cwd: run.cwd,
    logFile: path.relative(APP_DIR, logFileOf(run)).replace(/\\/g, '/'),
    logKey: safeName(run.sessionId || run.tempKey),
  };
}
function recordFailure(run, info) {
  const reason = failureReason(run, info);
  crashes[run.sessionId || run.tempKey] = reason;
  saveCrashes();
  return reason;
}

async function pump(run) {
  let thrown = null;
  try {
    for await (const m of run.q) {
      run.lastActive = Date.now();
      if (m.type === 'system' && m.subtype === 'init') {
        if (run.detached) continue;
        if (run.sessionId !== m.session_id) {
          if (runs.get(run.key) === run) runs.delete(run.key);
          run.sessionId = m.session_id;
          run.key = m.session_id;
          runs.set(run.key, run);
          adoptLog(run, run.tempKey);
        }
        log(run, `[init] session=${m.session_id} mode=${m.permissionMode} cwd=${run.cwd} claude=${CLAUDE_EXE}`);
        emit(run, { t: 'init', oldKey: run.tempKey });
        continue;
      }
      if (m.type === 'stream_event' && !m.parent_tool_use_id) {
        const e = m.event;
        if (e.type === 'content_block_start' && e.content_block?.type === 'text') run.items.push({ k: 'text', s: '' });
        if (e.type === 'content_block_delta' && e.delta?.type === 'text_delta') {
          const last = run.items.at(-1);
          if (last?.k === 'text') last.s += e.delta.text; else run.items.push({ k: 'text', s: e.delta.text });
          emit(run, { t: 'delta', d: e.delta.text });
        }
        continue;
      }
      if (m.type === 'rate_limit_event') { usage.noteRateLimit(m.rate_limit_info); emit(run, { t: 'usage' }); continue; }
      if (m.type === 'auth_status') {
        log(run, `[auth] authenticating=${m.isAuthenticating}${m.error ? ' error=' + m.error : ''}`);
        if (m.error) run.authFailed = String(m.error).slice(0, 500);
        continue;
      }
      // 훅 실행 기록: 보안 검사 훅이 남긴 메시지만 화면에 보여 준다 (질문을 막는 UserPromptSubmit은 아래 경고 배너로 따로 온다)
      if (m.type === 'system' && (m.subtype === 'hook_started' || m.subtype === 'hook_progress')) continue;
      if (m.type === 'system' && m.subtype === 'hook_response') {
        const text = hookText(m);
        log(run, `[hook] ${m.hook_event} ${m.hook_name || ''} ${m.outcome}${m.exit_code != null ? ' exit=' + m.exit_code : ''}${text ? ' | ' + text : ''}`);
        if (text && m.hook_event !== 'UserPromptSubmit' && rules.securityBlock(text)) {
          noteShield(run, text, m.hook_event);
          const item = { k: 'shield', s: '보안 검사가 메시지를 남겼어요', detail: text, at: Date.now() };
          run.items.push(item); emit(run, { t: 'tool', item });
        }
        continue;
      }
      // 명령 결과가 회사 보안 장비에 가려졌으면 화면에 알린다 (Claude는 가려진 결과만 보고 답한다)
      if (m.type === 'user' && !m.parent_tool_use_id && Array.isArray(m.message?.content)) {
        const masked = m.message.content.filter(b => b.type === 'tool_result' && rules.isMaskedMark(typeof b.content === 'string' ? b.content : JSON.stringify(b.content || ''))).length;
        if (masked) {
          const s = '명령 결과가 회사 보안 장비에 통째로 가려져서, Claude는 그 내용을 못 봤어요';
          const last = run.items.at(-1);
          // 바로 앞에 보안 검사 메시지가 왔으면 한 줄로 합친다 (이유 = 그 메시지)
          if (last?.k === 'shield' && last.detail && !last.masked && Date.now() - last.at < 10000) { last.s = s; last.masked = true; emit(run, { t: 'tool', item: null, refresh: true }); }
          else { const item = { k: 'shield', s, masked: true }; run.items.push(item); emit(run, { t: 'tool', item }); }
        }
        continue;
      }
      if (m.type === 'assistant' && m.error) {
        log(run, `[assistant-error] ${m.error}`);
        if (m.error === 'authentication_failed' || m.error === 'oauth_org_not_allowed') run.authFailed = '로그인 인증 실패 (' + m.error + ')';
      }
      if (m.type === 'assistant' && !m.parent_tool_use_id) {
        for (const b of m.message?.content || []) if (b.type === 'tool_use') {
          const item = { k: 'tool', name: b.name, s: summarize(b.name, b.input) };
          run.items.push(item);
          emit(run, { t: 'tool', item });
        }
        continue;
      }
      // 훅 피드백·경고 배너. UserPromptSubmit 훅(보안 스캔 등)이 질문을 막으면 여기로 사유가 온다
      if (m.type === 'system' && m.subtype === 'informational') {
        log(run, `[notice:${m.level}] ${m.content}`);
        if (m.level === 'warning' || m.prevent_continuation) {
          run.notices.push(String(m.content).slice(0, 1500));
          if (/blocked by hook/i.test(m.content) || m.prevent_continuation) {
            run.blocked = String(m.content).slice(0, 1500);
            // 막힌 질문은 result 없이 끝날 수 있다 → 잠시 기다렸다가 턴을 직접 마무리
            clearTimeout(run.blockTimer);
            run.blockTimer = setTimeout(() => { if (run.busy && run.blocked) finishTurn(run, { subtype: 'blocked_by_hook', errors: [run.blocked] }); }, 3000);
          }
        }
        continue;
      }
      if (m.type === 'system' && m.subtype === 'session_state_changed' && m.state === 'idle' && run.busy && run.blocked) {
        finishTurn(run, { subtype: 'blocked_by_hook', errors: [run.blocked] });
        continue;
      }
      if (m.type === 'result') {
        auth.noteResult(m);
        const errors = m.subtype === 'success' && !m.is_error ? [] : (m.errors?.length ? m.errors : [m.result || m.subtype]).map(e => String(e).slice(0, 1000));
        if (run.blocked && m.subtype === 'success' && !m.result) errors.push(run.blocked); // 막혔는데 빈 성공으로 온 경우
        finishTurn(run, { subtype: errors.length && m.subtype === 'success' ? (run.blocked ? 'blocked_by_hook' : 'error_result') : m.subtype, errors, result: m.result, cost: m.total_cost_usd });
      }
    }
  } catch (err) {
    thrown = err;
    log(run, `[error] ${err?.stack || err}`);
  } finally {
    clearTimeout(run.blockTimer);
    for (const p of run.pending.values()) p.resolve({ behavior: 'deny', message: 'closed' });
    if (runs.get(run.key) === run) runs.delete(run.key);
    if (run.detached) { log(run, '[closed] (떼어낸 연결 정리 끝)'); return; }
    // 우리가 닫은 게 아니면(사용자 [닫기]·유휴 종료 아님) "튕김"으로 남긴다
    const crashed = !run.closing;
    const authDead = crashed && (run.authFailed || auth.isAuthError(thrown?.message) || run.stderr.some(auth.isAuthError));
    if (authDead) auth.noteAuthError(run.authFailed || thrown?.message || run.stderr.find(auth.isAuthError));
    const info = {
      crashed,
      kind: authDead ? 'auth' : run.closing ? run.closing : thrown ? 'exception' : 'exited',
      message: thrown ? String(thrown?.message || thrown) : crashed ? 'claude 프로세스가 예고 없이 끝났어요.' : '',
    };
    const reason = crashed ? recordFailure(run, info) : failureReason(run, info);
    log(run, `[closed] ${reason.kind}${reason.message ? ' — ' + reason.message : ''}`);
    emit(run, { t: 'closed', reason });
  }
}

function userMessage(text) {
  return { type: 'user', message: { role: 'user', content: text }, parent_tool_use_id: null };
}

// 모델 값: 'default'·빈 값이면 Claude Code 기본 모델, 그 외 'sonnet'·'claude-opus-4-8' 같은 값
const cleanModel = m => (typeof m === 'string' && /^[A-Za-z0-9._\[\]-]{1,80}$/.test(m) && m !== 'default') ? m : null;

async function setModel(key, model) {
  const run = findRun(key);
  if (!run) return false;
  const m = cleanModel(model);
  const from = run.model || 'default';
  log(run, `[model] ${from} -> ${m || 'default'} 요청`);
  try { await run.q.setModel(m || undefined); }
  catch (err) {
    const original = String(err?.message || err).slice(0, 1000);
    log(run, `[model] 실패: ${original}`);
    throw new ModeError('모델을 못 바꿨어요', { original });
  }
  run.model = m;
  emit(run, { t: 'model', model: m || 'default' });
  return true;
}

async function send({ sessionId, cwd, prompt, mode, model }) {
  if (!CLAUDE_EXE) throw new Error('Claude 실행 파일을 찾지 못했어요. 세션 텃밭을 다시 설치해 주세요.');
  if (!MODES.includes(mode)) mode = 'default';
  let run = sessionId && findRun(sessionId);
  if (run && (run.closing || run.inbox.closed)) { detach(run, 'stale'); run = null; }
  else if (run && run.busy && !run.pending.size && Date.now() - run.lastActive > STUCK_MS) { detach(run, 'stuck'); run = null; }
  if (run) {
    if (run.busy) throw new Error('아직 자라는 중이에요. 끝나거나 중단한 뒤에 보내세요.');
    if (run.mode !== mode) await setMode(run.key, mode);
    if (model !== undefined && (cleanModel(model) || null) !== (run.model || null)) await setModel(run.key, model);
  } else {
    if (!cwd || !fs.existsSync(cwd)) throw new Error('작업 폴더를 찾을 수 없어요.');
    if (mode === 'bypassPermissions') {
      const pol = bypassPolicy(cwd);
      if (pol.blocked) throw new ModeError(`정책상 '전부 허용' 모드는 못 써요 (${pol.source})`, { policy: true });
    }
    const { query } = await loadSdk();
    const tempKey = sessionId || 'new-' + crypto.randomUUID();
    const inbox = new Inbox();
    run = {
      key: tempKey, tempKey, sessionId: sessionId || null, cwd, mode, inbox,
      busy: false, pending: new Map(), items: [], prompt: '', lastActive: Date.now(),
      model: cleanModel(model), stderr: [], notices: [], lastResult: null, lastErrors: null, closing: null, lastAction: null, blocked: null, authFailed: null,
    };
    log(run, `[start] ${sessionId ? 'resume ' + sessionId : 'new session'} mode=${mode} cwd=${cwd}`);
    run.q = query({
      prompt: inbox,
      options: {
        cwd, resume: sessionId || undefined, permissionMode: mode,
        ...(cleanModel(model) ? { model: cleanModel(model) } : {}),
        allowDangerouslySkipPermissions: true, includePartialMessages: true, includeHookEvents: true, // 보안 검사 훅 메시지를 받으려고
        pathToClaudeCodeExecutable: CLAUDE_EXE,
        // 시작하다 죽는 경우에도 이유를 result.errors로 받도록
        env: { ...process.env, CLAUDE_CODE_STARTUP_FAILURE_RESULTS: '1' },
        stderr: chunk => onStderr(run, chunk),
        canUseTool: makeCanUseTool(run),
      },
    });
    runs.set(run.key, run);
    pump(run);
  }
  clearCrash(run.sessionId); clearCrash(run.tempKey);
  run.busy = true;
  run.items = [];
  run.prompt = prompt;
  run.lastErrors = null;
  run.blocked = null;
  run.lastActive = Date.now();
  run.lastAction = { what: 'send', at: Date.now() };
  log(run, `[send] mode=${run.mode} model=${run.model || 'default'} prompt=${security.logPrompts() ? JSON.stringify(String(prompt).slice(0, 200)) : `(${String(prompt).length}자, 내용은 안 남김)`}`);
  run.inbox.push(userMessage(prompt));
  emit(run, { t: 'turn', prompt, mode: run.mode, model: run.model || 'default', cwd: run.cwd });
  return { key: run.key };
}

function answer(key, reqId, { allow, message, answers }) {
  const run = findRun(key);
  const p = run?.pending.get(reqId);
  if (!p) return false;
  run.pending.delete(reqId);
  if (allow) p.resolve({ behavior: 'allow', updatedInput: answers ? { ...p.input, answers } : p.input });
  else p.resolve({ behavior: 'deny', message: message || '사용자가 텃밭에서 거절했어요.' });
  emit(run, { t: 'permDone', reqId, allow: !!allow });
  return true;
}

async function setMode(key, mode) {
  const run = findRun(key);
  if (!run || !MODES.includes(mode)) return false;
  if (mode === 'bypassPermissions') {
    const pol = bypassPolicy(run.cwd);
    if (pol.blocked) {
      log(run, `[mode] ${run.mode} -> ${mode} 거부: 정책 (${pol.source} ${pol.file})`);
      throw new ModeError(`정책상 '전부 허용' 모드는 못 써요 (${pol.source})`, { policy: true });
    }
  }
  const from = run.mode;
  run.lastAction = { what: 'setMode', from, to: mode, at: Date.now() };
  log(run, `[mode] ${from} -> ${mode} 요청`);
  try {
    await run.q.setPermissionMode(mode);
  } catch (err) {
    const original = String(err?.message || err).slice(0, 1000);
    log(run, `[mode] ${from} -> ${mode} 실패: ${original}`);
    const policy = /disabl|policy|not allowed|not available|cannot|refus/i.test(original);
    throw new ModeError(policy ? '정책상 이 모드는 못 써요' : '모드를 못 바꿨어요', { policy, original });
  }
  run.mode = mode;
  log(run, `[mode] ${from} -> ${mode} 완료`);
  emit(run, { t: 'mode', mode });
  return true;
}

async function interrupt(key) {
  const run = findRun(key);
  if (!run) return false;
  for (const [id, p] of run.pending) { run.pending.delete(id); p.resolve({ behavior: 'deny', message: 'interrupted', interrupt: true }); emit(run, { t: 'permDone', reqId: id }); }
  const ok = await Promise.race([run.q.interrupt().then(() => true, () => false), new Promise(r => setTimeout(() => r(false), 5000))]);
  if (!ok) detach(run, 'stuck');
  return true;
}

// 이미 닫히는 중이거나 멈춘 연결을 목록에서 떼어낸다. 다음 질문은 같은 세션을 새로 열어서(resume) 이어 간다.
// (예: 15분 쉬어서 닫는 중인데 claude 프로세스가 늦게 끝나면, 그 사이 보낸 질문이 닫힌 우편함에 들어가 영영 안 구워졌음)
function detach(run, why) {
  if (run.detached) return;
  run.detached = true;
  run.closing ||= why;
  if (runs.get(run.key) === run) runs.delete(run.key);
  for (const [id, p] of run.pending) { run.pending.delete(id); p.resolve({ behavior: 'deny', message: 'closed' }); }
  log(run, `[detach] ${why}`);
  try { run.inbox.close(); } catch {}
  try { run.q.return?.().catch?.(() => {}); } catch {}
  emit(run, { t: 'closed', reason: { crashed: false, kind: why, message: '' } });
}
const STUCK_MS = 10 * 60 * 1000; // 자라는 중인데 10분 넘게 아무 소식이 없으면 멈춘 걸로 본다 (PC 절전 뒤 등)

function close(key, why = 'user') {
  const run = findRun(key);
  if (!run) return false;
  run.closing = why; // 'user' | 'idle' — 튕김과 구분
  log(run, `[close] ${why}`);
  run.inbox.close();
  run.q.return?.().catch?.(() => {});
  return true;
}

setInterval(() => {
  for (const run of runs.values()) {
    if (run.closing || run.detached) continue;
    if (!run.busy && !run.pending.size && Date.now() - run.lastActive > IDLE_CLOSE_MS) close(run.key, 'idle');
    else if (run.busy && !run.pending.size && Date.now() - run.lastActive > STUCK_MS * 3) detach(run, 'stuck');
  }
}, 60 * 1000).unref();

const getCrashes = () => crashes;
function readLog(key) {
  try { return fs.readFileSync(path.join(LOG_DIR, safeName(key) + '.log'), 'utf8'); } catch { return null; }
}

// 세션 이름 바꾸기 — Claude Code와 같은 방식(세션 기록에 custom-title 한 줄 추가). 터미널 /resume 목록에도 보인다
async function rename(sessionId, title, dir) {
  const { renameSession } = await loadSdk();
  await renameSession(sessionId, title, dir ? { dir } : undefined);
}

module.exports = {
  rename, MODES, runs, listeners, broadcast, snapshot, findRun, send, answer, setMode, setModel, interrupt, close, CLAUDE_EXE,
  bypassPolicy, getCrashes, getShieldMsgs, clearCrash, readLog, ModeError, cleanupLogs,
  _test: { pump, LOG_DIR }, // 재현 테스트용
};
