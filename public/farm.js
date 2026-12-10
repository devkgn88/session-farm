// 🌾 텃밭 — 텃밭 칸 = 프로젝트 폴더, 작물 = 세션. 칸 2열, 한 칸 4그루 × 2줄, 넘치면 "+N그루 더 보기".
// © 2026 김가남 (Ganam Kim) · MIT License
const MAX_PER_BED = 8;
const BED_COLORS = ['#E2574C', '#4F86E0', '#4CAF50', '#E91E63', '#FF9800', '#8E6BD6', '#00A3A3', '#C9A227'];
let stateFilter = store.get('stateFilter', 'all');
const expandedBeds = new Set();

// 프로젝트(작업 폴더) 열쇠·이름
const bedKey = s => String(s.cwd || s.project || '?').toLowerCase();
const hashStr = t => { let h = 2166136261; for (const ch of t) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
// 칸마다 심을 작물: 직접 고른 게 있으면 그것, 없으면 폴더 이름으로 정해진 작물
function cropOf(s) {
  const k = bedKey(s), mine = store.get('cropOf', {});
  return CROPS[mine[k]] ? mine[k] : CROP_ORDER[hashStr(k) % CROP_ORDER.length];
}
function bedColor(key) { return BED_COLORS[hashStr(key + '#c') % BED_COLORS.length]; }

// 볼 일 있는 정도 (높을수록 위로): 물 주세요 > 방금 열림 > 벌레 > 자라는 중 > 수확 가능
const ATTN = { thirsty: 5, fresh: 4, bug: 3, grow: 2, done: 0 };

function renderLists() {
  $('#barnCount').textContent = data.sessions.filter(s => !planted.includes(s) && !isHarvested(s)).length;
  renderToggle();
  if (tab === 'barn') return renderBarn();
  renderFarm();
}

// ---------- 🧭 작업 모드: 작물 바 (고른 작물 ▾) ----------
const compactMQ = window.matchMedia('(max-width: 1100px)');
function renderToggle() {
  const s = data.sessions.find(x => x.id === selectedId), lbl = $('#cropToggle .ct-label');
  if (!lbl) return;
  if (!s) { lbl.textContent = tab === 'barn' ? '🧺 창고에서 고르기' : '🌱 작물 고르기'; return; }
  const st = cropState(s), n = numOf(s);
  lbl.innerHTML = `${CROPS[cropOf(s)].emoji} ${n ? `<span>${n}번</span> · ` : ''}<span class="ct-t">${esc(s.title)}</span> · <span>${STATE_LABEL[st]}</span>`;
}
function setListOpen(on) { $('#left').classList.toggle('list-open', on); $('#cropToggle').title = on ? '작물 목록 접기' : '작물 목록 펼치기'; }
compactMQ.addEventListener('change', () => setListOpen(false));

// ---------- 밭 ----------
// 텃밭 칸 벽돌 쌓기: 칸마다 실제 높이를 재서 4px 줄 몇 개를 차지할지 정한다 (두 줄짜리 옆 빈자리를 한 줄짜리들이 메움)
const BED_ROW = 4, BED_GAP = 10;
function packBeds() {
  for (const b of $('#beds').children) b.style.gridRowEnd = 'span ' + Math.ceil((b.offsetHeight + BED_GAP) / BED_ROW);
}
let bedsW = 0;
new ResizeObserver(es => { const w = es[0].contentRect.width; if (Math.abs(w - bedsW) > 0.5) { bedsW = w; packBeds(); } }).observe($('#beds'));
document.fonts?.ready.then(packBeds);
let farmSig = '';
function renderFarm() {
  // 필터 칩
  const counts = { grow: 0, thirsty: 0, fresh: 0, bug: 0, done: 0 };
  for (const s of planted) counts[cropState(s)]++;
  const chips = [['all', `전체 ${planted.length}`], ['thirsty', `💧 물 주세요 ${counts.thirsty}`], ['fresh', `✨ 방금 열림 ${counts.fresh}`], ['grow', `🌱 자라는 중 ${counts.grow}`], ['bug', `🐛 ${counts.bug}`], ['done', `🧺 수확 가능 ${counts.done}`]];
  if (stateFilter !== 'all' && !counts[stateFilter]) stateFilter = 'all';
  $('#filters').innerHTML = chips.map(([k, l]) => `<button data-filter="${k}" class="${stateFilter === k ? 'on' : ''}" ${k !== 'all' && !counts[k] ? 'disabled' : ''}>${l}</button>`).join('');

  // 텃밭 칸 만들기
  const groups = new Map();
  for (const s of planted) {
    if (stateFilter !== 'all' && cropState(s) !== stateFilter) continue;
    const k = bedKey(s);
    if (!groups.has(k)) groups.set(k, { key: k, name: s.project, list: [] });
    groups.get(k).list.push(s);
  }
  // 칸 순서: 고른 작물의 칸이 맨 앞(왼쪽 위), 나머지는 처음 심은 순서 그대로 (planted가 시작 순서라 Map에 들어간 순서 = 칸의 첫 작물 순서)
  const selBed = [...groups.values()].find(g => g.list.some(s => s.id === selectedId));
  const beds = selBed ? [selBed, ...[...groups.values()].filter(g => g !== selBed)] : [...groups.values()];
  $('#farmSum').textContent = `텃밭 ${new Set(planted.map(bedKey)).size}칸 · 작물 ${planted.length}그루 · 최근 ${RANGE_LABEL[rangeMin] || rangeMin + '분'}`;

  // 구조가 같으면 다시 만들지 않고 그림만 바꾼다 (깜빡임·클릭 씹힘 방지)
  const sig = beds.map(g => g.key + ':' + cropOf(g.list[0]) + ':' + (expandedBeds.has(g.key) ? 'x' : '') + ':' + g.list.map(s => s.id + cropState(s) + (s.id === selectedId ? '*' : '') + (s.openIn ? '@' : '')).join(',')).join('|');
  if (sig !== farmSig) {
    farmSig = sig;
    $('#beds').innerHTML = beds.length ? beds.map(g => {
      const kind = cropOf(g.list[0]);
      let shown = g.list;
      if (g.list.length > MAX_PER_BED && !expandedBeds.has(g.key)) {
        // 넘치면 볼 일 있는 작물(고른 것·물 주세요·방금 열림·벌레·자라는 중)을 남기고 오래된 수확 작물부터 접는다
        const pri = s => (s.id === selectedId ? 9 : ATTN[cropState(s)]) * 1000 + numOf(s);
        shown = [...g.list].sort((a, b) => pri(b) - pri(a)).slice(0, MAX_PER_BED - 1).sort((a, b) => numOf(a) - numOf(b));
      }
      const hidden = g.list.length - shown.length;
      return `<div class="bed">
        <div class="sign" style="border-left-color:${bedColor(g.key)}" title="${esc(g.list[0].cwd || g.name)}">
          <button class="kind" data-bed="${esc(g.key)}" title="이 텃밭에 심을 작물 바꾸기">${CROPS[kind].emoji}</button>
          <span class="name">${esc(g.name)}</span><small>${g.list.length}그루</small></div>
        <div class="soil">${shown.map(s => {
          const st = cropState(s);
          return `<div class="crop ${st === 'fresh' ? 'fresh' : st === 'grow' ? 'growing' : ''} ${s.id === selectedId ? 'sel' : ''}" data-id="${s.id}" title="${numOf(s)}. ${esc(s.title)} — ${STATE_LABEL[st]}">
            <canvas width="20" height="24" data-state="${st}" data-kind="${kind}"></canvas>
            <span class="tag">${numOf(s)}</span>${st === 'thirsty' ? '<span class="bubble-w">💧</span>' : ''}${s.openIn ? '<span class="away" title="터미널 등에서 열려 있어요">💻</span>' : ''}</div>`;
        }).join('')}
        ${hidden > 0 ? `<button class="more" data-more="${esc(g.key)}">+${hidden}그루 더 보기 ▾</button>` : g.list.length > MAX_PER_BED ? `<button class="more" data-more="${esc(g.key)}">접기 ▴</button>` : ''}</div>
      </div>`;
    }).join('') : `<div class="farm-empty farm-empty-plant" style="grid-column:1/-1">🌱 아직 밭이 비었어요.<br>위쪽 <b>밭 범위</b>를 늘리거나, <b>🌱 새로 심기</b>로 새 세션을 시작해 보세요.</div>`;
  }
  paintCrops();
  packBeds();

  // 아래 목록: 볼 일 있는 순서
  const order = s => -(ATTN[cropState(s)] * 1e13) - (s.mtimeMs || 0);
  $('#list').innerHTML = [...planted].sort((a, b) => order(a) - order(b)).map(s => {
    const st = cropState(s);
    return `<div class="row ${s.id === selectedId ? 'sel' : ''} ${st === 'thirsty' ? 'attn' : ''} ${st === 'fresh' ? 'fresh-done' : ''}" data-id="${s.id}">
      <span class="num">${numOf(s)}</span><span>${CROPS[cropOf(s)].emoji}</span><span>${STATE_ICON[st]}</span>
      <span class="t">${s.openIn ? '💻 ' : ''}${esc(s.title)}</span><span class="p">${esc(s.project)} · ${fmtAgo(s.mtimeMs)}</span></div>`;
  }).join('');
}

// 작물 그림만 다시 그리기 (자라는 중 흔들림·방금 열림 반짝임·벌레 꿈틀)
function paintCrops() {
  const t = performance.now();
  for (const c of document.querySelectorAll('#beds canvas')) drawCrop(c, c.dataset.state, c.dataset.kind, t);
}
setInterval(() => { if (tab === 'farm' && !document.hidden) paintCrops(); }, 300);

// ---------- 창고 ----------
function renderBarn() {
  $('#retention').textContent = data.retentionDays;
  const list = barnList();
  $('#barnList').innerHTML = list.length ? list.map(s => `
    <div class="row ${s.id === selectedId ? 'sel' : ''} ${isHarvested(s) ? 'harvested' : ''}" data-id="${s.id}">
      <span class="d ${s.daysLeft <= 3 ? 'hot' : ''}">${isHarvested(s) ? '🧺' : 'D-' + s.daysLeft}</span><span>${CROPS[cropOf(s)].emoji}</span>
      <span class="t">${s.openIn ? '💻 ' : ''}${esc(s.title)}</span><span class="p">${esc(s.project)} · ${fmtDate(s.mtimeMs)}</span></div>`).join('')
    : `<div class="farm-empty">🎉 창고가 비었어요. 다 정리했어요!</div>`;
}

// ---------- 누르기 ----------
document.addEventListener('click', e => {
  if (e.target.closest('#cropToggle')) return setListOpen(!$('#left').classList.contains('list-open'));
  // 펼친 목록 바깥을 누르면 접기, 작물을 고르면 접기
  if (compactMQ.matches && $('#left').classList.contains('list-open') && ((!e.target.closest('#left') && !e.target.closest('.tab')) || (e.target.closest('[data-id]') && !e.target.closest('button.kind, [data-act]')))) setTimeout(() => setListOpen(false), 0);
  const f = e.target.closest('[data-filter]');
  if (f) { stateFilter = f.dataset.filter; store.set('stateFilter', stateFilter); renderFarm(); }
  const m = e.target.closest('[data-more]');
  if (m) { const k = m.dataset.more; expandedBeds.has(k) ? expandedBeds.delete(k) : expandedBeds.add(k); renderFarm(); }
  const kb = e.target.closest('button.kind');
  if (kb) {
    // 작물 바꾸기: 누를 때마다 다음 작물로
    const k = kb.dataset.bed, mine = store.get('cropOf', {});
    const s = planted.find(x => bedKey(x) === k);
    const cur = s ? cropOf(s) : CROP_ORDER[0];
    mine[k] = CROP_ORDER[(CROP_ORDER.indexOf(cur) + 1) % CROP_ORDER.length];
    store.set('cropOf', mine);
    farmSig = ''; renderFarm(); detailSig = ''; renderDetail();
  }
});
