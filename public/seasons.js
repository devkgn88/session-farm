// ☀️ 날씨·시간대·계절·기념일 — 밭 위 하늘 띠, 밭 위로 날리는 꽃잎·낙엽·눈, 헤더 날짜 칠판.
// 미리 보기: 주소 끝에 ?now=2026-12-24T21:00 처럼 붙이면 그 시각으로 보인다.
// © 2026 김가남 (Ganam Kim) · MIT License
(function () {
  const q = new URLSearchParams(location.search).get('now');
  const fake = q ? Date.parse(q) : NaN;
  const offset = isNaN(fake) ? 0 : fake - Date.now();
  const now = () => new Date(Date.now() + offset);

  // ---------- 시간대 · 계절 ----------
  function period(d = now()) {
    const h = d.getHours() + d.getMinutes() / 60;
    if (h < 5) return 'dawn';
    if (h < 9) return 'morning';
    if (h < 11.5) return 'day';
    if (h < 13.5) return 'lunch';
    if (h < 17) return 'day';
    if (h < 20) return 'evening';
    return 'night';
  }
  const season = (d = now()) => { const m = d.getMonth() + 1; return m >= 3 && m <= 5 ? 'spring' : m <= 8 && m >= 6 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter'; };
  const SKY = { dawn: 'night', morning: 'morning', day: 'day', lunch: 'day', evening: 'evening', night: 'night' };
  const PERIOD_LABEL = { dawn: '🌌 새벽', morning: '🌅 아침', day: '🌤 낮', lunch: '🍱 점심', evening: '🌇 저녁', night: '🌙 밤' };
  const SEASON_LABEL = { spring: '🌸 봄', summer: '🌻 여름', autumn: '🍂 가을', winter: '⛄ 겨울' };
  const PERIOD_LINES = {
    dawn: ['새벽 농사시네요… 🌙 무리하지 마세요', '닭도 아직 자요 🐔💤'],
    morning: ['좋은 아침이에요! ☀️ 밭에 이슬이 맺혔어요', '오늘도 쑥쑥 키워 봐요 🌱'],
    day: ['햇볕 좋다~ 작물들이 신났어요 🌤', '물 줄 작물 없나 둘러보는 중이에요 👀'],
    lunch: ['점심시간이에요! 새참 드세요 🍱', '밥은 드시고 하세요~ 🍚'],
    evening: ['노을 예쁘다… 오늘도 수고 많으셨어요 🌇', '해 지기 전에 수확할 거 있나요? 🧺'],
    night: ['야근이세요? ☕ 무리하지 마세요', '밤이 깊었어요… 내일 키워도 괜찮아요 🌙'],
  };

  // ---------- 기념일 (겹치면 위에서부터 하나만) ----------
  const HOLIDAYS = {
    xmas:      { name: '크리스마스', emoji: '🎄', lines: ['메리 크리스마스! 🎄', '산타도 텃밭 하나 갖고 싶대요 🎅', '눈 덮인 밭도 예쁘죠? ❄️'] },
    newyear:   { name: '새해', emoji: '🎆', lines: ['새해 복 많이 받으세요! 🎍', '올해도 풍년 들게 해 봐요 🌾', '해피 뉴 이어! 🎆'] },
    halloween: { name: '할로윈', emoji: '🎃', lines: ['해피 할로윈! 🎃', '오늘은 호박이 주인공이에요 🎃'] },
    valentine: { name: '발렌타인데이', emoji: '💝', lines: ['해피 발렌타인데이! 💝', '오늘은 딸기가 제철이에요 🍓❤️'] },
    whiteday:  { name: '화이트데이', emoji: '🍭', lines: ['해피 화이트데이! 🍭', '사탕 하나 드릴까요? 🍬'] },
    aprilfool: { name: '만우절', emoji: '🤪', lines: ['오늘부터 텃밭 말고 양식장 합니다… 농담이에요 🤪', '농부 그만둡니다! …는 거짓말 🤪'] },
    friday:    { name: '불금', emoji: '🔥', lines: ['불금이에요! 🔥 오늘은 일찍 퇴근해요', '금요일 오후엔 밭일도 쉬엄쉬엄 🍺'] },
    monday:    { name: '월요일', emoji: '☕', lines: ['월요일이네요… 커피부터 한잔 ☕', '월요병엔 새싹 구경이 약이에요 🌱'] },
  };
  function holidayKey(d = now()) {
    const m = d.getMonth() + 1, day = d.getDate(), wd = d.getDay(), h = d.getHours();
    if (m === 12 && day >= 20 && day <= 25) return 'xmas';
    if ((m === 12 && day === 31) || (m === 1 && day <= 3)) return 'newyear';
    if (m === 10 && day >= 25) return 'halloween';
    if (m === 4 && day === 1) return 'aprilfool';
    if (m === 2 && day === 14) return 'valentine';
    if (m === 3 && day === 14) return 'whiteday';
    if (wd === 5 && h >= 15) return 'friday';
    if (wd === 1 && h < 12) return 'monday';
    return null;
  }
  const holiday = () => { const k = holidayKey(); return k ? { key: k, ...HOLIDAYS[k] } : null; };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const greeting = () => { const h = holiday(); return h ? pick(h.lines) : pick(PERIOD_LINES[period()]); };
  const chatter = () => { const h = holiday(); return [...(h ? h.lines : []), ...PERIOD_LINES[period()]]; };

  // ---------- 헤더 날짜 칠판 ----------
  const HOLIDAY_DAY = { valentine: [2, 14], whiteday: [3, 14], xmas: [12, 25], newyear: [1, 1], halloween: [10, 31], aprilfool: [4, 1] };
  const dayStart = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  function upcoming(d = now()) {
    const today = dayStart(d);
    return Object.entries(HOLIDAY_DAY).map(([key, [m, day]]) => {
      let t = new Date(d.getFullYear(), m - 1, day);
      if (t < today) t = new Date(d.getFullYear() + 1, m - 1, day);
      return { key, ...HOLIDAYS[key], date: t, dday: Math.round((t - today) / 86400000) };
    }).sort((a, b) => a.dday - b.dday);
  }
  function boardText(d = now()) {
    const parts = [`${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]})`, PERIOD_LABEL[period(d)]];
    const h = holiday(), next = upcoming(d)[0];
    if (h && HOLIDAY_DAY[h.key]) {
      const u = upcoming(d).find(x => x.key === h.key);
      parts.push(u && u.dday === 0 ? `${h.emoji} 오늘은 ${h.name}!` : u && u.dday > 0 && u.dday < 10 ? `${h.emoji} ${h.name} D-${u.dday}` : `${h.emoji} ${h.name}`);
    } else if (h) parts.push(`${h.emoji} ${h.name}`);
    else if (next && next.dday <= 45) parts.push(`${next.emoji} ${next.name} D-${next.dday}`);
    return parts.join(' · ');
  }
  function renderBoard() {
    const b = document.getElementById('todayBoard');
    if (!b) return;
    b.textContent = boardText();
    b.title = `${SEASON_LABEL[season()]}\n다가오는 날\n` + upcoming().map(u => `${u.emoji} ${u.name} ${u.date.getMonth() + 1}/${u.date.getDate()} · ${u.dday === 0 ? '오늘!' : 'D-' + u.dday}`).join('\n');
  }

  // ---------- 하늘 띠 (밭 위) · 날리는 것들 (밭 위로) ----------
  const SCALE = 3;
  const SKYC = { morning: [[255, 214, 170], [200, 230, 250]], day: [[150, 205, 245], [215, 240, 255]], evening: [[250, 150, 90], [150, 110, 170]], night: [[16, 24, 56], [40, 50, 100]] };
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const seeded = (i, k) => { let h = (i * 374761393 + k * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  let tick = 0;

  function canvasFit(c) {
    const r = c.getBoundingClientRect();
    const w = Math.max(10, Math.ceil(r.width / SCALE)), h = Math.max(10, Math.ceil(r.height / SCALE));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    return [w, h];
  }
  function drawSky() {
    const c = document.getElementById('skyCanvas');
    if (!c || !c.offsetParent) return;
    const [W, H] = canvasFit(c), g = c.getContext('2d');
    const img = g.createImageData(W, H);
    const px = (x, y, col) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255; };
    const rect = (x0, y0, x1, y1, col) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) px(x, y, col); };
    const disc = (cx, cy, r, col) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r) px(cx + x, cy + y, col); };
    const kind = SKY[period()], [top, bot] = SKYC[kind], ground = H - 4, h = holiday(), se = season();
    for (let y = 0; y < ground; y++) rect(0, y, W - 1, y, mix(top, bot, y / ground));
    // 해·달 (오른쪽 위 — 왼쪽엔 농부가 선다)
    const sx = Math.round(W * 0.86), sy = kind === 'evening' ? ground - 2 : 5;
    if (kind === 'night') {
      disc(sx, sy, 3, [250, 240, 190]); disc(sx + 2, sy - 1, 2, mix(top, bot, sy / ground));
      for (let i = 0; i < Math.round(W * ground / 70); i++) { const x = Math.round(seeded(i, 7) * W), y = Math.round(seeded(i, 8) * ground * .9), p = Math.round(seeded(i, 9) * 12); if ((tick + p) % 12 < 9) px(x, y, (tick + p) % 12 < 3 ? [255, 255, 255] : [170, 180, 225]); }
    } else disc(sx, sy, kind === 'evening' ? 4 : 3, kind === 'evening' ? [255, 190, 90] : [255, 230, 110]);
    // 구름 (낮·아침)
    if (kind === 'day' || kind === 'morning') for (let i = 0; i < 3; i++) {
      const w = 6 + Math.round(seeded(i, 1) * 5), y = 2 + Math.round(seeded(i, 2) * 6);
      const x = Math.round((seeded(i, 3) * (W + 20) + tick * (0.25 + i * 0.1)) % (W + 20)) - 10;
      rect(x, y, x + w, y + 1, [255, 255, 255]); rect(x + 2, y - 1, x + w - 2, y - 1, [255, 255, 255]);
    }
    // 기념일 하늘
    if (h?.key === 'newyear') for (let k = 0; k < 3; k++) {
      const ph = (tick + k * 6) % 18, cx = Math.round(W * [0.35, 0.55, 0.72][k]), cy = 6 + k * 2, r = Math.min(ph, 5);
      const col = [[255, 120, 140], [255, 220, 90], [140, 220, 255]][k];
      if (ph < 10) for (let a = 0; a < 10; a++) px(cx + Math.round(Math.cos(a * Math.PI / 5) * r), cy + Math.round(Math.sin(a * Math.PI / 5) * r), col);
    }
    if (h?.key === 'halloween') for (let i = 0; i < 3; i++) { const x = ((tick + i * 23) % (W + 10)) - 5, y = 4 + i * 4 + ((tick + i) % 4 < 2 ? 0 : 1), up = (tick + i * 2) % 4 < 2; px(x, y, [90, 60, 120]); px(x - 1, y + (up ? -1 : 1), [90, 60, 120]); px(x + 1, y + (up ? -1 : 1), [90, 60, 120]); }
    // 땅 + 울타리 (보안 단계에 따라 모양이 다름 — 모든 작물에 똑같이 적용)
    rect(0, ground, W - 1, H - 1, [140, 190, 80]);
    if (fenceLevel === 'light') for (let x = 2; x < W; x += 11) { rect(x, ground - 2, x, ground, FW.post); px(x, ground - 2, FW.tip); }
    else if (fenceLevel === 'tight') {
      for (let x = 0; x < W; x++) { const top = ground - (x % 2 ? 6 : 7); rect(x, top, x, ground, x % 2 ? FW.dark : FW.mid); px(x, top, FW.tip); }
      rect(0, ground - 2, W - 1, ground - 2, FW.rail); rect(0, ground - 5, W - 1, ground - 5, FW.rail);
      // 문 + 자물쇠 (농부 오른쪽)
      const gx = Math.round(W * 0.3);
      for (let x = gx - 4; x <= gx + 4; x++) for (let y = ground - 7; y <= ground; y++) px(x, y, x === gx - 4 || x === gx + 4 ? FW.postDk : y === ground - 7 || y === ground || x === gx ? FW.dark : FW.rail);
      rect(gx - 1, ground - 4, gx + 1, ground - 2, FW.gold); px(gx, ground - 3, [120, 80, 20]);
      px(gx - 1, ground - 5, FW.steel); px(gx + 1, ground - 5, FW.steel); px(gx, ground - 6, FW.steel);
    } else {
      for (let x = 1; x < W; x += 6) { rect(x, ground - 4, x, ground, FW.post); px(x, ground - 4, FW.tip); }
      rect(0, ground - 1, W - 1, ground - 1, FW.rail); rect(0, ground - 3, W - 1, ground - 3, FW.rail);
    }
    // 기념일 소품 (울타리 오른쪽 구석)
    const cx0 = Math.round(W * 0.66);
    if (h?.key === 'xmas') for (let j = 0; j < 7; j++) rect(cx0 - Math.floor(j / 2), ground - 8 + j, cx0 + Math.floor(j / 2), ground - 8 + j, [40, 130, 60]);
    if (h?.key === 'xmas') px(cx0, ground - 9, [255, 220, 90]);
    if (h?.key === 'halloween') { rect(cx0, ground - 4, cx0 + 5, ground - 1, [240, 130, 30]); px(cx0 + 2, ground - 5, [60, 120, 40]); }
    if (h?.key === 'valentine') { const hx = cx0, hy = ground - 6; // 하트 초콜릿 상자
      for (const [dx, dy] of [[1, 0], [2, 0], [4, 0], [5, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [2, 3], [3, 3], [4, 3], [3, 4]]) px(hx + dx, hy + dy, [200, 30, 60]);
      px(hx + 2, hy + 1, [255, 150, 170]); rect(hx - 1, ground - 1, hx + 7, ground - 1, [120, 40, 30]); }
    if (h?.key === 'valentine' || h?.key === 'whiteday') for (let i = 0; i < 5; i++) { const x = Math.round(W * (0.3 + 0.12 * i)), y = ground - 4 - ((tick + i * 7) % ground), c = h.key === 'valentine' ? (i % 2 ? [255, 140, 180] : [230, 50, 80]) : [[255, 170, 200], [150, 210, 255], [255, 230, 120]][i % 3]; for (const [dx, dy] of [[0, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [2, 1], [3, 1], [0, 2], [1, 2], [2, 2], [1, 3]]) px(x + dx, y + dy, c); }
    g.putImageData(img, 0, 0);
    c.title = h ? `${h.emoji} 오늘은 ${h.name}!` : `${SEASON_LABEL[se]} · ${PERIOD_LABEL[period()]}`;
  }
  // ---------- 울타리 (보안 단계가 하늘 띠 울타리 모양으로) ----------
  // 간편 = 낮고 듬성듬성한 말뚝 · 표준 = 가로대 두 줄 나무 울타리 · 엄격 = 높고 촘촘한 판자 + 문에 자물쇠
  let fenceLevel = 'basic';
  const FW = { post: [176, 132, 84], postDk: [128, 90, 54], rail: [206, 164, 110], mid: [160, 112, 66], dark: [120, 82, 48], tip: [196, 150, 98], gold: [235, 190, 60], steel: [190, 195, 205] };
  function setFence(level) {
    if (!['light', 'basic', 'tight'].includes(level)) return;
    fenceLevel = level;
    drawSky();
  }

  // 밭 위로 날리는 것들: 봄 꽃잎 · 가을 낙엽 · 겨울 눈 (여름은 가끔 반딧불이, 밤에만)
  function drawWeather() {
    const c = document.getElementById('weatherCanvas');
    if (!c || !c.offsetParent) return;
    const [W, H] = canvasFit(c), g = c.getContext('2d');
    g.clearRect(0, 0, W, H);
    const se = season(), night = SKY[period()] === 'night';
    const kinds = { spring: [[255, 190, 210], [255, 220, 230]], autumn: [[230, 130, 40], [200, 80, 40], [240, 180, 60]], winter: [[255, 255, 255], [225, 235, 255]], summer: [[255, 250, 140]] };
    if (se === 'summer' && !night) return;
    const n = se === 'winter' ? 26 : se === 'summer' ? 8 : 12;
    for (let i = 0; i < n; i++) {
      const speed = se === 'winter' ? 1 : 0.6;
      const y = (Math.round(seeded(i, 21) * H) + tick * speed) % H;
      const x = (Math.round(seeded(i, 22) * W) + Math.round(Math.sin((tick + i * 7) / 6) * 2) + Math.round(tick * (se === 'autumn' ? 0.4 : 0.15))) % W;
      const col = kinds[se][i % kinds[se].length];
      if (se === 'summer' && (tick + i) % 6 > 3) continue; // 반딧불이 깜빡
      g.fillStyle = `rgba(${col.join(',')},${se === 'winter' ? 0.9 : 0.85})`;
      g.fillRect(x, y, se === 'autumn' ? 2 : 1, 1);
    }
  }
  setInterval(() => { tick++; if (!document.hidden) { drawSky(); drawWeather(); } }, 220);
  window.addEventListener('resize', () => { drawSky(); drawWeather(); });

  renderBoard();
  setInterval(renderBoard, 60 * 1000);
  window.FarmSeason = { now, period, season, holiday, greeting, chatter, boardText, upcoming, setFence };
})();
