// Claude 세션 기록 읽기 — ~/.claude/projects/*/*.jsonl (Claude Code가 남기는 대화 기록). 읽기만 하고 고치지 않는다.
// © 2026 김가남 (Ganam Kim) · MIT License
const fs = require('fs');
const os = require('os');
const path = require('path');
const rules = require('../../server/rules');

const PROJECTS_DIR = path.join(os.homedir(), '.claude', 'projects');

// 토큰: 날짜(로컬)별·모델별로 모은다. 한 답변이 여러 줄로 나뉘어 같은 usage가 반복되므로 message.id로 한 번만 센다
const dayKey = ts => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const emptyTok = () => ({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });
function addTok(t, u) {
  t.input += u.input_tokens || 0; t.output += u.output_tokens || 0;
  t.cacheRead += u.cache_read_input_tokens || 0; t.cacheWrite += u.cache_creation_input_tokens || 0;
}


function readRetentionDays() {
  try {
    const s = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.claude', 'settings.json'), 'utf8'));
    if (Number.isFinite(s.cleanupPeriodDays)) return s.cleanupPeriodDays;
  } catch {}
  return 30;
}

const RETENTION_DAYS = readRetentionDays();

// ---------- jsonl 파싱 ----------
const cache = new Map(); // file -> { mtimeMs, size, data }

function textOf(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    if (content.some(b => b.type === 'tool_result')) return null;
    return content.filter(b => b.type === 'text').map(b => b.text).join('\n');
  }
  return null;
}

function isRealPrompt(t) {
  if (!t) return false;
  const s = t.trimStart();
  return !(s.startsWith('<command-') || s.startsWith('<local-command') || s.startsWith('<system-reminder>')
    || s.startsWith('[Request interrupted') || s.startsWith('<bash-') || s.startsWith('<task-notification>'));
}

function stripTags(t) {
  return t.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').trim();
}

function parseSession(file, projectDir, stat) {
  const raw = fs.readFileSync(file, 'utf8');
  const s = {
    id: path.basename(file, '.jsonl'),
    project: projectDir.replace(/^(?:[A-Za-z]--Users|-Users|-home)-[^-]+-?/, '~'),   // 내 홈 폴더 경로는 ~ 로
    cwd: null, title: null, prompts: [], turns: [], lastAnswer: '', lastAnswerTs: null,
    firstTs: null, lastTs: null, editedFiles: [], commits: 0,
    lastPromptTs: null, lastTurnEndTs: null, pendingAsk: false, lastEntrypoint: null,
    lastModel: null, tokens: emptyTok(), tokensByDay: {}, // tokensByDay[YYYY-MM-DD][model] = tok
  };
  const edited = new Set();
  const seenMsg = new Set();
  const openTools = new Map(); // tool_use_id -> name (대기형 도구만)
  for (const line of raw.split('\n')) {
    if (!line) continue;
    let o; try { o = JSON.parse(line); } catch { continue; }
    if (o.type === 'ai-title' && o.aiTitle) { s.title = o.aiTitle; continue; }
    if (o.type === 'custom-title' && o.customTitle) { s.customTitle = o.customTitle; continue; } // 직접 지은 이름 (마지막 것이 이김)
    // 토큰 (서브에이전트 줄 포함 — 한도엔 다 잡히니까)
    if (o.type === 'assistant' && o.message?.usage && o.message.model && o.message.model !== '<synthetic>') {
      const id = o.message.id || o.uuid;
      if (!seenMsg.has(id)) {
        seenMsg.add(id);
        addTok(s.tokens, o.message.usage);
        if (o.timestamp) {
          const day = (s.tokensByDay[dayKey(o.timestamp)] ||= {});
          addTok((day[o.message.model] ||= emptyTok()), o.message.usage);
        }
        if (!o.isSidechain) s.lastModel = o.message.model;
      }
    }
    if (o.isSidechain) continue;
    if (o.cwd && !s.cwd) s.cwd = o.cwd;
    if (o.timestamp) { s.firstTs ??= o.timestamp; s.lastTs = o.timestamp; }
    // 실제 대화(질문·답) 시각 — 프로세스가 닫히며 붙이는 기록(last-prompt, cost-state 등)은 제외
    if (o.timestamp && (o.type === 'user' || o.type === 'assistant')) s.lastActivityTs = o.timestamp;
    if (o.entrypoint) s.lastEntrypoint = o.entrypoint; // cli=터미널, sdk-cli=텃밭

    if (o.type === 'system' && o.subtype === 'turn_duration') { s.lastTurnEndTs = o.timestamp; continue; }

    if (o.type === 'user' && o.message?.role === 'user') {
      const c = o.message.content;
      if (Array.isArray(c)) for (const b of c) if (b.type === 'tool_result') {
        openTools.delete(b.tool_use_id);
        // 회사 보안 장비가 가린 명령 결과 (Claude는 가려진 것만 봤다)
        const turn = s.turns.at(-1); if (turn && rules.isMaskedMark(typeof b.content === 'string' ? b.content : JSON.stringify(b.content || ''))) turn.masked = (turn.masked || 0) + 1;
      }
      const t = textOf(c);
      if (t && t.trimStart().startsWith('[Request interrupted')) { s.lastTurnEndTs = o.timestamp; continue; }
      if (!o.isMeta && isRealPrompt(t)) {
        const clean = stripTags(t);
        if (clean) {
          s.prompts.push({ ts: o.timestamp, text: clean.slice(0, 2000) }); s.lastPromptTs = o.timestamp;
          s.turns.push({ ts: o.timestamp, prompt: clean.slice(0, 8000), texts: [], tools: [], answerTs: null });
        }
      }
      continue;
    }

    if (o.type === 'assistant' && o.message?.role === 'assistant') {
      if (o.message.stop_reason === 'end_turn') s.lastTurnEndTs = o.timestamp;
      // 보안 장비가 질문을 막아서 생긴 가짜 답(API Error)은 답으로 치지 않고 '막힘'으로 표시
      if (o.isApiErrorMessage) {
        const why = rules.securityBlock((o.message.content || []).map(b => b.text || '').join(' '));
        if (why) { const turn = s.turns.at(-1); if (turn) turn.blocked = why; continue; }
      }
      for (const b of o.message.content || []) {
        if (b.type === 'text' && b.text?.trim()) {
          s.lastAnswer = b.text; s.lastAnswerTs = o.timestamp;
          const turn = s.turns.at(-1); if (turn) { turn.texts.push(b.text); turn.answerTs = o.timestamp; }
        }
        if (b.type === 'tool_use') {
          const n = b.name, inp = b.input || {};
          s.turns.at(-1)?.tools.push(`${n} · ${String(inp.command || inp.file_path || inp.pattern || inp.url || inp.description || '').slice(0, 160)}`);
          if ((n === 'Edit' || n === 'Write' || n === 'NotebookEdit') && inp.file_path) edited.add(inp.file_path);
          if ((n === 'Bash' || n === 'PowerShell') && /git\s+commit/.test(inp.command || '')) s.commits++;
          if (n === 'AskUserQuestion' || n === 'ExitPlanMode') openTools.set(b.id, n);
        }
      }
    }
  }
  s.pendingAsk = openTools.size > 0;
  s.editedFiles = [...edited].map(f => (s.cwd && f.toLowerCase().startsWith(s.cwd.toLowerCase()))
    ? f.slice(s.cwd.length + 1).replace(/\\/g, '/') : f.replace(/\\/g, '/'));
  s.mtimeMs = stat.mtimeMs;
  if (s.cwd) s.project = path.basename(s.cwd.replace(/[\\/]+$/, '')) || s.project;   // 텃밭 이름 = 작업 폴더 이름 (누구 PC든 같은 방식)
  s.title = s.customTitle || s.title || s.prompts[0]?.text.split('\n')[0].slice(0, 40) || '(빈 세션)';
  return s;
}

function collect() {
  const out = [];
  let dirs = [];
  try { dirs = fs.readdirSync(PROJECTS_DIR, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name); } catch {}
  const seen = new Set();
  for (const d of dirs) {
    let files = [];
    try { files = fs.readdirSync(path.join(PROJECTS_DIR, d)).filter(f => f.endsWith('.jsonl')); } catch { continue; }
    for (const f of files) {
      const full = path.join(PROJECTS_DIR, d, f);
      seen.add(full);
      let st; try { st = fs.statSync(full); } catch { continue; }
      const c = cache.get(full);
      if (c && c.mtimeMs === st.mtimeMs && c.size === st.size) { out.push(c.data); continue; }
      try {
        const data = parseSession(full, d, st);
        cache.set(full, { mtimeMs: st.mtimeMs, size: st.size, data });
        out.push(data);
      } catch {}
    }
  }
  for (const k of cache.keys()) if (!seen.has(k)) cache.delete(k);
  return out.filter(s => s.prompts.length > 0);
}

function statusOf(s, now) {
  if (s.pendingAsk) return 'waiting';
  const inTurn = s.lastPromptTs && (!s.lastTurnEndTs || s.lastTurnEndTs < s.lastPromptTs);
  if (inTurn && now - s.mtimeMs < 10 * 60 * 1000) return 'growing';
  return 'done';
}

// ---------- 지금 열려 있는 세션 (텃밭 밖) ----------
// Claude Code는 켜져 있는 동안 ~/.claude/sessions/<pid>.json 에 세션 id·어디서 켰는지·바쁜지를 남긴다.
// 프로세스가 비정상 종료하면 파일이 남을 수 있어서 pid가 실제로 살아 있는지도 본다.
const LIVE_DIR = process.env.FARM_LIVE_DIR || path.join(os.homedir(), '.claude', 'sessions'); // 테스트용으로 바꿀 수 있음
const WHERE = { cli: '터미널', 'claude-vscode': 'VS Code', 'claude-desktop': 'Claude 앱' };
let liveCache = { at: 0, map: new Map() };
function pidAlive(pid) { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } }
function openElsewhere() {
  if (Date.now() - liveCache.at < 2000) return liveCache.map;
  const map = new Map();
  let files = [];
  try { files = fs.readdirSync(LIVE_DIR).filter(f => /^\d+\.json$/.test(f)); } catch {}
  for (const f of files) {
    let j; try { j = JSON.parse(fs.readFileSync(path.join(LIVE_DIR, f), 'utf8')); } catch { continue; }
    if (!j?.sessionId || !j.pid || !pidAlive(j.pid)) continue;
    if (/^sdk/.test(j.entrypoint || '')) continue; // 텃밭(SDK)가 켠 것은 제외 — 그건 runner가 안다
    map.set(j.sessionId, { where: WHERE[j.entrypoint] || '다른 곳', busy: j.status === 'busy', pid: j.pid });
  }
  liveCache = { at: Date.now(), map };
  return map;
}


module.exports = { collect, statusOf, openElsewhere, RETENTION_DAYS, dayKey, emptyTok, addTok };
