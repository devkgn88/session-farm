// 🔌 AI 연결 부품(농기구) — 텃밭 서버는 이 약속만 보고 일한다. 부품만 갈아 끼우면 다른 AI로도 바꿀 수 있다.
// © 2026 김가남 (Ganam Kim) · MIT License
//
// 부품이 지켜야 할 약속 (provider)
//   id, label                              'claude' / 'Claude'
//   modes                                  권한 단계 목록 (예: default, acceptEdits, plan, bypassPermissions)
//   ── 세션 기록 ──
//   collect()                              → [세션 요약] (id, project, cwd, title, prompts, lastAnswer, …)
//   statusOf(s, now)                       → 'growing' | 'done' | 'waiting'  (텃밭이 연결 안 한 세션의 상태)
//   openElsewhere()                        → Map(sessionId → { where, busy })  터미널 등 밖에서 열린 세션
//   retentionDays                          기록 자동 삭제 일수
//   ── 텃밭에서 직접 키우기 ──
//   runs, listeners                        연결 목록 / 실시간 이벤트를 받을 응답들
//   snapshot() findRun(id) send({sessionId,cwd,prompt,mode,model}) answer(run,reqId,{allow,message,answers})
//   setMode(run,mode) setModel(run,model) interrupt(run) close(run,why) rename(id,title,cwd)
//   getCrashes() getShieldMsgs() clearCrash(id) readLog(id) cleanupLogs() bypassPolicy(cwd)
//   ── 계정 ──
//   authStatus() openLogin() models() usage(force) todayTokens(sessions)
const fs = require('fs');
const path = require('path');

const SETTINGS = path.join(__dirname, '..', 'settings.local.json'); // 내 PC 설정 (git에 안 올라감)
const REGISTRY = {
  claude: () => require('./claude'),
};
const LABELS = { claude: 'Claude' };   // 새 부품을 끼우면 여기에도 이름을 추가

function readSettings() { try { return JSON.parse(fs.readFileSync(SETTINGS, 'utf8')); } catch { return {}; } }
function writeSettings(patch) {
  const next = { ...readSettings(), ...patch };
  fs.writeFileSync(SETTINGS, JSON.stringify(next, null, 2));
  return next;
}

// 지금 쓰는 부품 — 서버를 켤 때 한 번 정한다 (바꾸면 서버 다시 시작)
const chosen = REGISTRY[readSettings().provider] ? readSettings().provider : 'claude';
const ai = REGISTRY[chosen]();

// 화면의 "🔌 연결: … ▾" 목록용
function list() {
  return Object.keys(LABELS).map(id => ({ id, label: LABELS[id], ready: !!REGISTRY[id], current: id === chosen }));
}
function choose(id) {
  if (!REGISTRY[id]) throw new Error('아직 준비 안 된 연결이에요: ' + id);
  writeSettings({ provider: id });
  return { restartNeeded: id !== chosen };
}

module.exports = { ai, list, choose, readSettings, writeSettings };
