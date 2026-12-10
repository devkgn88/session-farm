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
// 눈에 안 보이는 문자(폭 없는 공백 등): 다른 화면에서 복사할 때 따라 들어와 메일 주소·이름을 쪼개 놓으면 규칙이 못 찾는다
const INVISIBLE = /[\u00AD\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g;
const stripInvisible = s => String(s || '').replace(INVISIBLE, '');
// 지운 글에서 찾은 위치 → 원래 글의 위치
function cleanMap(src) {
  const idx = []; let clean = '';
  for (let i = 0; i < src.length; i++) { INVISIBLE.lastIndex = 0; if (INVISIBLE.test(src[i])) continue; idx.push(i); clean += src[i]; }
  idx.push(src.length);
  return { clean, idx };
}

// 같은 글 안에서: 호칭과 함께 잡힌 이름이 뒤에서 호칭 없이 또 나오면 그것도 찾는다 ("홍길동 책임님이… 홍길동 말로는…")
// (다른 글로 넘어가서까지 기억하지는 않는다 — 그때그때 그 글만 본다)
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const KO_AFTER = '님|씨|이|가|은|는|을|를|의|도|만|과|와|랑|이랑|에게|한테|께|더러|보고|처럼|하고';
const KO_AFTER2 = '님|씨|한테|에게|께|이가|이는|이를|이랑|이한테|이도|이의|이와|이처럼|이하고';  // 두 글자 이름은 흔한 낱말과 겹쳐서 더 좁게
function namesRe(list) {
  const names = [...new Set(list.map(n => n.trim()))].filter(n => /^[가-힣]{2,4}$/.test(n) ? !rules.notName(n) : /^[A-Za-z][A-Za-z .'-]{3,}$/.test(n) && /[ .-]/.test(n));
  const ko3 = names.filter(n => /^[가-힣]{3,4}$/.test(n)), ko2 = names.filter(n => /^[가-힣]{2}$/.test(n)), en = names.filter(n => !/^[가-힣]+$/.test(n));
  const parts = [];
  if (ko3.length) parts.push(`(?<![가-힣])(?:${ko3.map(esc).join('|')})(?=[^가-힣]|$|${KO_AFTER})`);
  if (ko2.length) parts.push(`(?<![가-힣])(?:${ko2.map(esc).join('|')})(?=[^가-힣]|$|${KO_AFTER2})`);
  if (en.length) parts.push(`\\b(?:${en.map(esc).join('|')})\\b`);
  return parts.length ? new RegExp(parts.join('|'), 'g') : null;
}
function scanAgain(src, found) {
  const re = namesRe(found.filter(f => f.kind === 'name').map(f => src.slice(f.start, f.end))); if (!re) return found;
  let m;
  while ((m = re.exec(src))) {
    const start = m.index, end = start + m[0].length;
    if (!found.some(f => start < f.end && end > f.start)) found.push({ type: '사람 이름', start, end, preview: rules.preview(m[0]), kind: 'name' });
  }
  return found.sort((a, b) => a.start - b.start);
}

async function scan(text) {
  const { level, scannerPath } = settings();
  const src = String(text || '');
  const { clean, idx } = cleanMap(src);
  let found = scanAgain(clean, rules.scan(clean).map(f => ({ ...f, kind: f.kind || 'secret' })))
    .map(f => ({ ...f, start: idx[f.start], end: f.end > 0 ? idx[f.end - 1] + 1 : 0 }));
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
  ko: '\n\n(참고: [이름1]·[메일1] 같은 대괄호 표시는 개인정보를 바꿔 둔 이름표예요. 그 부분만 바꿨고 나머지 내용은 그대로 다 보낸 거예요. 답에서도 이름표는 바꾸지 말고 그대로 써 주세요.)',
  en: '\n\n(Note: bracketed labels like [Name1] or [Email1] are tags that replace personal data. Only those parts were replaced; the rest of the message is complete as written. Keep the tags exactly as they are in your answer.)',
};
// 예전 안내 문장: 지난 대화를 화면에 보여줄 때 이것도 지운다
const OLD_NOTES = [
  '\n\n(참고: [이름1]·[메일1] 같은 대괄호 표시는 개인정보를 바꿔 둔 이름표예요. 답에서도 바꾸지 말고 그대로 써 주세요.)',
  '\n\n(Note: bracketed labels like [Name1] or [Email1] are tags that replace personal data. Keep them exactly as they are in your answer.)',
];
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
  let out = stripInvisible(text), used = 0;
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
  for (const n of [...Object.values(NOTES), ...OLD_NOTES]) { const p = jsonPart(n); if (s.includes(p)) s = s.split(p).join(''); }
  if (!entries.length) return s;
  for (const [a, o] of entries) if (s.includes(a)) s = s.split(a).join(jsonPart(o));
  return s;
}

module.exports = { scan, pseudonymize, restoreJson, blocksRaw, settings, update, logPrompts, LEVELS };
