// 텃밭에서 직접 키우기: 실시간 답 · 입력창 · 농부 질문함 · 권한 · 새로 심기 · 모델
// © 2026 김가남 (Ganam Kim) · MIT License
const MODE_LABEL = { default: '✋ 하나하나', acceptEdits: '✏️ 수정 자동', plan: '📋 계획만', bypassPermissions: '⚡ 전부 허용' };
let composeMode = store.get('composeMode', 'default');
const runs = new Map();     // key -> 서버 run 상태(스냅샷 + 이벤트로 유지)

const runOf = id => id ? (runs.get(id) || [...runs.values()].find(r => r.sessionId === id)) : null;
const titleOfRun = run => data.sessions.find(s => s.id === run.sessionId)?.title || '새로 심은 작물';
const cropNo = run => { const i = planted.findIndex(s => s.id === run.sessionId); return i >= 0 ? i + 1 : null; };
const api = (p, body) => fetch(p, { method: 'POST', body: JSON.stringify(body || {}) })
  .then(async r => ({ ok: r.ok, status: r.status, ...(await r.json().catch(() => ({}))) }))
  .catch(() => { serverLost(); return { ok: false, status: 0, error: '텃밭 서버와 연결이 끊겼어요. 다시 연결하는 중이에요' }; });

// ---------- 서버 이벤트 ----------
// 오래 자리를 비우면(절전·화면 잠금) 연결이 소리 없이 죽어 있을 수 있다.
// 서버가 15초마다 ping을 보내니, 45초 넘게 아무 소식이 없으면 다시 연결해서 최신 상태(snapshot)를 받는다.
let es = null, lastEventAt = Date.now();
function connectEvents() {
  try { es?.close(); } catch {}
  lastEventAt = Date.now();
  es = new EventSource('/api/events');
  es.onmessage = e => { lastEventAt = Date.now(); onEvent(JSON.parse(e.data)); };
  es.onerror = () => { es.close(); setTimeout(connectEvents, 3000); };
}
setInterval(() => { if (Date.now() - lastEventAt > 45000) connectEvents(); }, 10000);
const wake = () => { if (Date.now() - lastEventAt > 20000) connectEvents(); poll(); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
window.addEventListener('focus', wake);
window.addEventListener('online', wake);

// 서버가 응답이 없으면 화면 위에 띠를 띄우고, 돌아오면 저절로 다시 붙는다
let lostAt = 0;
function serverLost() {
  if (!lostAt) lostAt = Date.now();
  const bar = $('#lostBar');
  bar.classList.remove('hidden');
  if (bar.dataset.state === 'button' || (bar.dataset.state === 'shown' && Date.now() - lostAt < 20000)) return;
  bar.dataset.state = 'shown';
  bar.innerHTML = Date.now() - lostAt > 20000
    ? `🔌 텃밭 서버가 꺼져 있어요. <button id="relaunchBtn" class="btn primary">🔌 다시 켜기</button>
       <small class="relaunch-tip">처음 한 번은 브라우저가 "열까요?" 하고 물어봐요 → 열기. 안 되면 바탕화면의 <b>세션 텃밭</b> 아이콘을 눌러 주세요 (새 창은 안 떠요).</small>`
    : '🔌 텃밭 서버와 연결이 끊겼어요. 다시 연결하는 중…';
  if (Date.now() - lostAt > 20000) bar.dataset.state = 'button';
}
// [다시 켜기] → Windows에 등록된 sessionfarm:// 링크 → launch.vbs가 서버를 켜고 이 창을 앞으로 꺼냄
document.addEventListener('click', e => {
  if (!e.target.closest('#relaunchBtn')) return;
  e.target.closest('#relaunchBtn').textContent = '⏳ 켜는 중…';
  location.href = 'sessionfarm://start';
});
function serverBack() {
  if (!lostAt) return;
  lostAt = 0;
  $('#lostBar').classList.add('hidden');
  $('#lostBar').dataset.state = '';
  connectEvents();
}

function onEvent(ev) {
  if (ev.t === 'auth') return onAuthEvent(ev);   // 로그인 창 열림·끝남
  if (ev.t === 'snapshot') {
    runs.clear();
    for (const r of ev.runs) runs.set(r.key, r);
  } else {
    let run = runs.get(ev.run) || (ev.oldKey && runs.get(ev.oldKey));
    switch (ev.t) {
      case 'ping': return;
      case 'turn':
        if (!run) { run = { key: ev.run, sessionId: ev.sessionId, cwd: ev.cwd, pending: [], items: [] }; runs.set(ev.run, run); }
        Object.assign(run, { busy: true, items: [], prompt: ev.prompt, mode: ev.mode, model: ev.model || run.model });
        break;
      case 'init':
        if (run && run.key !== ev.run) { runs.delete(run.key); run.key = ev.run; runs.set(ev.run, run); }
        if (run) run.sessionId = ev.sessionId;
        if (ev.oldKey && selectedId === ev.oldKey) selectedId = ev.sessionId;
        break;
      case 'delta':
        if (run) { const last = run.items.at(-1); if (last?.k === 'text') last.s += ev.d; else run.items.push({ k: 'text', s: ev.d }); }
        break;
      case 'tool': if (run && ev.item) run.items.push(ev.item); else if (run && ev.refresh) { const i = run.items.findLastIndex(x => x.k === 'shield'); if (i >= 0) run.items[i] = { ...run.items[i], s: '명령 결과가 회사 보안 장비에 통째로 가려져서, Claude는 그 내용을 못 봤어요', masked: true }; } break;
      case 'perm':
        if (run) {
          run.pending.push(ev.perm); chime(true);
          addNews('waiting', { id: run.sessionId || run.key, title: titleOfRun(run) }); // 보고 있는 작물이면 읽음으로만 남음
          const p = ev.perm, what = p.kind === 'ask' ? '❓ 질문이 있어요' : p.kind === 'plan' ? '📋 계획을 확인해 주세요' : `🔧 ${p.tool} 실행해도 될까요?`;
          desk(`🐔 ${what} · ${titleOfRun(run)}`, p.kind === 'perm' ? p.summary : (p.questions?.[0]?.question || '농부 질문함에서 답해 주세요'), { tag: 'ask-' + (run.sessionId || run.key), id: run.sessionId || run.key });
        }
        break;
      case 'permDone': if (run) run.pending = run.pending.filter(p => p.reqId !== ev.reqId); break;
      case 'mode': if (run) run.mode = ev.mode; break;
      case 'model': if (run) run.model = ev.model; break;
      case 'done':
        if (run) { run.busy = false; run.lastErrors = ev.ok ? null : { subtype: ev.subtype, errors: ev.errors }; }
        if (!ev.ok) {
          const first = String(ev.errors?.[0] || ev.subtype || '').split('\n').filter(Boolean).slice(0, 2).join(' · ');
          const why = ev.shield ? '회사 보안 장비가 막았어요 (작물을 눌러 자세히 보기)' : `${ev.subtype === 'blocked_by_hook' ? '훅이 질문을 막았어요' : '자라다가 멈췄어요'}: ${first.slice(0, 160)}`;
          restorePrompt(run, why);
          if (run) addNews(ev.shield ? 'shield' : ev.subtype === 'blocked_by_hook' ? 'blocked' : 'stopped', { id: run.sessionId || run.key, title: titleOfRun(run) });
          chime(true);
        }
        poll(); break;
      case 'closed':
        runs.delete(ev.run); if (run) runs.delete(run.key);
        if (ev.reason?.crashed && run?.busy) restorePrompt(run, '벌레가 생겼어요: ' + String(ev.reason.message || '').slice(0, 140));
        if (ev.reason?.crashed) { if (run) addNews('crashed', { id: run.sessionId || run.key, title: titleOfRun(run) }); chime(true); }
        poll(); break;
    }
  }
  renderLive();
  if (ev.t !== 'delta') { renderInbox(); renderComposer(); }
  if (ev.t === 'done') setTimeout(() => loadUsage(true), 1500);
  if (ev.t === 'usage') loadUsage();
}

// ---------- 실시간 답 ----------
function renderLive() {
  const box = $('#liveBox'), run = runOf(selectedId);
  if (!run || !run.busy) { box.classList.add('hidden'); box.innerHTML = ''; return; }
  holdScroll(() => {
    box.classList.remove('hidden');
    box.innerHTML = `
      <div class="live-head"><h3>🌱 지금 자라는 중 · ${MODE_LABEL[run.mode] || run.mode}</h3></div>
      <div class="bubble" style="margin-bottom:8px">🧾 ${esc(run.prompt)}</div>
      <div class="answer">${run.items.map(it => it.k === 'tool'
        ? `<div class="tool-line">🔧 ${esc(it.name)} · ${esc(it.s)}</div>`
        : it.k === 'shield' ? `<div class="shield-note">🛡️ ${esc(it.s)}${it.detail ? `<div class="shield-msg">${esc(it.detail)}</div>` : ''}</div>`
        : `<div class="live-text">${esc(it.s)}</div>`).join('')}${run.pending.length ? '<div class="tool-line">🐔 질문함에서 답을 기다려요</div>' : '<span class="cursor"></span>'}</div>`;
  });
}

// ---------- 입력창 ----------
function renderComposer() {
  const s = data.sessions.find(x => x.id === selectedId), run = runOf(selectedId);
  const show = !!(s || run);
  $('#composer').classList.toggle('hidden', !show);
  if (!show) return;
  const mode = run ? run.mode : composeMode;
  syncModelSel(s, run);
  document.querySelectorAll('.mode').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
  // 정책상 '전부 허용'이 막혀 있으면 버튼을 막는다 (세션 폴더의 프로젝트 설정까지 반영)
  const pol = bypassPolicyFor(run?.sessionId || s?.id);
  const bp = document.querySelector('.mode[data-mode="bypassPermissions"]');
  bp.disabled = !!pol?.blocked;
  bp.title = pol?.blocked ? `정책상 못 써요 — ${pol.source}` : '묻지 않고 전부 진행해요';
  $('#connInfo').textContent = run ? (run.busy ? '🌱 자라는 중' : '🔌 연결됨 · 15분 쉬면 자동으로 닫혀요') : '';
  $('#stopBtn').classList.toggle('hidden', !run?.busy);
  $('#closeBtn').classList.toggle('hidden', !run || !!run.busy);

  // 터미널 등 텃밭 밖에 열려 있으면 잠근다 — 거기를 닫으면 자동으로 풀린다 (두 곳에서 쓰면 기록이 꼬임)
  const away = s && !run && s.openIn;
  const lock = $('#lockMsg');
  lock.classList.toggle('hidden', !away);
  if (away) lock.innerHTML = `💻 이 세션은 지금 <b>${esc(away.where)}</b>에 열려 있어요${away.busy ? ' (작업 중)' : ''}. ${esc(away.where)}${eulReul(away.where)} 닫으면 여기서 바로 이어서 할 수 있어요.`;
  $('#prompt').disabled = !!away;
  $('#sendBtn').disabled = !!run?.busy || !!away;
}

// ---------- 울타리: 보내기 전 검사 ----------
// 걸리면 경고 칸에 [이름표로 바꿔 보내기] [그대로 보내기] [고치기]. 원문은 앞뒤 몇 글자만 보여준다
async function secretGate(boxSel, inputSel, onSend) {
  const box = $(boxSel), input = $(inputSel);
  const text = input.value.trim();
  const r = await api('/api/scan', { text });
  const found = r.ok && Array.isArray(r.found) ? r.found : [];
  if (!found.length) { box.classList.add('hidden'); return onSend(text, false); }
  const kinds = [...new Set(found.map(f => f.type))];
  box.innerHTML = `<div class="secret-title">⚠️ 보내기 전에 확인해 주세요 — ${esc(kinds.join(', '))}처럼 보이는 게 ${found.length}개 있어요</div>
    <ul class="secret-list">${found.map(f => `<li><b>${esc(f.type)}</b> <code>${esc(f.preview)}</code></li>`).join('')}</ul>
    <div class="secret-sub">이름표로 바꿔 보내면 이름·메일 등은 <code>[이름1]</code> 같은 이름표로 나가고, 답에서는 텃밭 화면에 원래 값으로 보여요. 비밀키는 <code>[가림]</code>으로 지워져요.</div>
    <div class="actions">
      <button class="btn primary" data-secret="mask">🙈 이름표로 바꿔 보내기</button>
      ${r.blocksRaw ? '' : '<button class="btn warn" data-secret="raw">그대로 보내기</button>'}
      <button class="btn" data-secret="edit">✏️ 고치기</button>
    </div>`;
  box.classList.remove('hidden');
  box.onclick = e => {
    const b = e.target.closest('[data-secret]'); if (!b) return;
    box.classList.add('hidden');
    if (b.dataset.secret === 'mask') api('/api/pseudonymize', { text, lang: window.FarmLang?.lang }).then(p => { if (p.ok && p.text) onSend(p.text, true); else fieldNote(inputSel === '#prompt' ? '#composerNote' : '#newNote', '이름표로 바꾸지 못했어요. 직접 고쳐 주세요', inputSel); });
    else if (b.dataset.secret === 'raw') onSend(text, true);
    else { input.focus(); const f = found[0]; input.setSelectionRange?.(f.start, f.end); }
  };
}
// 보낸 질문이 막히거나 실패하면 입력창에 되돌려 놓는다 (질문이 공중분해되지 않게)
function restorePrompt(run, why) {
  const text = run?.prompt;
  if (!text) return;
  const mine = runOf(selectedId) === run || selectedId === run.sessionId || selectedId === run.key;
  const input = $('#prompt');
  if (mine && !input.value.trim()) {
    input.value = text;
    fieldNote('#composerNote', `보내지 못해서 질문을 입력창에 되돌려 놨어요 — ${why || '고쳐서 다시 보내 주세요'}`, '#prompt');
  }
}
for (const [inp, box, note] of [['#prompt', '#secretWarn', '#composerNote'], ['#newPrompt', '#newSecretWarn', '#newNote']]) $(inp).addEventListener('input', () => { $(box).classList.add('hidden'); fieldNote(note, '', inp); });

// 검사하는 동안 Enter를 또 눌러도 두 번 보내지지 않게
let gating = false;
async function gated(fn) { if (gating) return; gating = true; try { await fn(); } finally { gating = false; } }
function sendPrompt() { gated(() => secretGate('#secretWarn', '#prompt', doSend)); }
async function doSend(text, secretOk) {
  if (!text) return;
  const s = data.sessions.find(x => x.id === selectedId), run = runOf(selectedId);
  const id = run?.sessionId || s?.id;
  const r = await api('/api/send', { id, prompt: text, mode: run ? run.mode : composeMode, model: $('#modelSel').value, secretOk });
  if (r.status === 422) { fieldNote('#composerNote', '비밀키나 개인정보처럼 보이는 게 있어요. 확인해 주세요', '#prompt'); return; }
  if (r.status === 409) { fieldNote('#composerNote', r.message || '다른 곳에 열려 있는 세션이에요', '#prompt'); poll(); return; }
  if (!r.ok) { fieldNote('#composerNote', failText(r, '보내지 못했어요'), '#prompt'); return; }
  fieldNote('#composerNote', '', '#prompt');
  $('#prompt').value = '';
}

// 서버 오류 → 화면 문구
const failText = (r, fallback) => `${r.error || fallback}${r.original ? ` — 원문: ${r.original}` : ''}`;

// 세션별 '전부 허용' 정책 (프로젝트 .claude/settings*.json 포함). 없으면 전역(config.bypass)
const policyCache = new Map();
function bypassPolicyFor(id) {
  if (!id) return config.bypass;
  if (policyCache.has(id)) return policyCache.get(id);
  policyCache.set(id, config.bypass);
  fetch('/api/policy?id=' + encodeURIComponent(id)).then(r => r.json()).then(j => { policyCache.set(id, j.bypass); renderComposer(); }).catch(() => {});
  return config.bypass;
}
async function pickMode(mode) {
  const run = runOf(selectedId);
  if (mode === 'bypassPermissions' && bypassPolicyFor(run?.sessionId || selectedId)?.blocked) {
    return; // 버튼이 이미 흐리고, 마우스를 올리면 이유가 보임
  }
  if (run) {
    const r = await api('/api/mode', { run: run.key, mode });
    if (!r.ok) { fieldNote('#composerNote', failText(r, '권한을 못 바꿨어요')); return; }
  } else { composeMode = mode; store.set('composeMode', mode); renderComposer(); }
}

// ---------- 🐔 농부 질문함 ----------
// 카드마다 DOM을 따로 유지한다: 새 질문이 와도 이미 적던 내용·고른 선택지가 지워지지 않게
function allPending() {
  return [...runs.values()].flatMap(run => run.pending.map(p => ({ run, p }))).sort((a, b) => a.p.at - b.p.at);
}
const KIND_LABEL = { perm: '🔧 허락', ask: '❓ 질문', plan: '📋 계획' };
function cardBody(p) {
  if (p.kind === 'ask') {
    return (p.questions || []).map((q, qi) => `
      <div class="q-block" data-qi="${qi}" data-multi="${q.multiSelect ? 1 : 0}">
        <div class="q-head"><span class="chip-s">${esc(q.header)}</span> ${esc(q.question)}</div>
        ${q.options.map(o => `<button class="opt" data-label="${esc(o.label)}">${esc(o.label)}<small>${esc(o.description)}</small></button>`).join('')}
        <input class="deny-msg q-other" placeholder="직접 입력 (선택)">
      </div>`).join('') + `
      <div class="actions right">
        <button class="btn primary" data-perm="answer">✅ 답하기</button>
        <button class="btn warn" data-perm="deny">건너뛰기</button>
      </div>`;
  }
  if (p.kind === 'plan') {
    return `<details class="card-more" open><summary>계획 보기</summary><div class="answer">${md(p.plan || '')}</div></details>
      <input class="deny-msg deny-in" placeholder="고칠 점 (선택)">
      <div class="actions right">
        <button class="btn primary" data-perm="allow">✅ 이대로 진행</button>
        <button class="btn warn" data-perm="deny">✏️ 더 다듬기</button>
      </div>`;
  }
  const d = p.detail || {};
  const code = d.old != null
    ? `<div class="diff-lbl">− 바꾸기 전</div><div class="perm-code">${esc(d.old)}</div><div class="diff-lbl">+ 바꾼 후</div><div class="perm-code">${esc(d.new)}</div>`
    : d.new != null
      ? `<div class="diff-lbl">+ 새로 쓸 내용</div><div class="perm-code">${esc(d.new)}</div>`
      : `<div class="perm-code">${esc(d.text || p.summary)}</div>`;
  return `<div class="perm-title">${esc(p.title || `${p.tool} 실행해도 될까요?`)}</div>
    ${p.reason ? `<div class="perm-reason">${esc(p.reason)}</div>` : ''}
    <div class="perm-summary" title="${esc(p.summary)}">${esc(p.tool)} · ${esc(p.summary)}</div>
    <details class="card-more"><summary>자세히 보기</summary>${code}</details>
    <input class="deny-msg deny-in" placeholder="거절 이유나 대신 할 일 (선택)">
    <div class="actions right">
      <button class="btn primary" data-perm="allow">✅ 허용</button>
      <button class="btn warn" data-perm="deny">❌ 거절</button>
    </div>`;
}
function renderInbox() {
  const box = $('#inboxList'), inline = $('#inlineInbox');
  const all = allPending();
  const selRun = runOf(selectedId);
  const compact = compactMQ.matches;
  // 작업 모드: 고른 작물의 카드는 입력창 바로 위, 나머지는 서랍(질문함)
  const here = compact && selRun ? all.filter(x => x.run === selRun) : [];
  const rest = all.filter(x => !here.includes(x));
  const list = $('#inboxMine').checked && !compact ? rest.filter(x => x.run === selRun) : rest;
  const cnt = $('#inboxCount');
  cnt.textContent = all.length; cnt.classList.toggle('hidden', !all.length);
  document.title = all.length ? `(${all.length}) 세션 텃밭` : '세션 텃밭';

  const want = new Set([...list, ...here].map(x => x.p.reqId));
  for (const el of [...document.querySelectorAll('#inboxList .icard, #inlineInbox .icard')]) if (!want.has(el.dataset.req)) el.remove();
  const place = (container, items) => {
    let prev = null;
    for (const { run, p } of items) {
      let el = document.querySelector(`.icard[data-req="${p.reqId}"]`);
      if (!el) {
        el = document.createElement('div');
        el.className = `icard kind-${p.kind} fresh`;
        el.dataset.req = p.reqId;
        el.innerHTML = `<div class="icard-head"><span class="icard-no"></span><span class="icard-title"></span><span class="chip-s">${KIND_LABEL[p.kind] || p.kind}</span></div>
          <div class="icard-sub"></div><div class="icard-body">${cardBody(p)}</div>`;
        setTimeout(() => el.classList.remove('fresh'), 1600);
      }
      el.dataset.run = run.key;
      const no = cropNo(run), s = data.sessions.find(x => x.id === run.sessionId);
      el.querySelector('.icard-no').textContent = no ? no : '🌱';
      el.querySelector('.icard-title').textContent = `${s ? CROPS[cropOf(s)].emoji + ' ' : ''}${titleOfRun(run)}`;
      el.querySelector('.icard-sub').textContent = `${MODE_LABEL[run.mode] || run.mode} · ${fmtAgo(p.at)}`;
      el.classList.toggle('mine', !!selRun && run === selRun);
      const at = prev ? prev.nextSibling : container.firstChild;
      if (el !== at) container.insertBefore(el, at);   // 다른 칸에 있던 카드도 DOM째 옮겨서 적던 글이 남는다
      prev = el;
    }
  };
  place(box, list);
  place(inline, here);
  inline.classList.toggle('hidden', !here.length);
  let empty = box.querySelector('.inbox-empty');
  if (!list.length) {
    if (!empty) { empty = document.createElement('div'); empty.className = 'inbox-empty'; box.appendChild(empty); }
    empty.innerHTML = all.length ? `이 작물은 조용해요.<br>다른 작물에 질문 ${all.length}개가 있어요.` : '🧑‍🌾 농부가 물어볼 게 생기면<br>여기에 쌓여요.<br><small>다른 작물 돌보면서 틈틈이 답하면 돼요.</small>';
  } else if (empty) empty.remove();
  // 작업 모드: 다른 작물의 질문이 있으면 띠로 알림
  const bar = $('#inboxBar');
  const unread = typeof news !== 'undefined' ? news.filter(n => !n.read).length : 0;
  bar.textContent = [rest.length && `🐔 질문 ${rest.length}개`, unread && `🔔 새 알림 ${unread}개`].filter(Boolean).join(' · ') + ' — 열기';
  bar.classList.toggle('hidden', !compact || (!rest.length && !unread));
  // 질문·알림 수가 늘었을 때만 다시 깜빡임 (애니메이션을 처음부터 다시)
  const barCnt = rest.length + unread;
  if (barCnt > (bar._cnt || 0)) { bar.classList.remove('flash'); void bar.offsetWidth; bar.classList.add('flash'); }
  bar._cnt = barCnt;
  if (!rest.length && !unread && document.body.classList.contains('drawer-open') && compact) closeDrawer();
}
function openDrawer() { document.body.classList.add('drawer-open'); $('#drawerBackdrop').classList.remove('hidden'); }
function closeDrawer() { document.body.classList.remove('drawer-open'); $('#drawerBackdrop').classList.add('hidden'); }
$('#inboxBar').addEventListener('click', openDrawer);
$('#inboxClose').addEventListener('click', closeDrawer);
$('#drawerBackdrop').addEventListener('click', closeDrawer);
compactMQ.addEventListener('change', () => { closeDrawer(); renderInbox(); });
async function answerCard(card, kind) {
  const { run, req } = card.dataset;
  const body = { run, reqId: req, allow: kind !== 'deny', message: card.querySelector('.deny-in')?.value.trim() || undefined };
  if (kind === 'answer') {
    const p = allPending().find(x => x.p.reqId === req)?.p;
    if (!p) return;
    body.answers = {};
    card.querySelectorAll('.q-block').forEach(el => {
      const q = p.questions[+el.dataset.qi];
      const picked = [...el.querySelectorAll('.opt.on')].map(b => b.dataset.label);
      const other = el.querySelector('.q-other').value.trim();
      if (other) picked.push(other);
      if (picked.length) body.answers[q.question] = picked.join(', ');
    });
    if (!Object.keys(body.answers).length) { cardNote(card, '선택지를 골라 주세요'); return; }
  }
  card.classList.add('sending');
  card.querySelectorAll('button').forEach(b => (b.disabled = true));
  const r = await api('/api/answer', body);
  if (!r.ok) { card.classList.remove('sending'); card.querySelectorAll('button').forEach(b => (b.disabled = false)); cardNote(card, '이미 끝난 질문이에요'); }
}
function cardNote(card, msg) {
  let el = card.querySelector('.field-note');
  if (!el) { el = document.createElement('div'); el.className = 'field-note'; card.appendChild(el); }
  el.textContent = msg;
}
// 작물을 고르면 그 작물의 질문 카드를 보여 준다
function focusInboxFor(id) {
  const run = runOf(id);
  const el = run && [...document.querySelectorAll('#inboxList .icard, #inlineInbox .icard')].find(c => c.dataset.run === run.key);
  if (el) { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); el.classList.add('fresh'); setTimeout(() => el.classList.remove('fresh'), 1200); }
}

// ---------- 🌱 새로 심기 ----------
let config = { projects: [], bypass: null };
async function loadConfig() {
  try { config = await (await fetch('/api/config')).json(); } catch { return; }
  const o = document.querySelector('#newMode option[value="bypassPermissions"]');
  if (o) { o.disabled = !!config.bypass?.blocked; if (config.bypass?.blocked) o.textContent = `${MODE_LABEL.bypassPermissions} (정책상 금지)`; }
  renderComposer();
}
function openNew() {
  const sel = $('#newCwd');
  const cur = data.sessions.find(x => x.id === selectedId)?.cwd;
  // 목록 = 직접 고른 폴더(최근 10개, 이 PC에 저장) + 세션 기록에 있는 폴더
  const seenDirs = new Set(), list = [];
  for (const p of [...store.get('pickedCwds', []), ...config.projects]) if (!seenDirs.has(p.toLowerCase())) { seenDirs.add(p.toLowerCase()); list.push(p); }
  sel.innerHTML = list.map(p => `<option ${p === cur ? 'selected' : ''}>${esc(p)}</option>`).join('');
  $('#newMode').value = composeMode;
  $('#newModel').value = 'default';
  fieldNote('#newNote', '', '#newPrompt'); fieldNote('#cwdNote', '');
  $('#newModal').classList.remove('hidden');
  $('#newPrompt').focus();
}
function startNew() {
  if (!$('#newPrompt').value.trim()) { fieldNote('#newNote', '첫 부탁을 적어 주세요', '#newPrompt'); $('#newPrompt').focus(); return; }
  gated(() => secretGate('#newSecretWarn', '#newPrompt', doStartNew));
}
async function doStartNew(prompt, secretOk) {
  const r = await api('/api/send', { cwd: $('#newCwd').value, prompt, mode: $('#newMode').value, model: $('#newModel').value, secretOk });
  if (r.status === 422) { fieldNote('#newNote', '비밀키나 개인정보처럼 보이는 게 있어요. 확인해 주세요', '#newPrompt'); return; }
  if (!r.ok) { fieldNote('#newNote', failText(r, '심지 못했어요'), '#newPrompt'); return; }
  $('#newModal').classList.add('hidden');
  $('#newPrompt').value = '';
  select(r.key);
}
$('#pickDir').addEventListener('click', async () => {
  const btn = $('#pickDir'), sel = $('#newCwd');
  btn.disabled = true; btn.textContent = '📂 고르는 중…';
  try {
    const j = await (await fetch('/api/pick-folder', { method: 'POST', body: JSON.stringify({ start: sel.value }) })).json();
    fieldNote('#cwdNote', '');
    if (j.busy) { /* 이미 열려 있으면 그냥 둔다 */ }
    else if (j.error) fieldNote('#cwdNote', j.error);
    else if (j.path) {
      const picked = [j.path, ...store.get('pickedCwds', []).filter(p => p.toLowerCase() !== j.path.toLowerCase())].slice(0, 10);
      store.set('pickedCwds', picked);
      let opt = [...sel.options].find(o => o.value.toLowerCase() === j.path.toLowerCase());
      if (!opt) { opt = new Option(j.path, j.path); sel.insertBefore(opt, sel.firstChild); }
      sel.value = opt.value;
    }
  } catch { fieldNote('#cwdNote', '폴더 선택 창을 띄우지 못했어요'); }
  finally { btn.disabled = false; btn.textContent = '📂 다른 폴더…'; $('#newPrompt').focus(); }
});

// ---------- 입력 연결 ----------
document.addEventListener('click', e => {
  const m = e.target.closest('.mode'); if (m) pickMode(m.dataset.mode);
  const pb = e.target.closest('[data-perm]'); if (pb) answerCard(pb.closest('.icard'), pb.dataset.perm);
  const opt = e.target.closest('.opt');
  if (opt) {
    const blk = opt.closest('.q-block');
    if (blk.dataset.multi !== '1') blk.querySelectorAll('.opt').forEach(o => o !== opt && o.classList.remove('on'));
    opt.classList.toggle('on');
  }
  const c = e.target.closest('[data-close]'); if (c) $('#' + c.dataset.close).classList.add('hidden');
  if (e.target.closest('[data-id]') && !e.target.closest('button.kind')) setTimeout(() => focusInboxFor(selectedId), 30);
  // 카드 머리말을 누르면 그 작물로 이동
  const ih = e.target.closest('.icard-head');
  if (ih) { const run = runs.get(ih.closest('.icard').dataset.run); if (run) select(run.sessionId || run.key); }
});
$('#sendBtn').addEventListener('click', sendPrompt);
$('#stopBtn').addEventListener('click', () => { const run = runOf(selectedId); if (run) api('/api/interrupt', { run: run.key }); });
$('#closeBtn').addEventListener('click', () => { const run = runOf(selectedId); if (run) api('/api/close', { run: run.key }); });
$('#prompt').addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendPrompt(); }
});
$('#newBtn').addEventListener('click', openNew);
$('#newGo').addEventListener('click', startNew);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#newModal').classList.contains('hidden')) $('#newModal').classList.add('hidden'); });
$('#inboxMine').checked = store.get('inboxMine', false);
$('#inboxMine').addEventListener('change', e => { store.set('inboxMine', e.target.checked); renderInbox(); });

// ---------- 작물별 모델 고르기 ----------
// 목록은 서버가 AI CLI에 물어본 것 (계정·플랜마다 다름). 가벼운 순: Haiku < Sonnet < Opus
var modelList = [];
var modelChoice = store.get('modelChoice', {}); // 세션 id -> 고른 값 (연결 전)
var MODEL_HINT = { haiku: '가장 가벼움 · 한도 적게 씀', sonnet: '가벼움 · 한도 아낌', opus: '기본 · 복잡한 일', fable: '가장 강력 · 한도 많이 씀' };
var familyOf = v => (String(v).match(/haiku|sonnet|opus|fable/i) || [''])[0].toLowerCase();
function modelLabel(m) {
  if (m.value === 'default') return `기본 (${prettyModel(m.resolved)})`;
  const hint = MODEL_HINT[familyOf(m.resolved)];
  return hint ? `${m.name} — ${hint}` : m.name;
}
function fillModelSelect(sel) {
  if (!modelList.length) return;
  const lastAlias = modelList.reduce((i, m, k) => (m.value.startsWith('claude-') ? i : k), 0);
  const main = modelList.slice(0, lastAlias + 1), older = modelList.slice(lastAlias + 1);
  const opt = m => `<option value="${esc(m.value)}" title="${esc(m.desc)}">${esc(modelLabel(m))}</option>`;
  sel.innerHTML = main.map(opt).join('') + (older.length ? `<optgroup label="이전 버전">${older.map(opt).join('')}</optgroup>` : '');
}
function valueForResolved(id) {
  if (!id) return 'default';
  if (modelList.find(m => m.value === 'default')?.resolved === id) return 'default';
  return (modelList.find(m => m.resolved === id && !m.value.startsWith('claude-')) || modelList.find(m => m.resolved === id))?.value || id;
}
function syncModelSel(s, run) {
  if (!modelList || !modelChoice) return;
  const sel = $('#modelSel');
  const id = run?.sessionId || s?.id;
  const want = run ? (run.model || 'default') : (id && modelChoice[id]) || valueForResolved(s?.model);
  if (![...sel.options].some(o => o.value === want)) { const o = document.createElement('option'); o.value = want; o.textContent = prettyModel(want); sel.appendChild(o); }
  if (document.activeElement !== sel) sel.value = want;
}
$('#modelSel').addEventListener('change', async e => {
  const value = e.target.value, run = runOf(selectedId);
  const name = modelLabel(modelList.find(m => m.value === value) || { value, resolved: value, name: prettyModel(value) }).split(' — ')[0];
  if (run && !run.busy) {
    const r = await api('/api/model', { run: run.key, model: value });
    if (!r.ok) { fieldNote('#composerNote', failText(r, '모델을 못 바꿨어요')); renderComposer(); return; }
  } else {
    const id = run?.sessionId || selectedId;
    if (id) { modelChoice[id] = value; store.set('modelChoice', modelChoice); }
  }
});
async function loadModels() {
  try { const j = await (await fetch('/api/models')).json(); modelList = j.models || []; } catch { return; }
  fillModelSelect($('#modelSel')); fillModelSelect($('#newModel'));
  renderComposer();
}

// ---------- 울타리 설정 ----------
const SEC_LABEL = { light: '🌱 간편', basic: '🌿 표준', tight: '🌳 엄격' };
let secInfo = null;
// 울타리 팻말 말풍선: 이 단계가 무엇을 검사하는지 (줄바꿈은 CSS pre-line으로 보임)
const SEC_TIP = {
  light: '🌱 간편 — 보내기 전에 비밀키(API 키·토큰·비밀번호)만 검사해요.\n걸려도 경고만 하고, 그대로 보낼 수 있어요.',
  basic: '🌿 표준 — 비밀키 + 개인정보(메일·전화·주민번호·카드·계좌)와 사람 이름을 검사해요.\n걸리면 [이름1] 같은 이름표로 바꿔 보내기를 권해요.',
  tight: '🌳 엄격 — 표준 검사에 외부 스캐너까지 더해요.\n개인정보가 있으면 그대로 못 보내고, 로그에 질문을 안 남겨요.',
};
for (const k in SEC_TIP) SEC_TIP[k] += '\n\n모든 작물에 똑같이 적용 · 검사는 이 PC 안에서만 · 누르면 단계 바꾸기';
const SEC_TIP_EN = {
  light: '🌱 Light — checks only secrets (API keys, tokens, passwords) before sending.\nWarns only; you can still send as is.',
  basic: '🌿 Basic — checks secrets + personal data (email, phone, ID, card, account) and names.\nSuggests sending with name tags like [Name1].',
  tight: '🌳 Tight — Basic checks plus an external scanner.\nBlocks sending personal data as is, and never logs questions.',
};
for (const k in SEC_TIP_EN) SEC_TIP_EN[k] += '\n\nApplies to all crops · checked only on this PC · click to change';
async function loadSecurity() {
  try { secInfo = await (await fetch('/api/security', { cache: 'no-store' })).json(); } catch { return; }
  // 울타리 배지 (입력창 오른쪽 · 새로 심기 창) — 모든 작물 공통 설정
  for (const b of document.querySelectorAll('.sec-badge')) { b.textContent = '울타리 · ' + SEC_LABEL[secInfo.level].split(' ')[1]; b.className = 'sec-badge ' + secInfo.level; }
  // 하늘 띠 울타리 그림 + 팻말
  const lv = secInfo.level, sign = $('#fenceSign');
  if (sign) {
    sign.textContent = '보안 · ' + SEC_LABEL[lv].split(' ')[1]; sign.className = 'fence-sign ' + lv;
    // 마우스를 올리면 이 단계가 무엇을 하는지 말풍선으로 (화면 글은 i18n이 바꾸지만 data-tip은 여기서 직접 고른다)
    const en = window.FarmLang?.lang === 'en';
    sign.dataset.tip = (en ? SEC_TIP_EN : SEC_TIP)[lv];
  }
  window.FarmSeason?.setFence(lv);
}
function syncSecForm() {
  const lv = document.querySelector('input[name="secLevel"]:checked')?.value;
  $('#scannerFld').classList.toggle('hidden', lv !== 'tight');
  $('#logPrompts').disabled = lv === 'tight';
  if (lv === 'tight') $('#logPrompts').checked = false;
}
document.addEventListener('click', e => {
  if (!e.target.closest('.sec-badge, #fenceSign') || !secInfo) return;
  document.querySelector(`input[name="secLevel"][value="${secInfo.level}"]`).checked = true;
  $('#logPrompts').checked = !!secInfo.logPrompts;
  $('#scannerPath').value = secInfo.scannerPath || '';
  syncSecForm();
  $('#secModal').classList.remove('hidden');
});
document.querySelectorAll('input[name="secLevel"]').forEach(r => r.addEventListener('change', syncSecForm));
$('#secSave').addEventListener('click', async () => {
  const level = document.querySelector('input[name="secLevel"]:checked')?.value;
  const r = await api('/api/security', { level, logPrompts: $('#logPrompts').checked, scannerPath: $('#scannerPath').value });
  if (!r.ok) { fieldNote('#secNote', r.error || '저장하지 못했어요'); return; }
  fieldNote('#secNote', '');
  $('#secModal').classList.add('hidden');
  await loadSecurity();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') $('#secModal').classList.add('hidden'); });

// ---------- 시작 ----------
poll().then(() => { if (location.hash.length > 1) select(location.hash.slice(1)); });
setInterval(() => poll().then(renderInbox), 3000);
renderInbox();
connectEvents();
loadConfig();
loadModels();
loadSecurity();
