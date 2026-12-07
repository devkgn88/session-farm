// 🛡 울타리 검사 규칙 — 비밀키(secret) · 개인정보(pii) · 사람 이름(name). 서버(security.js)가 쓴다.
// © 2026 김가남 (Ganam Kim) · MIT License
// 원칙: 비밀키는 확실한 형식(접두어가 정해진 키)과 "password=..." 같은 문맥이 있는 것만 잡는다.
//       개인정보(pii)·이름(name)은 이름표로 바꿔 보낼 수 있게 위치까지 찾는다 (보안 장비가 개인정보를 보면 질문을 통째로 막는 경우가 많아서).
//       UUID·커밋 해시·세션 ID처럼 길기만 한 문자열은 잡지 않는다 (오탐으로 질문이 막히는 게 더 불편함).
(function (root) {
  // [이름, 정규식, (선택) 추가 확인 함수]
  const RULES = [
    ['개인 키(PEM)', /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY(?: BLOCK)?-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY(?: BLOCK)?-----|$)/g],
    ['AWS 액세스 키', /\b(?:AKIA|ASIA|ABIA|ACCA)[0-9A-Z]{16}\b/g],
    ['AWS 시크릿 키', /\baws.{0,20}?(?:secret|key).{0,20}?[:=]\s*["']?([A-Za-z0-9/+]{40})\b/gi],
    ['GitHub 토큰', /\b(?:gh[pousr]_[A-Za-z0-9]{36,255}|github_pat_[A-Za-z0-9_]{60,255})\b/g],
    ['GitLab 토큰', /\bgl(?:pat|dt|rt|cbt|ptt|ft|imt|agent|oas)-[A-Za-z0-9_-]{20,}\b/g],
    ['Slack 토큰', /\bxox[abposr]-[A-Za-z0-9-]{10,}\b/g],
    ['Slack 웹훅', /https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9/]{20,}/g],
    ['Google API 키', /\bAIza[0-9A-Za-z_-]{35}\b/g],
    ['Anthropic API 키', /\bsk-ant-[A-Za-z0-9_-]{20,}\b/g],
    ['OpenAI API 키', /\bsk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{20,}T3BlbkFJ[A-Za-z0-9_-]{20,}\b|\bsk-proj-[A-Za-z0-9_-]{40,}\b/g],
    ['Stripe 키', /\b(?:sk|rk)_live_[0-9A-Za-z]{20,}\b/g],
    ['npm 토큰', /\bnpm_[A-Za-z0-9]{36}\b/g],
    ['JWT 토큰', /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g],
    ['주소 안의 비밀번호', /\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:([^\s:/@]{3,})@[^\s/]+/gi, m => !/^(?:\*+|x+|<[^>]*>|\$\{[^}]*\}|password|pass|pw)$/i.test(m[1])],
    // 문맥형: 이름이 비밀번호/토큰류이고 값이 실제 값처럼 생긴 경우만 (빈 값·자리표시자·변수 참조는 제외)
    ['비밀번호/토큰 값', /\b([A-Za-z0-9_.-]*(?:password|passwd|pwd|secret|token|api[_-]?key|apikey|access[_-]?key|private[_-]?key|client[_-]?secret|auth)[A-Za-z0-9_.-]*)[ \t]*["']?[ \t]*[:=][ \t]*["']?([^\s"',;}{)]{8,})/gi,
      m => isRealValue(m[2])],
    // ---- 개인정보: 주민등록번호 · 이메일 · 휴대폰(한국) · 카드(Luhn 확인) · 계좌 ----
    ['주민등록번호', /\b\d{6}-[1-8]\d{6}\b/g, null, 'pii'],
    ['이메일 주소', /\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}\b/g, null, 'pii'],
    ['휴대폰 번호', /\b01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}\b/g, null, 'pii'],
    ['카드 번호', /\b\d(?:[ -]?\d){12,18}\b/g, m => luhn(m[0].replace(/\D/g, '')), 'pii'],
    ['계좌 번호', /\b\d{2,6}-\d{2,6}-\d{2,6}(?:-\d{2,6})?\b/g, m => m[0].replace(/\D/g, '').length >= ACCOUNT_MIN_DIGITS, 'pii'],
    // ---- 사람 이름: 일부 보안 장비는 이름이 보이면 메시지 "전체"를 가려서, 보낸 글이 빈 글로 도착한다 ----
    // git 기록·메일 머리글: "Author: 홍길동 <...>", "Signed-off-by: Hong Gildong <...>"
    ['사람 이름', /^[ \t]*(?:Author|Commit|Committer|Signed-off-by|Co-authored-by|Reviewed-by|Acked-by|Tested-by|Reported-by|From|To|Cc|보낸 사람|받는 사람|작성자)[ \t]*:[ \t]*([^<\n]{2,60}?)[ \t]*(?=<)/gim, m => /[A-Za-z가-힣]/.test(m[1]), 'name', 1],
    // "이름 <메일>" 꼴 (git log --format, 메일 목록)
    ['사람 이름', /(?:^|[\s,(:])((?:[A-Z][a-z]+(?:[ .-][A-Z][a-z]+)+)|[가-힣]{2,4})[ \t]*<[^<>\n]*@[^<>\n]*>/gm, null, 'name', 1],
    // 한국 이름 + 호칭: "홍길동 님", "김철수 매니저님", "이영희님이" (예시는 지어낸 이름)
    ['사람 이름', /(?<![가-힣])([가-힣]{2,4})[ \t]?(?=(?:님|씨|매니저님?|프로님?|책임님?|선임님?|수석님?|연구원님?|사원님?|주임님?|대리님?|과장님?|차장님?|부장님?|팀장님?|실장님?|본부장님?|이사님?|상무님?|전무님?|대표님?|강사님?|교수님?))/g, m => !NOT_NAMES.has(m[1]) && !/^(?:고객|회원|사용자|관리자|담당자|작성자|사장|선생|기사|여러분|선배|후배|동료|팀원|개발자|운영자|외주사|협력사|본부|우리|저희|그분|이분|저분|매니저|프로|책임|선임|수석|연구원|사원|주임|대리|과장|차장|부장|팀장|실장|본부장|이사|상무|전무|대표|강사|교수|하나|부처|선생|형|누구|어느분)$/.test(m[1]), 'name', 1],
  ];

  // 계좌 번호로 볼 최소 숫자 개수 (2026-11-20 같은 날짜는 8자리라 빠진다)
  const ACCOUNT_MIN_DIGITS = 10;
  // 호칭 앞에 와도 사람 이름이 아닌 말
  const NOT_NAMES = new Set(['손님', '농부', '사모', '부모', '아버', '어머', '형', '누나', '언니', '오빠', '삼촌', '이모', '고모', '할머', '할아버', '모든', '각', '해당', '다른', '그', '이', '저', '팀', '회사', '협력', '거래처', '고객사', '업체']);

  function isRealValue(v) {
    if (/^(?:\*+|x{4,}|\.{3,}|-+)$/i.test(v)) return false;               // 이미 가림
    if (/^[<{[$%]|^\$\{|^process\.env|^os\.environ|^env\.|^getenv/i.test(v)) return false; // 자리표시자·변수
    if (/^(?:true|false|null|none|undefined|required|optional|string|number|example|changeme|your[_-]?\w*|placeholder|secret|password|token)$/i.test(v)) return false;
    if (/^https?:\/\/\S+$/i.test(v) && !/@/.test(v)) return false;          // 그냥 주소
    if (/^\d+$/.test(v)) return false;                                      // 숫자만 (타임아웃·포트 등)
    if (/^[a-z]+(?:[._-][a-z]+)*$/.test(v)) return false;                  // 소문자 단어 (예: header-name)
    return /\d/.test(v) || /[A-Z]/.test(v) && /[a-z]/.test(v) || /[^A-Za-z0-9]/.test(v);
  }
  function luhn(d) {
    if (d.length < 13 || d.length > 19 || /^(\d)\1+$/.test(d)) return false;
    let sum = 0;
    for (let i = 0; i < d.length; i++) { let n = +d[d.length - 1 - i]; if (i % 2) { n *= 2; if (n > 9) n -= 9; } sum += n; }
    return sum % 10 === 0;
  }

  // 화면에 보여줄 때도 원문은 안 보이게: 앞 4글자 + **** + 뒤 2글자
  function preview(s) {
    const t = String(s).replace(/\s+/g, ' ');
    return t.length <= 8 ? '****' : t.slice(0, 4) + '****' + t.slice(-2);
  }

  // 반환: [{ type, start, end, preview }] (겹치면 먼저 잡힌 것만)
  function scan(text) {
    const found = [];
    const src = String(text || '');
    for (const [type, re, ok, kind, group] of RULES) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(src))) {
        if (m[0].length === 0) { re.lastIndex++; continue; }
        if (ok && !ok(m)) continue;
        // 문맥형은 값 부분만 가린다 (이름은 남겨야 무슨 얘긴지 안다)
        let start = m.index, end = m.index + m[0].length;
        if (group && m[group]) { const v = m[group].trimEnd(); start = m.index + m[0].indexOf(v); end = start + v.length; }
        if ((type === '비밀번호/토큰 값' && m[2]) || (type === 'AWS 시크릿 키' && m[1]) || (type === '주소 안의 비밀번호' && m[1])) {
          const v = type === '비밀번호/토큰 값' ? m[2] : m[1];
          start = m.index + m[0].lastIndexOf(v); end = start + v.length;
        }
        if (found.some(f => start < f.end && end > f.start)) continue;
        found.push({ type, start, end, preview: preview(src.slice(start, end)), kind: kind || 'secret' });
      }
    }
    return found.sort((a, b) => a.start - b.start);
  }

  // 찾은 부분을 [가림: 종류] 로 바꾼 글
  function mask(text, found) {
    let out = String(text || ''), list = found || scan(out);
    for (const f of [...list].sort((a, b) => b.start - a.start)) out = out.slice(0, f.start) + `[가림: ${f.type}]` + out.slice(f.end);
    return out;
  }

  const api = { scan, mask, preview };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FarmRules = api;
})(typeof window !== 'undefined' ? window : globalThis);
