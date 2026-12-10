// 🔌 Claude 부품 — Claude Code(공식 CLI) + Claude Agent SDK로 세션을 읽고 키운다.
// 로그인은 각자 설치한 Claude Code가 처리하고, 이 부품은 로그인 정보를 읽거나 저장하지 않는다.
// © 2026 김가남 (Ganam Kim) · MIT License
const path = require('path');
const runner = require('./runner');
const auth = require('./auth');
const usage = require('./usage');
const sessions = require('./sessions');

const APP_DIR = path.join(__dirname, '..', '..');


// 오늘 모델별 토큰 (모든 세션: 터미널·텃밭)
function todayTokens(list) {
  const today = sessions.dayKey(Date.now());
  const byModel = {}; let count = 0;
  for (const x of list) {
    const d = x.tokensByDay?.[today]; if (!d) continue;
    count++;
    for (const [m, t] of Object.entries(d)) { const acc = (byModel[m] ||= sessions.emptyTok()); for (const k of Object.keys(acc)) acc[k] += t[k] || 0; }
  }
  return { day: today, sessions: count, byModel };
}

module.exports = {
  id: 'claude',
  label: 'Claude',
  modes: runner.MODES,
  // 세션 기록
  collect: sessions.collect,
  statusOf: sessions.statusOf, // 답이 안 끝났고 최근 10분 안에 기록이 움직였으면 growing
  openElsewhere: sessions.openElsewhere,
  retentionDays: sessions.RETENTION_DAYS,
  // 텃밭에서 직접 키우기
  runs: runner.runs,
  listeners: runner.listeners,
  snapshot: runner.snapshot,
  findRun: runner.findRun,
  send: runner.send,
  answer: runner.answer,
  setMode: runner.setMode,
  setModel: runner.setModel,
  interrupt: runner.interrupt,
  close: runner.close,
  rename: runner.rename,
  getCrashes: runner.getCrashes,
  getShieldMsgs: runner.getShieldMsgs,   // 보안 검사 훅이 남긴 메시지 (세션별, 메모리)
  clearCrash: runner.clearCrash,
  readLog: runner.readLog,
  cleanupLogs: runner.cleanupLogs,
  bypassPolicy: runner.bypassPolicy,
  // 계정
  authStatus: () => auth.status(runner.CLAUDE_EXE),
  openLogin: () => auth.openLogin(runner.CLAUDE_EXE, runner.broadcast),   // 로그인 창이 끝나면 화면에 바로 알림
  models: () => usage.getModels(runner.CLAUDE_EXE, APP_DIR),
  usage: force => { const p = usage.refresh(runner.CLAUDE_EXE, APP_DIR, force); return (force || !usage.current() ? p : Promise.resolve()).then(() => usage.current()); },
  todayTokens,
};
