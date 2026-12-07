// 🧑‍🌾 농부 — 하늘 띠 왼쪽에 서서 밭 상태에 따라 움직이고, 누르면 한마디 한다.
// 상태: wave(질문함에 물어볼 게 있음) · panic(벌레) · happy(열매 열림) · work(자라는 중, 물뿌리개) · ready(방금까지 일함) · sleep(한가함)
// © 2026 김가남 (Ganam Kim) · MIT License
(function () {
  const cv = document.getElementById('farmer');
  const bubble = document.getElementById('farmerBubble');
  if (!cv) return;
  const g = cv.getContext('2d');
  const W = 16, H = 22;
  const P = { hat: '#E8C35A', hatDk: '#B8912E', band: '#C0392B', skin: '#F2C29B', eye: '#3B3A2E', blush: '#F09A8A', shirt: '#D9534F', over: '#4F7CC9', overDk: '#3A5E9E', boot: '#6D4C2E', can: '#7FB3D5', canDk: '#4F86B0', water: '#9BD3FF', bang: '#E53935', z: '#ffffff' };
  const px = (x, y, c, w = 1, h = 1) => { g.fillStyle = P[c] || c; g.fillRect(x, y, w, h); };

  let event = null, eventUntil = 0, lastBusy = 0;
  window.farmerEvent = (kind) => { event = kind; eventUntil = Date.now() + (kind === 'panic' ? 7000 : 5000); if (kind === 'happy') say(pick(HAPPY), 3500); if (kind === 'panic') say(pick(PANIC), 4000); };

  function state() {
    const pending = typeof allPending === 'function' ? allPending().length : 0;
    const growing = typeof planted !== 'undefined' ? planted.some(s => s.status === 'growing') : false;
    if (growing || pending) lastBusy = Date.now();
    if (pending) return 'wave';
    if (event && Date.now() < eventUntil) return event;
    if (growing) return 'work';
    const night = window.FarmSeason && ['night', 'dawn'].includes(FarmSeason.period());
    if (Date.now() - lastBusy < (night ? 10 : 20) * 60000) return 'ready';
    return 'sleep';
  }

  function draw(t) {
    g.clearRect(0, 0, W, H);
    const st = state(), f = Math.floor(t / 400) % 2;
    const bob = st === 'happy' || st === 'panic' ? f : 0;
    const y0 = 1 - bob;
    // 밀짚모자
    px(3, y0 + 2, 'hat', 10, 1); px(5, y0, 'hat', 6, 2); px(5, y0 + 1, 'band', 6, 1); px(3, y0 + 2, 'hatDk', 1, 1); px(12, y0 + 2, 'hatDk', 1, 1);
    // 얼굴
    px(5, y0 + 3, 'skin', 6, 4);
    const sleepy = st === 'sleep';
    if (sleepy) { px(6, y0 + 4, 'eye', 1, 1); px(9, y0 + 4, 'eye', 1, 1); }
    else if (!(f && st === 'ready' && t % 4000 < 300)) { px(6, y0 + 4, 'eye', 1, 2); px(9, y0 + 4, 'eye', 1, 2); }
    px(5, y0 + 5, 'blush'); px(10, y0 + 5, 'blush');
    if (st === 'happy') px(7, y0 + 6, 'eye', 2, 1);
    if (st === 'panic') px(7, y0 + 6, 'eye', 2, 1), px(7, y0 + 6, 'eye', 1, 1);
    // 몸 (셔츠 + 멜빵바지)
    px(4, y0 + 7, 'shirt', 8, 3); px(5, y0 + 9, 'over', 6, 6); px(5, y0 + 7, 'over', 1, 3); px(10, y0 + 7, 'over', 1, 3); px(7, y0 + 11, 'overDk', 2, 1);
    // 다리·장화
    px(5, y0 + 15, 'over', 2, 3); px(9, y0 + 15, 'over', 2, 3); px(5, y0 + 18, 'boot', 2, 2); px(9, y0 + 18, 'boot', 3, 2); px(4, y0 + 19, 'boot', 3, 1);
    // 팔
    if (st === 'happy') { px(2, y0 + 3 + f, 'skin', 2, 4); px(12, y0 + 3 + f, 'skin', 2, 4); }
    else if (st === 'wave') { px(2, y0 + 8, 'shirt', 2, 3); px(12, y0 + 2 + f, 'skin', 2, 2); px(12, y0 + 4 + f, 'shirt', 2, 4); px(14, 0, 'bang', 1, 3); px(14, 4, 'bang'); }
    else if (st === 'panic') { px(2, y0 + 2, 'skin', 2, 3); px(12, y0 + 2, 'skin', 2, 3); px(14, 0, 'bang', 1, 3); px(14, 4, 'bang'); }
    else if (st === 'work') { // 물뿌리개 기울여 물 주기
      px(2, y0 + 8, 'shirt', 2, 3); px(12, y0 + 8, 'shirt', 2, 2);
      px(12, y0 + 10, 'can', 3, 3); px(14, y0 + 10, 'canDk', 1, 1); px(15, y0 + 11, 'can', 1, 1);
      if (f) { px(15, y0 + 13, 'water'); px(14, y0 + 15, 'water'); } else { px(15, y0 + 14, 'water'); px(15, y0 + 16, 'water'); }
    } else { px(2, y0 + 8, 'shirt', 2, 4); px(12, y0 + 8, 'shirt', 2, 4); px(2, y0 + 12, 'skin', 2, 1); px(12, y0 + 12, 'skin', 2, 1); }
    if (sleepy) { const zz = Math.floor(t / 600) % 3; px(13, 3 - zz, 'z', 2, 1); px(14, 4 - zz, 'z'); px(13, 5 - zz, 'z', 2, 1); }
    cv.title = { wave: '질문함에 물어볼 게 있어요!', panic: '앗, 벌레가!', happy: '열매가 열렸어요!', work: '물 주는 중…', ready: '다음 일 기다리는 중', sleep: '꾸벅꾸벅…' }[st] + ' (누르면 한마디)';
  }

  // ---------- 말하기 ----------
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const HAPPY = ['열매가 열렸어요! 🍅', '오늘도 풍년이에요 🌾', '수확할 준비 됐어요 🧺'];
  const PANIC = ['앗, 벌레가! 🐛 작물을 눌러 이유를 보세요', '으악 밭에 문제가! 🐛'];
  const WORK = ['물 주는 중이에요 💧', '쑥쑥 자라라~ 🌱', '거름 주는 중이에요 🌾', '잡초 뽑는 중이에요 🌿', 'AI 농부가 열심히 생각 중이에요 🤔'];
  const READY = ['다음 작물 기다리는 중이에요 🌱', '밭 둘러보는 중이에요 👀', '언제든 새로 심어요! 🌱'];
  const SLEEP = ['쿨… 쿨… 😴', '음냐… 새로 심을 거 있으면 깨워 주세요… 😴', '허수아비랑 교대했어요… 😴'];
  function line() {
    const st = state();
    const pending = typeof allPending === 'function' ? allPending().length : 0;
    const bugs = typeof planted !== 'undefined' ? planted.filter(s => s.status === 'crashed').length : 0;
    if (st === 'wave') return `질문함에 물어볼 게 ${pending}개 있어요! 🐔`;
    if (st === 'panic') return pick(PANIC);
    if (st === 'happy') return pick(HAPPY);
    if (st === 'work') return pick(WORK);
    if (bugs) return `벌레 먹은 작물이 ${bugs}그루 있어요. 확인해 주세요 🐛`;
    return pick([...(st === 'ready' ? READY : SLEEP), ...(window.FarmSeason?.chatter() || [])]);
  }
  let bubbleTimer;
  function say(text, ms = 3500) {
    if (!bubble || cv.classList.contains('hidden')) return;
    bubble.textContent = text;
    bubble.classList.remove('hidden');
    clearTimeout(bubbleTimer); bubbleTimer = setTimeout(() => bubble.classList.add('hidden'), ms);
  }
  cv.addEventListener('click', () => say(line()));

  // 가끔 혼잣말 (열고 5초는 조용, 말풍선 떠 있으면 안 끼어듦)
  let nextChat = Date.now() + 5000, lastState = null;
  setInterval(() => {
    if (document.hidden || !bubble.classList.contains('hidden')) return;
    const st = state(), now = Date.now();
    if (lastState && st !== lastState && st === 'wave') say('질문함 확인해 주세요! 🐔', 3500);
    lastState = st;
    if (now < nextChat) return;
    const r = Math.random();
    if (st === 'work' && r < 0.7) { say(pick(WORK), 2800); nextChat = now + 25000 + Math.random() * 15000; }
    else if ((st === 'ready' && r < 0.4) || (st === 'sleep' && r < 0.3)) { say(line(), 2800); nextChat = now + 120000 + Math.random() * 60000; }
    else nextChat = now + 60000;
  }, 2000);

  // 열 때 인사 (날짜·시간대마다 한 번)
  setTimeout(() => {
    const key = new Date().toDateString() + '|' + (window.FarmSeason?.period() || '');
    if (store.get('greeted', '') === key) return;
    store.set('greeted', key);
    say(window.FarmSeason?.greeting() || '어서 오세요! 🌱', 4500);
  }, 1500);

  // 숨기기/보이기
  const toggle = document.getElementById('farmerToggle');
  const apply = () => { const on = store.get('farmer', true); cv.classList.toggle('hidden', !on); if (!on) bubble.classList.add('hidden'); if (toggle) toggle.title = on ? '농부 숨기기' : '농부 보이기'; };
  toggle?.addEventListener('click', () => { store.set('farmer', !store.get('farmer', true)); apply(); if (store.get('farmer', true)) say('다시 왔어요! 🧑‍🌾', 2000); });
  apply();

  (function loop(t) { if (!document.hidden) draw(t); requestAnimationFrame(loop); })(0);
})();
