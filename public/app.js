// 세션 텃밭 — 화면 로직 (데이터·상세·대화 기록·계정·사용량). 작물 하나 = 세션 하나.
// © 2026 김가남 (Ganam Kim) · MIT License
const $ = s => document.querySelector(s);
const MAX_PLANTED = 48; // 밭에 한 번에 심는 최대 세션 수

// 서버가 "토큰이 없다"(403 reload)고 하면 화면을 한 번 새로고침해서 새 쿠키를 받는다 (1분에 한 번만)
{
  const f = window.fetch.bind(window);
  window.fetch = async (...a) => {
    const r = await f(...a);
    if (r.status === 403 && String(a[0]).startsWith('/api/')) {
      const j = await r.clone().json().catch(() => null);
      const last = Number(sessionStorage.getItem('farm.reloadAt') || 0);
      if (j?.reload && Date.now() - last > 60000) { sessionStorage.setItem('farm.reloadAt', Date.now()); location.reload(); }
    }
    return r;
  };
}

const store = {
  get(k, d) { try { const v = localStorage.getItem('farm.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('farm.' + k, JSON.stringify(v)); } catch {} },
};

let data = { now: Date.now(), retentionDays: 30, sessions: [] };
let planted = [];         // 밭에 심긴 세션들 (순서 = 작물 번호 = 시작 순서)
let selectedId = null;
let tab = 'farm';
let rangeMin = store.get('range', 720);
let muted = store.get('muted', false);
let seen = store.get('seen', null); // id -> 마지막으로 본 답변 ts
const prevStatus = new Map();
let detailSig = '';
let firstLoad = true;

// ---------- 데이터 ----------
async function poll() {
  try {
    const r = await fetch('/api/sessions', { cache: 'no-store' });
    data = await r.json();
  } catch { if (typeof serverLost === 'function') serverLost(); return; }
  if (typeof serverBack === 'function') serverBack();
  if (!seen) { seen = {}; for (const s of data.sessions) seen[s.id] = s.lastAnswerTs; store.set('seen', seen); }
  arrange();
  detectFinished();
  renderLists();
  renderDetail();
  if (firstLoad) renderNews();
  firstLoad = false;
}

// 수확(정리)한 뒤 실제로 다시 대화했을 때만 밭에 다시 심는다
const isHarvested = s => s.mark?.mark === 'harvested' && s.mark.at >= (s.lastActivityMs ?? s.mtimeMs) - 1000;
const isPinned = s => s.mark?.mark === 'pinned';
const isNew = s => s.status === 'done' && s.lastAnswerTs && (!seen[s.id] || s.lastAnswerTs > seen[s.id]);
// 화면에서 쓰는 작물 상태: grow · thirsty · fresh · done · bug
const cropState = s => s.status === 'growing' ? 'grow' : s.status === 'waiting' ? 'thirsty' : s.status === 'crashed' ? 'bug' : isNew(s) ? 'fresh' : 'done';
const numOf = s => planted.indexOf(s) + 1;

function arrange() {
  const now = data.now;
  // 수확한 작물은 내린다. 단, 자라는 중·대답 대기 중이면 남긴다
  const active = s => s.inFarm && (s.status === 'growing' || s.status === 'waiting');
  let live = data.sessions.filter(s => isPinned(s) || active(s) || (!isHarvested(s) && (s.inFarm || now - s.mtimeMs < rangeMin * 60000)));
  live.sort((a, b) => b.mtimeMs - a.mtimeMs);
  live = live.slice(0, MAX_PLANTED);
  live.sort((a, b) => (a.firstTs || '').localeCompare(b.firstTs || ''));
  planted = live;
}

function barnList() {
  const liveIds = new Set(planted.map(s => s.id));
  const showHarvested = $('#showHarvested').checked;
  return data.sessions
    .filter(s => !liveIds.has(s.id) && (showHarvested || !isHarvested(s)))
    .sort((a, b) => a.daysLeft - b.daysLeft || a.mtimeMs - b.mtimeMs);
}

function detectFinished() {
  for (const s of data.sessions) {
    const prev = prevStatus.get(s.id);
    if (!firstLoad && prev && prev !== 'done' && s.status === 'done') {
      window.farmerEvent?.('happy');
      chime();
      addNews('done', s);
      desk(`🍅 열매가 열렸어요 · ${s.title}`, firstLine(s.lastAnswer) || '작물을 눌러 답을 확인하세요', { tag: 'sess-' + s.id, id: s.id });
    }
    if (!firstLoad && prev === 'growing' && s.status === 'waiting') {
      chime(true);
      addNews('waiting', s);
      desk(`💧 물을 기다려요 · ${s.title}`, '농부 질문함에서 답해 주세요', { tag: 'ask-' + s.id, id: s.id });
    }
    if (!firstLoad && prev && prev !== 'crashed' && s.status === 'crashed') {
      window.farmerEvent?.('panic');
      chime(true);
      addNews('crashed', s);
      desk(`🐛 벌레가 생겼어요 · ${s.title}`, s.crash?.kind === 'auth' ? '로그인이 끊겼어요' : s.crash?.kind === 'blocked' ? '훅이 질문을 막았어요' : '작물을 눌러 이유를 확인하세요', { tag: 'sess-' + s.id, id: s.id });
    }
    prevStatus.set(s.id, s.status);
  }
}

// ---------- 🔔 알림 칸 (질문함 아래) ----------
// 작물 소식을 텃밭 안에 쌓아 둔다 — Windows 알림이 막혀 있어도 놓치지 않게. 최근 30개, 이 PC에만 기억
const NEWS_KIND = { done: ['🍅', '열매가 열렸어요'], waiting: ['💧', '물을 기다려요'], crashed: ['🐛', '벌레가 생겼어요'], stopped: ['⚠️', '자라다가 멈췄어요'], blocked: ['🚫', '훅이 질문을 막았어요'], shield: ['🛡️', '보안 장비가 질문을 막았어요'] };
const NEWS_PROBLEM = new Set(['crashed', 'stopped', 'blocked', 'shield']);
let news = store.get('news', []);
// 지금 이 작물을 보고 있나: 고른 작물 + 창이 앞에 떠 있음 (다른 프로그램을 쓰는 중이면 "안 보는 중")
const watching = id => id === selectedId && !document.hidden && document.hasFocus();
function addNews(kind, s) {
  // 같은 일이 실시간 이벤트와 목록 새로고침 양쪽에서 들어오면 한 번만 (먼저 온 자세한 쪽을 남김)
  if (news.some(n => n.id === s.id && Date.now() - n.ts < 15000 && (n.kind === kind || (NEWS_PROBLEM.has(n.kind) && NEWS_PROBLEM.has(kind))))) return;
  // 보고 있는 작물의 소식은 이미 화면에 보이니까 "읽음"으로 기록만 (숫자·띠 없음)
  const seenNow = watching(s.id);
  news = [{ id: s.id, kind, title: s.title, ts: Date.now(), read: seenNow }, ...news.filter(n => !(n.id === s.id && n.kind === kind && !n.read))].slice(0, 30);
  store.set('news', news);
  renderNews(!seenNow);
}
// 창으로 돌아오면, 보고 있던 작물에 그사이 쌓인 알림은 읽은 걸로
window.addEventListener('focus', () => {
  if (selectedId && news.some(n => n.id === selectedId && !n.read)) { news.forEach(n => { if (n.id === selectedId) n.read = true; }); store.set('news', news); renderNews(); }
});
function renderNews(fresh) {
  const unread = news.filter(n => !n.read).length;
  $('#newsCount').textContent = unread; $('#newsCount').classList.toggle('hidden', !unread);
  $('#newsRead').disabled = !unread;
  if (typeof renderInbox === 'function') renderInbox(); // 작업 모드: 위쪽 띠에 "🔔 새 알림 N개"
  $('#newsList').innerHTML = news.length ? news.map((n, i) => {
    const [icon, label] = NEWS_KIND[n.kind] || ['🔔', ''];
    const s = data.sessions.find(x => x.id === n.id), num = s && planted.includes(s) ? numOf(s) : 0;
    const name = (num ? num + '. ' : '') + (s?.title || n.title || '');
    return `<button class="news-item k-${n.kind} ${n.read ? '' : 'unread'} ${fresh && i === 0 ? 'pop' : ''}" data-news="${i}" title="${esc(icon + ' ' + label + ' · ' + name)}">
      <span class="ni">${icon}</span><span class="nt">${esc(name)}</span><span class="na">${fmtAgo(n.ts)}</span></button>`;
  }).join('') : '<div class="news-empty">작업이 끝나거나 답을 기다리면 여기에 쌓여요</div>';
}
document.addEventListener('click', e => {
  const it = e.target.closest('[data-news]');
  if (it) { const n = news[+it.dataset.news]; if (!n) return; n.read = true; store.set('news', news); renderNews(); if (data.sessions.some(x => x.id === n.id)) select(n.id); }
  if (e.target.closest('#newsRead')) { news.forEach(n => (n.read = true)); store.set('news', news); renderNews(); }
});
setInterval(() => { if (!document.hidden && news.length) renderNews(); }, 60 * 1000);

// ---------- 공통 ----------
function fmtAgo(ms) {
  const m = Math.floor((Date.now() - ms) / 60000);
  if (m < 1) return '방금';
  if (m < 60) return `${m}분 전`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}시간 전`;
  return `${Math.floor(h / 24)}일 전`;
}
function fmtDate(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const p = n => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STATE_LABEL = { grow: '🌱 자라는 중', thirsty: '💧 물 주세요', fresh: '✨ 방금 열림', done: '🧺 수확 가능', bug: '🐛 벌레' };
const STATE_ICON = { grow: '🌱', thirsty: '💧', fresh: '✨', done: '🧺', bug: '🐛' };
const STATE_CLASS = { grow: 'growing', thirsty: 'waiting', fresh: 'fresh', done: 'done', bug: 'crashed' };
// 받침에 맞춰 을/를 (예: 터미널을, VS Code를)
function eulReul(w) { const c = String(w).trim().slice(-1).charCodeAt(0); return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? '을' : '를'; }

// ---------- 상세 ----------
function md(src) {
  const out = [];
  const parts = String(src || '').split(/```[^\n]*\n?/);
  parts.forEach((part, i) => {
    if (i % 2) { out.push(`<pre><code>${esc(part.replace(/\n$/, ''))}</code></pre>`); return; }
    const lines = part.split('\n');
    let list = null, table = null, para = [];
    const inline = t => esc(t)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
    const flush = () => {
      if (para.length) { out.push(`<p>${para.map(inline).join('<br>')}</p>`); para = []; }
      if (list) { out.push(`<ul>${list.map(l => `<li>${inline(l)}</li>`).join('')}</ul>`); list = null; }
      if (table) {
        const rows = table.filter(r => !/^\|?[\s:|-]+\|?$/.test(r)).map(r => r.replace(/^\||\|$/g, '').split('|').map(c => c.trim()));
        out.push(`<table>${rows.map((r, ri) => `<tr>${r.map(c => ri ? `<td>${inline(c)}</td>` : `<th>${inline(c)}</th>`).join('')}</tr>`).join('')}</table>`);
        table = null;
      }
    };
    for (const raw of lines) {
      const l = raw.trimEnd();
      let m;
      if (!l.trim()) { flush(); continue; }
      if (l.trim().startsWith('|')) { if (!table) { flush(); table = []; } table.push(l.trim()); continue; }
      if ((m = l.match(/^(#{1,4})\s+(.*)/))) { flush(); out.push(`<h${m[1].length + 1}>${inline(m[2])}</h${m[1].length + 1}>`); continue; }
      if ((m = l.match(/^\s*(?:[-*]|\d+\.)\s+(.*)/))) { if (para.length || table) flush(); (list ||= []).push(m[1]); continue; }
      if (list || table) flush();
      para.push(l);
    }
    flush();
  });
  return out.join('');
}

// 벌레(문제) 카드: 어떤 종류인지 · 그때 하던 일 · 오류 원문 · stderr 끝부분 · 로그 위치
const CRASH_HEAD = {
  auth: ['🔑 로그인이 끊겼어요', '로그인이 끊겨서 이 질문을 못 보냈어요. [🔑 다시 로그인]을 누르면 터미널이 열리고 브라우저 로그인 창이 떠요. 로그인한 뒤 같은 질문을 다시 보내면 이어서 자라요.'],
  blocked: ['🚫 훅이 질문을 막았어요', 'UserPromptSubmit 훅(보안 검사 등)이 이 질문을 모델에 보내기 전에 막았어요. 비밀키·개인정보처럼 보이는 부분을 빼거나 바꿔서 다시 보내 주세요.'],
  'turn-error': ['⚠️ 자라다가 오류로 멈췄어요', '세션은 살아 있어요. 아래 오류를 보고 다시 보내면 이어서 자라요.'],
  security: ['🛡️ 회사 보안 장비가 이 질문을 막았어요', ''],
  exception: ['🐛 AI 프로세스가 꺼졌어요', '연결이 끊겨서 세션을 닫았어요. 다시 보내면 같은 세션을 이어서 열어요.'],
  exited: ['🐛 AI 프로세스가 예고 없이 끝났어요', '연결이 끊겨서 세션을 닫았어요. 다시 보내면 같은 세션을 이어서 열어요.'],
};
// 🛡️ 회사 보안 장비가 막거나 가렸을 때의 안내 (막힘 이유별로 할 일을 다르게)
const SHIELD_HINT = {
  retry: '보안 장비의 검사기가 잠깐 응답하지 않아서 안전하게 막은 거예요. 질문 문제가 아닐 수 있으니, 잠시 뒤 그대로 다시 보내 보세요.',
  pii: '개인정보(이름·메일 등)가 있다고 판단했어요. 이 질문뿐 아니라 이 대화에 앞서 들어온 파일·명령 결과 때문일 수도 있어요. 이름을 빼거나 🙈 가려서 보내 보고, 계속 막히면 새 대화로 시작해 보세요.',
  other: 'Claude에게 가지 않아서 답이 없어요. 내용을 조금 바꿔서 다시 보내 보세요.',
};
function shieldNote(sh, msgs) {
  const m = (msgs || []).length ? `<div class="shield-lbl">🛡️ 보안 검사가 남긴 메시지</div>${msgs.map(x => `<div class="shield-msg">${esc(x)}</div>`).join('')}` : '';
  if (!sh || (!sh.blocked && !sh.masked)) return m ? `<div class="shield-note">${m}</div>` : '';
  return `<div class="shield-note">${sh.blocked ? `<b>🛡️ 회사 보안 장비가 이 질문을 막았어요.</b> Claude에게 가지 않아서 답이 없어요.<div>${esc(SHIELD_HINT[sh.blocked] || SHIELD_HINT.other)}</div>` : ''}${sh.masked ? `<div>🛡️ 명령 결과 ${sh.masked}개가 회사 보안 장비에 통째로 가려져서, Claude는 그 내용을 못 보고 답했어요.</div>` : ''}${m}</div>`;
}

function crashCard(c, id) {
  if (!c) return '';
  let [head, hint] = CRASH_HEAD[c.kind] || ['🐛 벌레가 생겼어요', ''];
  if (c.kind === 'security') hint = SHIELD_HINT[c.shield] || SHIELD_HINT.other;
  const a = c.lastAction;
  const doing = !a ? '' : a.what === 'setMode' ? `권한 바꾸기 ${MODE_LABEL[a.from] || a.from} → ${MODE_LABEL[a.to] || a.to}` : `질문 보내기 (${MODE_LABEL[c.mode] || c.mode})`;
  const lr = c.lastResult;
  return `<div class="sec crash-card">
    <h3>${head}</h3>
    <div class="crash-hint">${esc(hint)}</div>
    <div class="meta">
      <span>🕐 ${new Date(c.endedAt).toLocaleString()}</span>
      <span>🎚 권한 ${MODE_LABEL[c.mode] || esc(c.mode)}</span>
      ${doing ? `<span>👉 직전 동작: ${esc(doing)}</span>` : ''}
    </div>
    ${c.prompt ? `<div class="crash-lbl">보낸 질문</div><div class="bubble">${esc(c.prompt)}</div>` : ''}
    ${c.message ? `<div class="crash-lbl">${c.kind === 'security' ? '보안 장비가 보낸 원문' : '사유'}</div><div class="perm-code">${esc(c.message)}</div>` : ''}
    ${c.kind === 'security' ? '' : lr && lr.errors?.length && lr.errors[0] !== c.message ? `<div class="crash-lbl">마지막 결과 · ${esc(lr.subtype)}</div><div class="perm-code">${esc(lr.errors.join('\n'))}</div>` : lr ? `<div class="crash-lbl">마지막 결과 · ${esc(lr.subtype)}</div>` : ''}
    ${c.notices?.length && !(c.kind === 'blocked' && c.notices.length === 1) ? `<div class="crash-lbl">경고 메시지</div><div class="perm-code">${esc(c.notices.join('\n\n'))}</div>` : ''}
    ${c.kind === 'security' ? '' : c.stderrTail?.length ? `<div class="crash-lbl">stderr 마지막 ${c.stderrTail.length}줄</div><div class="perm-code">${esc(c.stderrTail.join('\n'))}</div>` : '<div class="crash-lbl">stderr: 남은 출력 없음</div>'}
    <div class="actions">
      ${c.kind === 'auth' ? '<button class="btn primary" data-login="1">🔑 다시 로그인</button>' : ''}
      <a class="btn" href="/api/log?id=${encodeURIComponent(c.logKey || id)}" target="_blank">📜 로그 전체 보기</a>
      <button class="btn" data-act="copy" data-cmd="${esc(c.logFile || '')}">📋 로그 파일 경로 복사</button>
      <button class="btn" data-dismiss="${esc(id)}">✔ 확인했어요 (표시 지우기)</button>
    </div>
  </div>`;
}

function renderDetail() {
  if (renamingId) { if (renamingId === selectedId && document.querySelector('.rename-in')) return; renamingId = null; } // 이름 고치는 중엔 다시 그리지 않는다
  const s = data.sessions.find(x => x.id === selectedId);
  renderComposer();
  if (!s) {
    const run = runOf(selectedId);
    const orphan = (data.orphanCrashes || []).find(c => c.key === selectedId);
    const html = run
      ? `<div class="d-head"><div class="d-title">🌱 새로 심은 작물이 자라는 중…</div><span class="status growing">🌱 자라는 중</span></div><div class="meta"><span>📁 ${esc(run.cwd)}</span></div>`
      : orphan
        ? `<div class="d-head"><div class="d-title">🌱 새로 심은 작물</div><span class="status crashed">${STATE_LABEL.bug}</span></div><div class="meta"><span>📁 ${esc(orphan.cwd)}</span></div>${crashCard(orphan, orphan.key)}`
        : `<div class="empty"><div class="big">🌱</div><p>왼쪽 밭의 작물을 눌러 보세요.<br>작물 하나가 세션 하나예요.</p></div>`;
    if (detailSig !== html) { detailSig = html; $('#detailBody').innerHTML = html; }
    return;
  }
  const st = cropState(s);
  const sig = `${s.id}|${s.mtimeMs}|${s.status}|${st}|${JSON.stringify(s.mark)}|${planted.includes(s)}|${s.inFarm}|${JSON.stringify(s.openIn)}|${s.crash?.endedAt || ''}`;
  if (sig === detailSig) return;
  const same = detailSig.startsWith(s.id + '|');
  const prevHistory = same ? $('#history') : null;
  const prevTools = same ? $('#lastTools') : null;
  detailSig = sig;

  if (s.status === 'done' && s.lastAnswerTs) { seen[s.id] = s.lastAnswerTs; store.set('seen', seen); }
  const onFarm = planted.includes(s);
  const answered = s.lastAnswerTs && (!s.lastPromptTs || s.lastAnswerTs >= s.lastPromptTs);
  const kind = cropOf(s);

  holdScroll(() => { $('#detailBody').innerHTML = `
    <div class="d-head">
      <div class="d-title">${esc(s.title)} <button class="rename-btn" data-act="rename" title="이름 바꾸기 (터미널 /resume 목록에도 반영돼요)">✏️</button></div>
      <span class="status ${STATE_CLASS[st]}">${STATE_LABEL[st]}</span>
    </div>
    <div class="meta">
      <span>${CROPS[kind].emoji} ${esc(s.project)} 텃밭${onFarm ? ` · ${numOf(s)}번` : ''}</span>
      <span>🕐 심은 날 ${fmtDate(s.firstTs)}</span>
      <span>⏱ 마지막 활동 ${fmtAgo(s.mtimeMs)}</span>
      <span>🗓 자동삭제 D-${s.daysLeft}</span>
      <span>${s.inFarm ? '🔌 텃밭에서 연결 중' : s.openIn ? `💻 지금 ${esc(s.openIn.where)}에서 열림${s.openIn.busy ? ' (작업 중)' : ''}` : s.lastEntrypoint === 'cli' ? '💻 마지막 사용: 터미널' : /^sdk/.test(s.lastEntrypoint || '') ? '🌱 마지막 사용: 텃밭' : ''}</span>
    </div>
    <div class="actions">
      ${isHarvested(s)
        ? `<button class="btn" data-act="unmark">↩ 창고에서 꺼내기</button>`
        : `<button class="btn warn" data-act="harvest">🧺 수확하기 (정리 완료)</button>`}
      ${isPinned(s)
        ? `<button class="btn" data-act="unmark">📌 고정 풀기</button>`
        : (!onFarm ? `<button class="btn" data-act="pin">📌 밭에 다시 심기</button>` : '')}
    </div>
    ${s.mark?.mark === 'harvested' && !isHarvested(s) ? `<div class="revived">🧺 ${fmtDate(s.mark.at)}에 수확했는데, 그 뒤에 다시 대화해서 밭에 돌아왔어요. 끝났으면 한 번 더 <b>수확하기</b>를 눌러 주세요.</div>` : ''}
    ${crashCard(s.crash, s.id)}
    <div class="sec"><h3>🧾 마지막 부탁 (내 질문) · ${fmtDate(s.lastPromptTs)}</h3>
      <div class="bubble">${esc(s.lastPrompt)}</div></div>
    <div class="sec"><h3>${answered ? `🧑‍🌾 농부의 답 · ${fmtDate(s.lastAnswerTs)}` : s.lastShield?.blocked ? '🛡️ 답이 오지 않았어요 · 아래는 그 전 답' : '🌱 자라는 중… 직전 답'}</h3>
      ${shieldNote(s.crash?.kind === 'security' && s.lastShield?.blocked ? { masked: s.lastShield.masked } : s.lastShield, s.shieldMsgs)}
      ${s.status === 'growing' ? `<div class="bubble">답을 찾는 중이에요. 열매가 열리면 알려 드릴게요.</div>` : ''}
      ${s.lastAnswer ? `<div class="answer">${md(s.lastAnswer)}</div>` : ''}
      <div id="lastTools"></div></div>
    <div class="sec"><h3>🛠 이 세션에서 한 일</h3>
      ${s.editedFiles.length ? `<ul class="files">${s.editedFiles.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : '<div style="font-size:12px">고친 파일 없음 (질문·조회만 한 세션)</div>'}
      <div style="font-size:12px;margin-top:4px">커밋 ${s.commits}회</div></div>
    <div id="historySec" class="sec ${s.prompts.length > 1 ? '' : 'hidden'}"><h3>📜 이전 대화 (<span id="historyCount">${Math.max(0, s.prompts.length - 1)}</span>개 · 최신순)</h3>
      <div id="history" class="history">불러오는 중…</div></div>
  `;
    if (prevHistory) $('#history').replaceWith(prevHistory);
    if (prevTools) $('#lastTools').replaceWith(prevTools);
  }, same);
  renderLists();
  loadHistory(s.id);
}

// 가운데 칸을 다시 그려도 보던 자리를 지킨다 (화면 맨 위에 걸친 항목을 기준점으로)
function holdScroll(fn, same = true) {
  const d = $('#detail');
  if (!same) { fn(); d.scrollTop = 0; return; }
  const top = d.getBoundingClientRect().top, st = d.scrollTop;
  let pick = null;
  if (st > 0) {
    const turn = [...document.querySelectorAll('#history > .turn')].find(e => e.getBoundingClientRect().bottom > top);
    if (turn && turn.getBoundingClientRect().top < d.getBoundingClientRect().bottom) pick = { key: turn.dataset.key, dy: turn.getBoundingClientRect().top - top };
    else {
      const secs = [...document.querySelectorAll('#detailBody > .sec, #detailBody > .d-head')];
      const i = secs.findIndex(e => e.getBoundingClientRect().bottom > top);
      if (i >= 0) pick = { idx: i, dy: secs[i].getBoundingClientRect().top - top };
    }
  }
  fn();
  if (!pick) { d.scrollTop = st; return; }
  const el = pick.key ? document.querySelector(`#history > .turn[data-key="${CSS.escape(pick.key)}"]`) : [...document.querySelectorAll('#detailBody > .sec, #detailBody > .d-head')][pick.idx];
  if (!el) { d.scrollTop = st; return; }
  d.scrollTop = st;
  d.scrollTop += (el.getBoundingClientRect().top - top) - pick.dy;
}

// 질문별 답변 전체 — 고른 세션만 따로 받아온다. 펼쳐 둔 항목은 다시 그려도 유지
const openTurns = new Set();
async function loadHistory(id) {
  let h;
  try { h = await (await fetch('/api/session?id=' + id)).json(); } catch { return; }
  const box = $('#history');
  if (!box || selectedId !== id) return;
  const all = (h.turns || []).map((t, i) => ({ ...t, i }));
  const latest = all.at(-1);
  // 바뀐 게 없으면 손대지 않는다 (펼쳐 둔 칸이 접히거나 화면이 튀지 않게)
  const sig = all.length + '|' + (latest?.tools?.length || 0) + '|' + (latest?.texts?.length || 0) + '|' + (latest?.texts?.at(-1)?.length || 0) + '|' + (latest?.blocked || '') + (latest?.masked || 0);
  if (box.dataset.sig === sig) return;
  box.dataset.sig = sig;
  holdScroll(() => {
    // 맨 마지막 질문은 위쪽 '마지막 부탁 · 농부의 답'에 이미 있으니, 그 도구·중간 메모만 답 아래에 붙이고 목록에서는 뺀다
    const lt = $('#lastTools');
    if (lt) {
      const tools = latest?.tools || [], notes = (latest?.texts || []).slice(0, -1);
      const s = data.sessions.find(x => x.id === id);
      const answered = s?.lastAnswerTs && (!s.lastPromptTs || s.lastAnswerTs >= s.lastPromptTs);
      const key = id + ':latest:' + (latest?.i ?? '');
      lt.innerHTML = tools.length || notes.length
        ? `<details class="tools last-tools" data-key="${key}" ${openTurns.has(key) ? 'open' : ''}><summary>🔧 ${answered ? '이 답에서' : '지금까지'} 사용한 도구 ${tools.length}개${notes.length ? ` · 💬 중간 메모 ${notes.length}개` : ''}</summary>
          ${notes.length ? `<div class="notes">${notes.map(n => `<div>💬 ${esc(n.slice(0, 400))}</div>`).join('')}</div>` : ''}
          ${tools.map(x => `<div class="tool-line">${esc(x)}</div>`).join('')}</details>`
        : '';
    }
    const turns = all.slice(0, -1).reverse();
    $('#historySec')?.classList.toggle('hidden', !turns.length);
    if ($('#historyCount')) $('#historyCount').textContent = turns.length;
    box.innerHTML = turns.map(t => {
      const key = id + ':' + t.i, last = t.texts.at(-1), notes = t.texts.slice(0, -1);
      return `<details class="turn" data-key="${key}" ${openTurns.has(key) ? 'open' : ''}>
        <summary><span class="ts">${fmtDate(t.ts)}</span><span class="q">${esc(t.prompt.split('\n')[0].slice(0, 120))}</span>${t.blocked || t.masked ? '<span class="tc">🛡️</span>' : ''}${t.tools.length ? `<span class="tc">🔧${t.tools.length}</span>` : ''}</summary>
        <div class="bubble">🧾 ${esc(t.prompt)}</div>
        ${shieldNote(t)}
        ${notes.length ? `<div class="notes">${notes.map(n => `<div>💬 ${esc(n.slice(0, 400))}</div>`).join('')}</div>` : ''}
        ${t.tools.length ? `<details class="tools" data-key="${key}:tools" ${openTurns.has(key + ':tools') ? 'open' : ''}><summary>🔧 사용한 도구 ${t.tools.length}개</summary>${t.tools.map(x => `<div class="tool-line">${esc(x)}</div>`).join('')}</details>` : ''}
        <div class="answer">${last ? md(last) : t.blocked ? '<i>(답 없음 — 보안 장비가 막음)</i>' : '<i>(답 없음 — 멈췄거나 자라는 중)</i>'}</div>
      </details>`;
    }).join('') || '<div style="font-size:12px">기록이 없어요</div>';
  });
}
document.addEventListener('toggle', e => {
  const d = e.target;
  if (!d.classList?.contains('turn') && !d.classList?.contains('tools')) return;
  if (!d.dataset.key) return;
  d.open ? openTurns.add(d.dataset.key) : openTurns.delete(d.dataset.key);
}, true);

// 작물 버튼(수확하기 등) 바로 아래 안내 — 다시 그리면 사라짐
function actNote(msg) {
  const acts = document.querySelector('#detailBody .actions'); if (!acts) return;
  let n = acts.nextElementSibling;
  if (!n?.classList.contains('field-note')) { n = document.createElement('div'); n.className = 'field-note'; acts.after(n); }
  n.textContent = msg;
}
async function act(kind, el) {
  if (kind === 'copy') {
    const was = el.textContent;
    try { await navigator.clipboard.writeText(el.dataset.cmd); el.textContent = '✓ 복사됨'; } catch { el.textContent = '복사 실패'; }
    setTimeout(() => { el.textContent = was; }, 1500);
    return;
  }
  const s = data.sessions.find(x => x.id === selectedId);
  if (!s) return;
  if (kind === 'rename') { startRename(s); return; }
  const mark = kind === 'harvest' ? 'harvested' : kind === 'pin' ? 'pinned' : null;
  if (mark === 'harvested' && s.status === 'growing') return actNote('아직 자라는 중이라 수확할 수 없어요');
  const r = await fetch('/api/mark', { method: 'POST', body: JSON.stringify({ id: s.id, mark }) });
  if (r.status === 409) { const j = await r.json().catch(() => ({})); return actNote(j.message || '아직 자라는 중이라 수확할 수 없어요'); }
  if (mark === 'harvested') { chime(); window.farmerEvent?.('happy'); }
  detailSig = '';
  await poll();
}

// ---------- 소리 / 알림 ----------
let actx;
function chime(alt) {
  if (muted) return;
  try {
    actx ||= new AudioContext();
    const notes = alt ? [784, 659] : [523, 659, 784, 1047];
    notes.forEach((f, i) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      const t = actx.currentTime + i * 0.09;
      g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.15);
    });
  } catch {}
}
// 그 자리 안내: 입력칸·창 바로 아래 한 줄 — 토스트 대신 문제가 생긴 곳에서 말한다 (msg 비우면 지움)
function fieldNote(sel, msg, inputSel) {
  const el = $(sel); if (!el) return;
  el.textContent = msg || ''; el.classList.toggle('hidden', !msg);
  if (inputSel) $(inputSel)?.classList.toggle('invalid', !!msg);
}
// 창을 안 보고 있을 때: 작업 표시줄 깜빡임 + (브라우저가 허락해 둔 경우에만) Windows 알림. 텃밭 안에는 🔔 알림 칸에 쌓인다
const firstLine = t => String(t || '').replace(/[#*`>|]/g, '').split(/\r?\n/).map(x => x.trim()).find(Boolean)?.slice(0, 120) || '';
function desk(title, body, { tag, id } = {}) {
  if (document.hasFocus() && !document.hidden) return false;
  fetch('/api/flash', { method: 'POST' }).catch(() => {});
  if (!('Notification' in window) || Notification.permission !== 'granted') return false;
  try {
    const L = window.FarmLang?.tr || (x => x); title = L(title); body = body && L(body);
    // 소리는 텃밭 소리(chime)만 — 두 번 울리지 않게 알림은 조용히
    const n = new Notification(title, { body: body || '', tag: tag || undefined, silent: true, icon: '/farm.ico' });
    n.onclick = () => { window.focus(); if (id) select(id); n.close(); };
    return true;
  } catch { return false; }
}

// ---------- 고르기 · 탭 ----------
function select(id) {
  // 그 작물을 보러 왔으면 그 작물 알림은 읽은 걸로
  if (news.some(n => n.id === id && !n.read)) { news.forEach(n => { if (n.id === id) n.read = true; }); store.set('news', news); renderNews(); }
  if (id !== selectedId) fieldNote('#composerNote', '', '#prompt');
  selectedId = id; detailSig = ''; renderDetail(); renderLists(); renderLive(); renderInbox(); renderUsageCurrent(); }
document.addEventListener('click', e => {
  const pick = e.target.closest('[data-id]');
  if (pick && !e.target.closest('button.kind')) select(pick.dataset.id);
  const b = e.target.closest('[data-act]');
  if (b) act(b.dataset.act, b);
  const dm = e.target.closest('[data-dismiss]');
  if (dm) fetch('/api/crash/dismiss', { method: 'POST', body: JSON.stringify({ id: dm.dataset.dismiss }) }).then(() => { detailSig = ''; poll(); });
  const tb = e.target.closest('.tab');
  if (tb) {
    tab = tb.dataset.tab;
    document.querySelectorAll('.tab').forEach(x => x.classList.toggle('on', x === tb));
    $('#farmView').classList.toggle('hidden', tab !== 'farm');
    $('#barnView').classList.toggle('hidden', tab !== 'barn');
    renderLists();
    if (compactMQ.matches) setListOpen(true);
  }
});
// ---------- ⚙️ 설정 창 (고르면 바로 적용) ----------
const RANGE_LABEL = { 60: '1시간', 180: '3시간', 720: '12시간', 1440: '24시간', 4320: '3일' };
function syncSettings() {
  const cur = { range: String(rangeMin), sound: muted ? 'off' : 'on', lang: window.FarmLang?.lang || 'ko', farmer: store.get('farmer', true) ? 'on' : 'off' };
  for (const seg of document.querySelectorAll('#setModal .seg')) for (const b of seg.children) b.classList.toggle('on', b.dataset.v === cur[seg.dataset.set]);
}
$('#settingsBtn').addEventListener('click', () => { syncSettings(); $('#setModal').classList.remove('hidden'); });
document.addEventListener('click', e => {
  const b = e.target.closest('#setModal .seg [data-v]'); if (!b) return;
  const k = b.parentElement.dataset.set, v = b.dataset.v;
  if (k === 'range') { rangeMin = +v; store.set('range', rangeMin); arrange(); renderLists(); }
  if (k === 'sound') { muted = v === 'off'; store.set('muted', muted); if (!muted) chime(); }
  if (k === 'lang' && v !== window.FarmLang?.lang) return window.FarmLang.set(v); // 언어는 새로고침해서 바뀜
  if (k === 'farmer') window.farmerShow?.(v === 'on');
  syncSettings();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') $('#setModal').classList.add('hidden'); });
$('#showHarvested').checked = store.get('showHarvested', true);
$('#showHarvested').addEventListener('change', e => { store.set('showHarvested', e.target.checked); renderLists(); });
// ❓ 사용법: 처음 열 때 한 번 자동
$('#helpBtn').addEventListener('click', () => $('#helpModal').classList.remove('hidden'));
if (!store.get('helpSeen', false)) { store.set('helpSeen', true); setTimeout(() => $('#helpModal').classList.remove('hidden'), 700); }
document.addEventListener('keydown', e => { if (e.key === 'Escape') { $('#helpModal').classList.add('hidden'); document.body.classList.remove('drawer-open'); $('#drawerBackdrop').classList.add('hidden'); } });

// ---------- 연결된 AI · 로그인 상태 ----------
let providerInfo = null;
async function loadProvider() {
  try { providerInfo = await (await fetch('/api/providers', { cache: 'no-store' })).json(); } catch { return; }
  const cur = providerInfo.list.find(p => p.current);
  $('#providerChip').textContent = cur?.label || providerInfo.current;
  $('#providerChip').title = '연결할 AI: ' + providerInfo.list.map(p => `${p.label}${p.ready ? '' : ' (준비 중)'}`).join(' · ');
  $('#authBadge').textContent = '🔑 로그인';
}
async function loadAuth() {
  let a;
  try { a = await (await fetch('/api/auth', { cache: 'no-store' })).json(); } catch { return; }
  const t = $('#authBadge');
  authMissing = a.level === 'missing';
  if (a.loggingIn) return showAuthWaiting();
  // 로그인 상태는 🔑 로그인 버튼 색으로만: 초록 = 로그인됨 · 빨강 = 로그인 필요 (자세한 건 마우스 올리면)
  const ok = a.level === 'ok', checking = !ok && a.level !== 'expired' && !authMissing;
  t.className = 'chip auth ' + (ok ? 'ok' : checking ? '' : 'expired');
  const detail = a.authError ? `인증 실패: ${a.authError.message}` : authMissing ? 'Claude 실행 파일을 찾지 못했어요' : a.kind === 'apikey' ? 'API 키 사용' : a.method && a.method !== 'none' ? `로그인 방식: ${a.method}` : '';
  t.title = (ok ? '로그인돼 있어요 · 누르면 다시 로그인' : checking ? '로그인 확인 중…' : '로그인이 필요해요 · 누르면 로그인') + (detail ? `
${detail}` : '');
  if (a.level === 'expired' && store.get('authWarned') !== 'expired') {
    store.set('authWarned', 'expired');
    desk('🔑 로그인이 필요해요', '세션 텃밭의 [🔑 로그인]을 눌러 다시 로그인하세요', { tag: 'auth' });
  }
  if (a.level === 'ok') store.set('authWarned', null);
}
// 로그인 창이 열려 있는 동안엔 따로 표시하지 않는다 (끝나면 서버가 바로 알려 줌 → onAuthEvent → ✓)
function showAuthWaiting() {}
function onAuthEvent(ev) {
  if (ev.phase === 'waiting') return showAuthWaiting();
  loadAuth();
  if (ev.phase === 'ok') chime(); // 헤더가 "✅ 로그인"으로 바뀜
}
var authMissing = false;
async function openLogin() {
  if (authMissing) { alert('Claude 실행 파일을 찾지 못했어요.\n세션 텃밭 설치가 덜 된 것 같아요. 설치 파일을 다시 실행해 주세요.'); return; }
  if (!confirm('로그인 창을 열까요?\n브라우저에서 내 Claude 계정으로 로그인하면, 끝나는 순간 텃밭에 바로 반영돼요.')) return;
  const r = await fetch('/api/login', { method: 'POST' });
  if (r.ok) showAuthWaiting();
}
$('#authBadge').addEventListener('click', openLogin);
document.addEventListener('click', e => { if (e.target.closest('[data-login]')) openLogin(); });
loadProvider();
loadAuth();
setInterval(loadAuth, 60 * 1000);

// ---------- 새 버전 적용 (서버 코드가 바뀌면 버튼 표시 → 누르면 서버 재시작) ----------
let versionInfo = null;
async function checkVersion() {
  const b = $('#updateBtn');
  let r; try { r = await fetch('/api/version', { cache: 'no-store' }); } catch { return; }
  versionInfo = await r.json();
  if (versionInfo.app) { $('#appVer').textContent = 'v' + versionInfo.app; $('#setVer').textContent = 'v' + versionInfo.app; }
  b.classList.toggle('hidden', !versionInfo.outdated);
  b.textContent = versionInfo.queued ? '⏳ 다 자라면 적용' : '🔄 새 버전 적용';
  b.disabled = !!versionInfo.queued;
  b.title = versionInfo.busy ? `자라는 중인 작물이 ${versionInfo.busy}개 있어요. 끝난 뒤에 적용돼요.` : '서버 코드가 바뀌었어요. 눌러서 적용 (연결된 세션은 다음에 보내면 이어서 열려요)';
}
$('#updateBtn').addEventListener('click', async () => {
  if (!versionInfo) return;
  if (!confirm('서버를 새 버전으로 다시 시작할까요?\n텃밭에 연결된 세션은 잠깐 끊기고, 다음에 질문을 보내면 이어서 열려요.')) return;
  const before = versionInfo.startedAt;
  const r = await fetch('/api/restart', { method: 'POST' });
  if (!r.ok) return;
  const queued = r.status === 202;
  if (!queued) { $('#updateBtn').textContent = '🔄 다시 시작하는 중…'; $('#updateBtn').disabled = true; }
  if (queued) { $('#updateBtn').textContent = '⏳ 다 자라면 적용'; $('#updateBtn').disabled = true; }
  for (let i = 0; i < (queued ? 3600 : 40); i++) {
    await new Promise(res => setTimeout(res, 500));
    try { const v = await (await fetch('/api/version', { cache: 'no-store' })).json(); if (v.startedAt !== before) { location.reload(); return; } } catch {}
  }
  // 서버가 안 돌아오면 위쪽 "서버가 꺼져 있어요 · 다시 켜기" 띠가 뜬다
});
checkVersion();
setInterval(checkVersion, 30 * 1000);

// ---------- 사용량 (오른쪽 아래) ----------
// 'claude-opus-5-5' → 'Opus 5.5'
function prettyModel(id) {
  if (!id) return '?';
  const m = String(id).replace(/^claude-/, '').replace(/-\d{8}$/, '').split('-');
  const name = m.filter(x => !/^\d+$/.test(x)).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
  const ver = m.filter(x => /^\d+$/.test(x)).join('.');
  return [name, ver].filter(Boolean).join(' ') || id;
}
function fmtTok(n) {
  if (!n) return '0';
  if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M';
  if (n >= 1e3) return Math.round(n / 1e3) + 'K';
  return String(n);
}
function fmtReset(ms) {
  if (!ms) return '';
  const d = new Date(ms), now = new Date();
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const sameDay = d.toDateString() === now.toDateString();
  const tomorrow = new Date(now.getTime() + 86400000).toDateString() === d.toDateString();
  return sameDay ? `${hm} 초기화` : tomorrow ? `내일 ${hm} 초기화` : `${d.getMonth() + 1}/${d.getDate()} ${hm} 초기화`;
}
let usageData = null;
async function loadUsage(force) {
  try { usageData = await (await fetch('/api/usage' + (force ? '?refresh=1' : ''), { cache: 'no-store' })).json(); } catch { return; }
  renderUsage();
}
function renderUsage() {
  const u = usageData; if (!u) return;
  const p = u.plan;
  $('#usagePlan').textContent = p?.subscription ? `${p.subscription} 플랜` : '';
  let lim = '';
  if (p?.available && p.limits.length) {
    lim = p.limits.map(l => {
      const used = Math.max(0, Math.min(100, Math.round(l.used)));
      const lvl = used >= 90 ? 'hot' : used >= 70 ? 'warm' : 'ok';
      return `<div class="usage-row" title="${esc(l.label)}: ${used}% 사용, ${100 - used}% 남음">
        <span class="usage-lbl">${esc(l.label)}</span><span class="usage-pct">${100 - used}% 남음</span>
        <span class="usage-bar"><i class="${lvl}" style="width:${used}%"></i></span>
        <span class="usage-reset">${esc(fmtReset(l.resetsAt))}</span></div>`;
    }).join('');
  } else if (p?.error) lim = `<div class="usage-note">한도를 못 읽었어요: ${esc(p.error)}</div>`;
  else if (p && !p.available) lim = '<div class="usage-note">플랜 한도 정보가 없어요 (API 키 사용이거나 지원 안 하는 계정)</div>';
  else lim = '<div class="usage-note">한도 확인 중…</div>';
  $('#usageLimits').innerHTML = lim;
  const rows = Object.entries(u.today?.byModel || {}).sort((a, b) => (b[1].output + b[1].input + b[1].cacheWrite) - (a[1].output + a[1].input + a[1].cacheWrite));
  $('#usageToday').innerHTML = rows.length
    ? `<div class="usage-sub">오늘 쓴 토큰 · 세션 ${u.today.sessions}개 (터미널 포함)</div>` + rows.map(([m, t]) => `
      <div class="usage-model" title="${esc(m)}"><b>${esc(prettyModel(m))}</b><span>입력 ${fmtTok(t.input + t.cacheWrite)} · 출력 ${fmtTok(t.output)}</span><small>캐시 재사용 ${fmtTok(t.cacheRead)}</small></div>`).join('')
    : '<div class="usage-sub">오늘 쓴 토큰 없음</div>';
  renderUsageCurrent();
}
function renderUsageCurrent() {
  const s = data.sessions.find(x => x.id === selectedId);
  const box = $('#usageCurrent');
  if (!s || !s.model) { box.innerHTML = '<span class="usage-note">작물을 고르면 그 세션의 모델이 보여요</span>'; return; }
  const t = s.tokens || {};
  box.innerHTML = `${CROPS[cropOf(s)].emoji} 이 작물: <b>${esc(prettyModel(s.model))}</b> · 누적 출력 ${fmtTok(t.output)}`;
}
$('#usageRefresh').addEventListener('click', () => { const b = $('#usageRefresh'); b.disabled = true; b.classList.add('spin'); Promise.resolve(loadUsage(true)).finally(() => { b.disabled = false; b.classList.remove('spin'); }); });
loadUsage();
setInterval(() => loadUsage(), 60 * 1000);

// ---------- 세션 이름 바꾸기 (제목 옆 ✏️) ----------
// 제목 자리에서 바로 고친다: Enter·저장 = 저장, Esc·취소 = 취소, 바깥 클릭 = 저장
var renamingId = null, renameOrig = '', renameBusy = false;
function startRename(s) {
  const box = document.querySelector('#detailBody .d-title');
  if (!box) return;
  renamingId = s.id; renameOrig = s.title; renameErr = null;
  box.innerHTML = `<input class="rename-in" maxlength="80" value="${esc(s.title)}"> <button class="btn primary rename-ok">저장</button> <button class="btn rename-no">취소</button>`;
  const inp = box.querySelector('.rename-in');
  inp.focus(); inp.select();
}
let renameErr = null; // 이름 바꾸기 실패 → 입력칸 아래에 이유
async function finishRename(save) {
  const inp = document.querySelector('.rename-in');
  const id = renamingId, title = (inp?.value || '').trim();
  if (!id || renameBusy) return;
  renamingId = null; renameBusy = true;
  try {
    if (save && title && title !== renameOrig) {
      const r = await fetch('/api/rename', { method: 'POST', body: JSON.stringify({ id, title }) });
      const j = await r.json().catch(() => ({}));
      const s = data.sessions.find(x => x.id === id);
      if (r.ok) { if (s) { s.title = j.title || title; s.renamed = true; } }
      else renameErr = { id, msg: j.error || '이름을 못 바꿨어요' };
    }
  } finally {
    renameBusy = false;
    detailSig = ''; renderDetail(); renderLists();
    if (renameErr) {
      const { id: eid, msg } = renameErr, es = data.sessions.find(x => x.id === eid);
      if (es && eid === selectedId) {
        startRename(es);
        const box = document.querySelector('#detailBody .d-title'), i = box?.querySelector('.rename-in');
        if (i) { i.value = title; i.classList.add('invalid'); box.insertAdjacentHTML('beforeend', `<div class="field-note">${esc(msg)}</div>`); }
      }
      renameErr = null;
    }
    poll();
  }
}
document.addEventListener('keydown', e => {
  if (!e.target.classList?.contains('rename-in')) return;
  if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); finishRename(true); }
  if (e.key === 'Escape') { e.preventDefault(); finishRename(false); }
});
document.addEventListener('mousedown', e => {
  if (e.target.closest('.rename-ok')) { e.preventDefault(); finishRename(true); }
  else if (e.target.closest('.rename-no')) { e.preventDefault(); finishRename(false); }
});
document.addEventListener('focusout', e => { if (e.target.classList?.contains('rename-in')) setTimeout(() => { if (renamingId && document.activeElement?.classList?.contains('rename-in') !== true) finishRename(true); }, 0); });

// ---------- 열 너비 조절 (경계선 끌기 · 더블클릭 = 기본값) ----------
// 너비는 창 대비 비율로 저장해서 창 크기를 바꿔도 비율이 유지된다
const COLS = { left: { v: '--lw', min: 300 }, inbox: { v: '--iw', min: 240 } };
const MID_MIN = 380; // 가운데 상세는 최소 이 너비는 남긴다
const mainEl = document.querySelector('main');
function applyCols() {
  const w = store.get('cols', {});
  for (const [k, c] of Object.entries(COLS)) {
    if (w[k]) mainEl.style.setProperty(c.v, (w[k] * 100).toFixed(2) + '%'); else mainEl.style.removeProperty(c.v);
  }
}
document.querySelectorAll('.gutter').forEach(g => {
  const side = g.dataset.side, other = side === 'left' ? 'inbox' : 'left';
  g.addEventListener('pointerdown', e => {
    e.preventDefault();
    g.setPointerCapture(e.pointerId);
    g.classList.add('drag'); document.body.classList.add('resizing');
    const rect = mainEl.getBoundingClientRect();
    const inner = rect.width - 28 - 24; // 좌우 패딩 + 경계선·간격
    const otherW = document.getElementById(other).getBoundingClientRect().width;
    const move = ev => {
      const x = side === 'left' ? ev.clientX - rect.left - 14 : rect.right - 14 - ev.clientX;
      const px = Math.max(COLS[side].min, Math.min(x, inner - otherW - MID_MIN));
      const w = store.get('cols', {});
      w[side] = px / rect.width;
      store.set('cols', w); applyCols();
    };
    const up = () => {
      g.classList.remove('drag'); document.body.classList.remove('resizing');
      g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up);
      window.dispatchEvent(new Event('resize')); // 하늘 캔버스 다시 맞추기
    };
    g.addEventListener('pointermove', move); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
  });
  g.addEventListener('dblclick', () => { const w = store.get('cols', {}); delete w[side]; store.set('cols', w); applyCols(); window.dispatchEvent(new Event('resize')); });
});
applyCols();
