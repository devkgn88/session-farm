// 사용량 — 플랜 한도(5시간·7일 몇 % 썼는지)와 오늘 모델별 토큰.
// 플랜 한도는 질문 없이 claude 연결만 잠깐 열어 물어본다 (토큰 안 씀, 세션 기록 안 남음).
// ⚠️ SDK의 usage API는 실험용(이름에 EXPERIMENTAL) → 실패해도 화면은 "정보 없음"으로 조용히 넘어간다.
const PLAN_TTL = 3 * 60 * 1000;   // 3분 캐시
const MIN_GAP = 30 * 1000;        // 강제 새로고침도 30초에 한 번까지

let sdk;
const loadSdk = async () => (sdk ||= await import('@anthropic-ai/claude-agent-sdk'));

let plan = null;      // { at, subscription, available, limits: [{key,label,used,resetsAt}], error }
let inflight = null;
let lastTry = 0;

// 이름이 문서화된 창만 쓴다 (나머지 내부 이름은 무시)
const WINDOWS = [
  ['five_hour', '5시간 한도'],
  ['seven_day', '7일 한도'],
  ['seven_day_opus', '7일 Opus 한도'],
  ['seven_day_sonnet', '7일 Sonnet 한도'],
];

async function fetchPlan(claudeExe, cwd) {
  const { query } = await loadSdk();
  let release;
  const idle = { [Symbol.asyncIterator]() { return { next: () => new Promise(r => (release = () => r({ done: true, value: undefined }))) }; } };
  const q = query({ prompt: idle, options: { cwd, pathToClaudeCodeExecutable: claudeExe } });
  try {
    const u = await Promise.race([
      q.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET({ skipBehaviors: true }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('30초 안에 응답이 없어요')), 30000)),
    ]);
    const rl = u.rate_limits || {};
    const limits = [];
    for (const [key, label] of WINDOWS) {
      const w = rl[key];
      if (w && typeof w.utilization === 'number') limits.push({ key, label, used: w.utilization, resetsAt: Date.parse(w.resets_at) || null });
    }
    for (const m of Array.isArray(rl.model_scoped) ? rl.model_scoped : []) {
      if (m?.display_name && typeof m.utilization === 'number') limits.push({ key: 'model:' + m.display_name, label: `${m.display_name} 한도`, used: m.utilization, resetsAt: Date.parse(m.resets_at) || null });
    }
    return { at: Date.now(), subscription: u.subscription_type || null, available: !!u.rate_limits_available && limits.length > 0, limits, error: null };
  } finally {
    release?.();
    try { await q.return?.(); } catch {}
  }
}

function refresh(claudeExe, cwd, force) {
  const now = Date.now();
  if (inflight) return inflight;
  if (!force && plan && now - plan.at < PLAN_TTL) return Promise.resolve(plan);
  if (now - lastTry < MIN_GAP) return Promise.resolve(plan);
  lastTry = now;
  inflight = fetchPlan(claudeExe, cwd)
    .then(p => (plan = p))
    .catch(e => (plan = { ...(plan || { limits: [], available: false, subscription: null }), at: Date.now(), error: String(e?.message || e).slice(0, 200) }))
    .finally(() => { inflight = null; });
  return inflight;
}

// 자라는 중인 세션이 보내주는 실시간 한도 소식 (rate_limit_event)
function noteRateLimit(info) {
  if (!info || typeof info.utilization !== 'number' || !info.rateLimitType) return;
  const label = (WINDOWS.find(w => w[0] === info.rateLimitType) || [])[1];
  if (!label) return;
  plan ||= { at: Date.now(), subscription: null, available: true, limits: [], error: null };
  const row = plan.limits.find(l => l.key === info.rateLimitType);
  // utilization이 0~1 비율로 오는 경우도 있어 %로 맞춘다
  const used = info.utilization <= 1 ? info.utilization * 100 : info.utilization;
  const resetsAt = info.resetsAt ? (info.resetsAt < 1e12 ? info.resetsAt * 1000 : info.resetsAt) : row?.resetsAt || null;
  if (row) Object.assign(row, { used, resetsAt }); else plan.limits.push({ key: info.rateLimitType, label, used, resetsAt });
  plan.available = true;
  plan.status = info.status;
}

// 고를 수 있는 모델 목록 — 계정·플랜마다 다르다
let models = null, modelsAt = 0, modelsInflight = null;
async function fetchModels(claudeExe, cwd) {
  const { query } = await loadSdk();
  let release;
  const idle = { [Symbol.asyncIterator]() { return { next: () => new Promise(r => (release = () => r({ done: true, value: undefined }))) }; } };
  const q = query({ prompt: idle, options: { cwd, pathToClaudeCodeExecutable: claudeExe } });
  try {
    const list = await Promise.race([q.supportedModels(), new Promise((_, rej) => setTimeout(() => rej(new Error('30초 안에 응답이 없어요')), 30000))]);
    return list.map(m => ({ value: m.value, resolved: m.resolvedModel || m.value, name: m.displayName, desc: m.description || '' }));
  } finally { release?.(); try { await q.return?.(); } catch {} }
}
function getModels(claudeExe, cwd) {
  if (models && Date.now() - modelsAt < 60 * 60 * 1000) return Promise.resolve(models);
  if (!modelsInflight) modelsInflight = fetchModels(claudeExe, cwd).then(l => { models = l; modelsAt = Date.now(); return l; }).catch(() => models || []).finally(() => { modelsInflight = null; });
  return modelsInflight;
}

const current = () => plan;
module.exports = { refresh, current, noteRateLimit, getModels };
