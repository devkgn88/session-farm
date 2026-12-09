// 울타리(보안 단계) — 보내기 전 검사 · 이름표로 바꿔 보내기 · 화면에서 되돌리기 · 로그에 질문 남길지.
//   간편(Light)  비밀키만 검사, 경고만 (그대로 보내기 가능)
//   표준(Basic)  + 개인정보·사람 이름, 이름표로 바꿔 보내기 추천 (그대로 보내기도 가능)   ← 기본
//   엄격(Tight)  표준 + 외부 비밀키 스캐너(gitleaks 등, 경로 직접 지정), 걸리면 그대로 보내기 막음, 로그에 질문 안 남김
// 설정은 이 PC의 settings.local.json, 이름표 짝은 aliases.json (둘 다 git·배포 파일에 안 들어감).
// © 2026 김가남 (Ganam Kim) · MIT License
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const rules = require('./rules');

const SETTINGS = path.join(__dirname, '..', 'settings.local.json'); // 설정·이름표 짝은 앱 폴더에
const ALIAS_FILE = path.join(__dirname, '..', 'aliases.json');
const LEVELS = ['light', 'basic', 'tight'];

// ---------- 설정 ----------
function readSettings() { try { return JSON.parse(fs.readFileSync(SETTINGS, 'utf8')); } catch { return {}; } }
function settings() {
  const s = readSettings();
  const level = LEVELS.includes(s.securityLevel) ? s.securityLevel : 'basic';
  return {
    level,
    logPrompts: level === 'tight' ? false : !!s.logPrompts,   // 기본은 안 남김 (엄격에선 항상 안 남김)
    scannerPath: typeof s.scannerPath === 'string' ? s.scannerPath : '',
  };
}
function update(patch) {
  const cur = readSettings();
  if (patch.level !== undefined) { if (!LEVELS.includes(patch.level)) throw new Error('알 수 없는 단계예요: ' + patch.level); cur.securityLevel = patch.level; }
  if (patch.logPrompts !== undefined) cur.logPrompts = !!patch.logPrompts;
  if (patch.scannerPath !== undefined) {
    const p = String(patch.scannerPath || '').trim();
    if (p && !fs.existsSync(p)) throw new Error('그 경로에 스캐너 파일이 없어요: ' + p);
    cur.scannerPath = p;
  }
  fs.writeFileSync(SETTINGS, JSON.stringify(cur, null, 2));
  return settings();
}
const logPrompts = () => settings().logPrompts;

// ---------- 외부 비밀키 스캐너 (엄격 단계, gitleaks 호환) ----------
// 지정한 실행 파일에 `stdin`으로 글을 넣어 검사한다. 이 PC 안에서만 돌고, 결과 파일은 바로 지운다.
const preview = s => { const t = String(s).replace(/\s+/g, ' '); return t.length <= 8 ? '****' : t.slice(0, 4) + '****' + t.slice(-2); };
function externalScan(text, exe) {
  if (!exe || !text) return Promise.resolve({ found: [], ok: !exe });
  return new Promise(resolve => {
    let dir;
    try { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'farm-scan-')); } catch { return resolve({ found: [], ok: false }); }
    const report = path.join(dir, 'r.json');
    const done = (found, ok) => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} resolve({ found, ok }); };
    let p;
    try { p = spawn(exe, ['stdin', '--no-banner', '--report-format', 'json', '--report-path', report, '--exit-code', '0', '--log-level', 'error'], { windowsHide: true }); }
    catch { return done([], false); }
    const t = setTimeout(() => { p.kill(); done([], false); }, 8000);
    p.on('error', () => { clearTimeout(t); done([], false); });
    p.on('close', () => {
      clearTimeout(t);
      let rows = [];
      try { rows = JSON.parse(fs.readFileSync(report, 'utf8')) || []; } catch { return done([], false); }
      const src = String(text), lineStart = []; let o = 0; for (const l of src.split('\n')) { lineStart.push(o); o += l.length + 1; }
      const out = [];
      for (const r of rows) {
        const secret = String(r.Secret || r.Match || ''); if (!secret) continue;
        const from = lineStart[Math.max(0, (r.StartLine || 1) - 1)] ?? 0;
        let start = src.indexOf(secret, from); if (start < 0) start = src.indexOf(secret);
        if (start < 0) continue;
        out.push({ type: `비밀키 (${r.RuleID || 'scanner'})`, start, end: start + secret.length, preview: preview(secret), kind: 'secret', source: 'scanner' });
      }
      done(out, true);
    });
    p.stdin.on('error', () => {});
    p.stdin.end(String(text));
  });
}
function merge(a, b) {
  const out = [...a];
  for (const f of b) if (!out.some(x => f.start < x.end && f.end > x.start)) out.push(f);
  return out.sort((x, y) => x.start - y.start);
}

// ---------- 검사 ----------
async function scan(text) {
  const { level, scannerPath } = settings();
  let found = rules.scan(String(text || '')).map(f => ({ ...f, kind: f.kind || 'secret' }));
  if (level === 'light') found = found.filter(f => f.kind === 'secret');
  if (level === 'tight' && scannerPath) found = merge(found, (await externalScan(text, scannerPath)).found);
  return found;
}
// 엄격: 무엇이든 걸리면 그대로 보내기를 막는다 (이름표로 바꿔 보내기·고치기만)
const blocksRaw = found => settings().level === 'tight' && found.length > 0;

// ---------- 이름표 ----------
// 개인정보·이름은 [이름1]·[메일1] 같은 이름표로 바꾸고(같은 값 = 같은 이름표), 비밀키는 [가림: 종류]로 지운다.
// 화면 언어에 맞춰 이름표 말을 고른다 (영어 화면이면 [Name1]·[Email1])
const PREFIX = {
  ko: { '사람 이름': '이름', '이메일 주소': '메일', '휴대폰 번호': '전화', '주민등록번호': '주민번호', '계좌 번호': '계좌', '카드 번호': '카드' },
  en: { '사람 이름': 'Name', '이메일 주소': 'Email', '휴대폰 번호': 'Phone', '주민등록번호': 'IDNo', '계좌 번호': 'Account', '카드 번호': 'Card' },
};
const NOTES = {
  ko: '\n\n(참고: [이름1]·[메일1] 같은 대괄호 표시는 개인정보를 바꿔 둔 이름표예요. 답에서도 바꾸지 말고 그대로 써 주세요.)',
  en: '\n\n(Note: bracketed labels like [Name1] or [Email1] are tags that replace personal data. Keep them exactly as they are in your answer.)',
};
function loadAliases() { try { const j = JSON.parse(fs.readFileSync(ALIAS_FILE, 'utf8')); return { byAlias: j.byAlias || {}, byOrig: j.byOrig || {}, n: j.n || {} }; } catch { return { byAlias: {}, byOrig: {}, n: {} }; } }
let db = loadAliases();
const saveAliases = () => { try { fs.writeFileSync(ALIAS_FILE, JSON.stringify(db, null, 1)); } catch {} };
function aliasFor(type, orig, lang) {
  const p = PREFIX[lang][type]; if (!p) return null;
  const key = p + '|' + orig;
  if (db.byOrig[key]) return db.byOrig[key];
  db.n[p] = (db.n[p] || 0) + 1;
  const a = `[${p}${db.n[p]}]`;
  db.byOrig[key] = a; db.byAlias[a] = orig;
  return a;
}
async function pseudonymize(text, lang = 'ko') {
  if (!PREFIX[lang]) lang = 'ko';
  const NOTE = NOTES[lang];
  let out = String(text || ''), used = 0;
  const found = await scan(out);
  for (const f of [...found].sort((a, b) => b.start - a.start)) {
    const orig = out.slice(f.start, f.end);
    const a = f.kind === 'pii' || f.kind === 'name' ? aliasFor(f.type, orig, lang) : null;
    out = out.slice(0, f.start) + (a || (lang === 'en' ? '[removed secret]' : `[가림: ${f.type}]`)) + out.slice(f.end);
    if (a) used++;
  }
  if (used) { saveAliases(); if (!out.includes(NOTE.trim())) out += NOTE; }
  return { text: out, aliased: used, removed: found.length - used };
}
// 화면으로 나가는 JSON에서 이름표 → 원래 값, 안내 문장은 지움 (JSON 안이라 원래 값도 JSON 방식으로 이스케이프)
const jsonPart = s => JSON.stringify(s).slice(1, -1);
function restoreJson(json) {
  const entries = Object.entries(db.byAlias);
  let s = json;
  for (const n of Object.values(NOTES)) { const p = jsonPart(n); if (s.includes(p)) s = s.split(p).join(''); }
  if (!entries.length) return s;
  for (const [a, o] of entries) if (s.includes(a)) s = s.split(a).join(jsonPart(o));
  return s;
}

module.exports = { scan, pseudonymize, restoreJson, blocksRaw, settings, update, logPrompts, LEVELS };
