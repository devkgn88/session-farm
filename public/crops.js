// 🍅 픽셀 작물 — 20×24 도트, 5종 × 상태 5가지. © 2026 김가남 (Ganam Kim) · MIT License
// state: grow(자라는 중) · thirsty(물 주세요) · fresh(방금 열림) · done(수확 가능) · bug(벌레)
// 작물마다 새싹(자라는 중) 모양부터 다르다. 물 주세요 = 새싹이 축 처지고 땅이 갈라짐.
const CROPS = {
  tomato:     { emoji: '🍅', name: '토마토' },
  carrot:     { emoji: '🥕', name: '당근' },
  corn:       { emoji: '🌽', name: '옥수수' },
  strawberry: { emoji: '🍓', name: '딸기' },
  eggplant:   { emoji: '🍆', name: '가지' },
};
const CROP_ORDER = Object.keys(CROPS);

const CROP_COL = {
  S: '#4E8F2A', G: '#6FBF3B', D: '#3F8A1F', L: '#9BE05A',                    // 줄기 · 잎 · 진한 잎 · 새잎
  R: '#E53935', r: '#FF8A80', d: '#B71C1C',                                   // 빨강 (토마토·딸기)
  O: '#FF8A3D', o: '#D9661C', h: '#FFB27A',                                   // 당근
  Y: '#FFD54F', y: '#FFF1A8', u: '#E0A82E', k: '#F4C542', T: '#D4B06A',       // 옥수수 알 · 수염
  P: '#7B4BB8', p: '#4E2A84', l: '#B89BE6',                                   // 가지
  w: '#FFF59D',                                                               // 딸기 씨
};

// ---------- 그리기 도구 (20×22 칸에 그린 뒤 캔버스로) ----------
function cropBuf() {
  const b = new Array(20 * 22).fill(null);
  const set = (x, y, c) => { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < 20 && y < 22) b[y * 20 + x] = CROP_COL[c] || c; };
  const rect = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y + j, c); };
  const line = (x0, y0, x1, y1, c) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1; for (let i = 0; i <= n; i++) set(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), c); };
  const leaf = (x, y, w, h, c = 'G', dk = 'D') => { rect(x + 1, y, w - 2, 1, c); rect(x, y + 1, w, h - 2, c); rect(x + 1, y + h - 1, w - 2, 1, dk); };
  // 동그란 열매 5×5 (밝은 점 + 오른쪽 아래 그늘)
  const round5 = (x, y, c, hi, sh) => { rect(x + 1, y, 3, 1, c); rect(x, y + 1, 5, 3, c); rect(x + 1, y + 4, 3, 1, c); set(x + 1, y + 1, hi); set(x + 4, y + 2, sh); set(x + 4, y + 3, sh); set(x + 3, y + 4, sh); };
  // 깃털 잎: 줄기 선 + 양옆 잔잎 + 끝 새잎
  const frond = (x0, y0, x1, y1) => { line(x0, y0, x1, y1, 'S'); const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let i = 2; i < n; i += 2) { const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n); set(x - 1, y, 'G'); set(x + 1, y, 'G'); } set(x1, y1, 'L'); set(x1 - 1, y1, 'G'); set(x1 + 1, y1, 'G'); set(x1, y1 - 1, 'L'); };
  return { b, set, rect, line, leaf, round5, frond };
}

// ---------- 새싹 (자라는 중 · 물 주세요) ----------
const SPROUT = {
  tomato({ rect, set, leaf }) {        // 곧은 줄기 + 톱니 잎 두 장 + 꼭대기 새잎
    rect(9, 12, 2, 10, 'S');
    leaf(4, 13, 5, 3); set(5, 13, 'D'); leaf(11, 10, 5, 3); set(14, 10, 'D');
    rect(9, 10, 2, 2, 'L'); set(8, 11, 'L'); set(11, 9, 'L');
  },
  carrot({ frond }) {                  // 가는 깃털 잎 네 갈래가 부채처럼 (가운데 우뚝 솟은 줄기 없음)
    frond(9, 21, 4, 14); frond(9, 21, 7, 11); frond(10, 21, 12, 11); frond(10, 21, 15, 14);
  },
  corn({ line, rect, set }) {          // 풀잎처럼 길게 휘는 잎 두 장
    rect(9, 18, 2, 4, 'S');
    line(9, 18, 5, 12, 'G'); line(8, 19, 4, 13, 'D'); line(5, 12, 3, 11, 'L');
    line(10, 18, 14, 10, 'G'); line(11, 19, 15, 11, 'D'); line(14, 10, 16, 9, 'L');
    set(9, 16, 'L'); set(10, 17, 'L');
  },
  strawberry({ line, leaf, rect }) {   // 땅에 낮게 퍼진 세 잎
    rect(9, 20, 2, 2, 'S');
    line(9, 20, 5, 17, 'S'); line(10, 20, 14, 17, 'S'); line(9, 20, 9, 16, 'S');
    leaf(2, 15, 4, 3); leaf(14, 15, 4, 3); leaf(7, 13, 5, 3, 'L', 'G');
  },
  eggplant({ rect, set, leaf }) {      // 보랏빛 줄기 + 넓고 둥근 잎 두 장
    rect(9, 13, 2, 9, 'S'); set(9, 16, 'p'); set(10, 19, 'p');
    leaf(3, 10, 6, 4); rect(4, 10, 3, 1, 'L'); leaf(11, 9, 6, 4); rect(12, 9, 3, 1, 'L');
  },
};

// ---------- 다 자란 모습 (방금 열림 · 수확 가능 · 벌레) ----------
const RIPE = {
  tomato({ rect, set, leaf, round5 }) {
    rect(9, 4, 2, 18, 'S'); rect(7, 11, 2, 1, 'S'); rect(11, 6, 1, 1, 'S');
    leaf(2, 4, 6, 4); leaf(11, 9, 6, 4); leaf(13, 15, 5, 3); leaf(2, 16, 5, 3);
    for (const [x, y] of [[2, 9], [12, 3], [8, 14]]) {
      round5(x, y, 'R', 'r', 'd');
      set(x + 2, y - 1, 'S'); set(x + 1, y, 'D'); set(x + 2, y, 'G'); set(x + 3, y, 'D'); // 별 모양 꼭지
    }
  },
  carrot({ rect, set, frond }) {
    // 짧고 풍성한 잎 (머리카락처럼 길지 않게)
    frond(9, 15, 5, 10); frond(9, 15, 7, 8); frond(10, 15, 12, 8); frond(10, 15, 14, 10); frond(9, 15, 4, 13); frond(10, 15, 15, 13);
    rect(8, 15, 4, 1, 'D');                                        // 잎이 나오는 머리
    rect(7, 16, 6, 3, 'O'); rect(8, 19, 4, 3, 'O');                // 흙 위로 올라온 당근 어깨
    rect(8, 16, 1, 4, 'h'); rect(12, 16, 1, 3, 'o'); rect(11, 19, 1, 3, 'o'); rect(9, 18, 2, 1, 'o');
  },
  corn({ rect, set, line }) {
    rect(9, 3, 2, 19, 'S');
    for (const [x, y] of [[9, 0], [8, 1], [10, 1], [7, 2], [11, 2], [9, 1]]) set(x, y, 'T');   // 수술
    line(9, 13, 3, 9, 'G'); line(3, 9, 1, 11, 'G'); line(9, 14, 4, 10, 'D');                    // 길게 휘는 잎
    line(10, 17, 16, 14, 'G'); line(16, 14, 18, 16, 'G'); line(10, 18, 16, 15, 'D');
    line(9, 7, 5, 4, 'G');
    // 원통형 옥수수: 왼쪽 밝게 → 오른쪽 어둡게, 알갱이 무늬
    rect(12, 4, 3, 1, 'Y'); rect(11, 5, 5, 8, 'Y'); rect(12, 13, 3, 1, 'Y');
    rect(11, 5, 1, 8, 'y'); rect(15, 5, 1, 8, 'u'); set(12, 4, 'y'); set(14, 4, 'u');
    for (let y = 5; y < 13; y++) for (let x = 12; x < 15; x++) if ((x + y) % 2) set(x, y, 'k');
    set(13, 3, 'T'); set(12, 2, 'T'); set(14, 2, 'T');                                          // 수염
    rect(11, 11, 1, 4, 'G'); rect(15, 11, 1, 4, 'D'); rect(11, 13, 5, 2, 'G'); set(13, 14, 'D'); // 감싸는 껍질
    set(10, 9, 'G'); set(10, 10, 'G'); set(16, 10, 'D'); set(16, 11, 'D'); rect(10, 14, 1, 1, 'S');
  },
  strawberry({ rect, set, line, leaf }) {
    // 땅에 낮게 깔린 포기: 가운데 세 잎 묶음 + 양옆 땅 위에 놓인 딸기 (나무처럼 높이 달리지 않게)
    rect(9, 19, 2, 3, 'S');
    line(9, 19, 6, 14, 'S'); line(10, 19, 13, 14, 'S'); line(9, 19, 9, 13, 'S');
    leaf(4, 12, 4, 3); leaf(7, 10, 5, 3, 'L', 'G'); leaf(12, 12, 4, 3);              // 세 잎 묶음
    leaf(5, 16, 4, 3); leaf(11, 16, 4, 3);                                          // 아래쪽 잎
    line(8, 19, 5, 16, 'S'); line(11, 19, 14, 16, 'S');                             // 딸기로 내려가는 줄기
    for (const [x, y] of [[1, 14], [13, 14]]) {                                     // 위가 넓은 딸기 + 씨
      set(x + 1, y, 'D'); set(x + 2, y, 'G'); set(x + 3, y, 'G'); set(x + 4, y, 'D');
      rect(x, y + 1, 6, 3, 'R'); rect(x + 1, y + 4, 4, 1, 'R'); rect(x + 2, y + 5, 2, 1, 'R');
      set(x + 1, y + 1, 'r'); set(x + 5, y + 3, 'd'); set(x + 4, y + 4, 'd');
      for (const [a, c] of [[1, 2], [4, 2], [3, 4]]) set(x + a, y + c, 'w');
    }
  },
  eggplant({ rect, set, line, leaf }) {
    rect(9, 5, 2, 17, 'S'); set(9, 9, 'p'); set(10, 14, 'p');
    leaf(2, 4, 7, 5); rect(3, 4, 3, 1, 'L'); leaf(11, 2, 7, 5); rect(12, 2, 3, 1, 'L'); leaf(2, 10, 5, 3);
    // 큰 가지 (오른쪽): 4칸 굵기로 길쭉하게, 아래로 갈수록 살짝 휨
    set(13, 8, 'S'); rect(12, 9, 3, 1, 'D');
    set(11, 10, 'G'); rect(12, 10, 3, 1, 'D'); set(15, 10, 'G');
    rect(12, 11, 3, 1, 'P'); rect(12, 12, 4, 5, 'P'); rect(13, 17, 4, 3, 'P'); rect(14, 20, 2, 1, 'P');
    rect(13, 12, 1, 4, 'l'); rect(15, 12, 1, 5, 'p'); rect(16, 17, 1, 3, 'p'); set(15, 20, 'p');
    // 작은 가지 (왼쪽)
    line(9, 12, 7, 13, 'S'); rect(5, 13, 3, 1, 'D');
    rect(5, 14, 3, 4, 'P'); rect(4, 18, 3, 2, 'P'); set(5, 20, 'P');
    rect(6, 15, 1, 2, 'l'); rect(7, 14, 1, 4, 'p'); set(6, 19, 'p');
  },
};

// 물 주세요: 잎이 바깥쪽으로 갈수록 축 처지고 누렇게
const DRY = { '#4E8F2A': '#8A9A50', '#6FBF3B': '#B5B56A', '#3F8A1F': '#8E8A48', '#9BE05A': '#CFCB86', '#4E2A84': '#6E5A7A' };
function droop(b) {
  const out = new Array(b.length).fill(null);
  for (let y = 0; y < 22; y++) for (let x = 0; x < 20; x++) {
    const c = b[y * 20 + x]; if (!c) continue;
    const ny = Math.min(21, y + 1 + (y < 20 ? Math.round(Math.abs(x - 9.5) / 2.5) : 0));
    out[ny * 20 + x] = DRY[c] || c;
  }
  return out;
}

function drawCrop(c, state, kind, t) {
  const g = c.getContext('2d');
  g.clearRect(0, 0, 20, 24);
  if (!SPROUT[kind]) kind = 'tomato';
  const tool = cropBuf();
  const ripe = state === 'done' || state === 'fresh' || state === 'bug';
  (ripe ? RIPE : SPROUT)[kind](tool);
  let b = tool.b;
  if (state === 'thirsty') b = droop(b);
  if (state === 'bug') for (let i = 0; i < b.length; i++) if (b[i] === CROP_COL.G && (i * 7) % 11 === 0) b[i] = '#9C7A3C'; // 갉아 먹힌 잎
  const sway = state === 'grow' ? (Math.sin(t / 300) > 0 ? 1 : 0) : 0;   // 자라는 중: 윗부분이 살랑
  for (let y = 0; y < 22; y++) for (let x = 0; x < 20; x++) {
    const col = b[y * 20 + x]; if (!col) continue;
    g.fillStyle = col; g.fillRect(x + (y < 16 ? sway : 0), y, 1, 1);
  }
  const px = (x, y, col, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  // 흙 — 물 주세요면 마르고 갈라진 땅
  if (state === 'thirsty') {
    px(3, 22, '#E2C79A', 14, 2);
    for (const [x, y] of [[4, 22], [5, 23], [6, 22], [9, 22], [10, 23], [11, 22], [13, 23], [14, 22], [15, 23]]) px(x, y, '#6E4E30');
  } else px(3, 22, '#9C7650', 14, 2);
  if (state === 'fresh') for (const [x, y] of [[2, 3], [17, 5], [16, 14]]) if ((Math.floor(t / 250) + x) % 2) { px(x, y, '#FFF59D'); px(x - 1, y, '#FFF59D'); px(x + 1, y, '#FFF59D'); px(x, y - 1, '#FFF59D'); px(x, y + 1, '#FFF59D'); }
  if (state === 'grow') { // 💧 물뿌리개로 물 주는 중 (AI가 일하는 중)
    const can = '#7FB3D5', dk = '#4F86B0', hi = '#CFE8F7', wt = '#5BB8F5';
    px(14, 1, dk, 5, 1); px(14, 2, can, 5, 4); px(15, 2, hi, 1, 2);          // 통
    px(19, 2, dk); px(19, 3, dk); px(19, 4, dk); px(18, 1, dk);              // 손잡이
    px(13, 3, can); px(12, 4, can, 2, 1); px(11, 5, can, 2, 1); px(10, 5, dk, 1, 2); // 주둥이
    const f = Math.floor(t / 150);
    for (let k = 0; k < 3; k++) { const y = 7 + ((f + k * 2) % 6); px(9 + (k % 2), y, wt); if ((f + k) % 3 === 0) px(8 + (k % 2) * 3, y + 1, wt); }
  }
  if (state === 'bug') { // 큼직한 벌레 + 빨간 느낌표
    const bx = 11 + (Math.floor(t / 400) % 2);
    px(bx, 18, '#5D4037', 5, 3); px(bx + 1, 18, '#8D6E63'); px(bx + 3, 19, '#8D6E63'); px(bx - 1, 19, '#212121', 1, 2); px(bx - 1, 19, '#FFFFFF');
    px(bx, 21, '#212121'); px(bx + 2, 21, '#212121'); px(bx + 4, 21, '#212121');
    if (Math.floor(t / 500) % 2) { px(18, 0, '#E53935', 1, 3); px(18, 4, '#E53935'); }
  }
}
