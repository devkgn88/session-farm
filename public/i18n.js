// 🌐 한국어 / English 전환
// 코드 곳곳의 한국어 문구는 그대로 두고, 영어 모드일 때 화면에 그려진 글자만 바꿔 끼운다 (MutationObserver).
// - EXACT: 글 조각 전체가 똑같을 때 통째로 바꿈 (어디서든)
// - RULES: 숫자·이름이 섞인 문구를 정규식으로 바꿈 (세션 제목·질문·답 같은 사용자 글에는 적용 안 함)
// - BLOCKS: 태그가 섞인 긴 안내문(사용법·울타리 설명)은 영어 HTML로 통째로 교체
// © 2026 김가남 (Ganam Kim) · MIT License
(function () {
  const KEY = 'farm.lang';
  let lang = 'ko';
  try { lang = JSON.parse(localStorage.getItem(KEY)) || 'ko'; } catch {}
  if (!['ko', 'en'].includes(lang)) lang = 'ko';
  window.FarmLang = { lang, set(l) { localStorage.setItem(KEY, JSON.stringify(l)); location.reload(); } };
  // 헤더 버튼은 언어와 상관없이 붙인다
  document.addEventListener('DOMContentLoaded', () => {
    const b = document.getElementById('langBtn'); // (예전 헤더 버튼 — 지금은 ⚙️ 설정에서 바꿈)
    if (!b) return;
    b.textContent = lang === 'en' ? '🌐 KO' : '🌐 EN';
    b.title = lang === 'en' ? '한국어로 보기' : 'Switch to English';
    b.dataset.noTr = '1';
    b.addEventListener('click', () => window.FarmLang.set(lang === 'en' ? 'ko' : 'en'));
  });
  if (lang !== 'en') return;
  document.documentElement.lang = 'en';

  const STATE = { '🌱 자라는 중': '🌱 Growing', '💧 물 주세요': '💧 Needs water', '✨ 방금 열림': '✨ Just ripened', '🧺 수확 가능': '🧺 Ready to harvest', '🐛 벌레': '🐛 Bug' };
  const MODE = { '✋ 하나하나': '✋ Ask each time', '✏️ 수정 자동': '✏️ Auto-edit', '📋 계획만': '📋 Plan only', '⚡ 전부 허용': '⚡ Allow all' };
  const SEC = { '🌱 간편': '🌱 Light', '🌿 표준': '🌿 Basic', '🌳 엄격': '🌳 Tight' };
  const CROP = { '토마토': 'tomatoes', '당근': 'carrots', '옥수수': 'corn', '딸기': 'strawberries', '가지': 'eggplants' };
  const TYPES = {
    '개인 키(PEM)': 'Private key (PEM)', 'AWS 액세스 키': 'AWS access key', 'AWS 시크릿 키': 'AWS secret key', 'GitHub 토큰': 'GitHub token', 'GitLab 토큰': 'GitLab token',
    'Slack 토큰': 'Slack token', 'Slack 웹훅': 'Slack webhook', 'Google API 키': 'Google API key', 'Anthropic API 키': 'Anthropic API key', 'OpenAI API 키': 'OpenAI API key',
    'Stripe 키': 'Stripe key', 'npm 토큰': 'npm token', 'JWT 토큰': 'JWT token', '주소 안의 비밀번호': 'Password in URL', '비밀번호/토큰 값': 'Password/token value',
    '주민등록번호': 'Resident registration no.', '이메일 주소': 'Email address', '휴대폰 번호': 'Phone number', '카드 번호': 'Card number', '계좌 번호': 'Bank account no.', '사람 이름': 'Person name',
  };
  const HOLI = { '크리스마스': 'Christmas', '새해': 'New Year', '할로윈': 'Halloween', '발렌타인데이': "Valentine's Day", '화이트데이': 'White Day', '만우절': "April Fools' Day", '불금': 'Friday night', '월요일': 'Monday' };
  const PERIOD = { '🌌 새벽': '🌌 Dawn', '🌅 아침': '🌅 Morning', '🌤 낮': '🌤 Daytime', '🍱 점심': '🍱 Lunch', '🌇 저녁': '🌇 Evening', '🌙 밤': '🌙 Night', '🌸 봄': '🌸 Spring', '🌻 여름': '🌻 Summer', '🍂 가을': '🍂 Autumn', '⛄ 겨울': '⛄ Winter' };

  const EXACT = new Map(Object.entries({
    ...STATE, ...MODE, ...SEC, ...TYPES, ...PERIOD,
    '간편': 'Light', '표준': 'Basic', '엄격': 'Tight',
    // 창 제목·헤더
    '세션 텃밭': 'Session Farm', '🌱 세션 텃밭': '🌱 Session Farm', '오늘': 'Today',
    '🌾 오늘의 밭': "🌾 Today's Farm", '🧺 창고': '🧺 Barn', '🌱 새로 심기': '🌱 Plant new', '새로 심기': 'Plant new',
    '밭 범위': 'Range', '설정': 'Settings', '고르면 바로 적용돼요': 'Changes apply right away', '소리': 'Sound', '켜기': 'On', '끄기': 'Off', '언어': 'Language', '농부': 'Farmer', '보이기': 'Show', '숨기기': 'Hide', '울타리': 'Fence', '1시간': '1 hour', '3시간': '3 hours', '12시간': '12 hours', '24시간': '24 hours', '3일': '3 days',
    '이 시간 안에 움직인 세션만 밭에 심어요': 'Only sessions active within this time are planted',
    '🔄 새 버전 적용': '🔄 Apply update', '⏳ 다 자라면 적용': '⏳ Applies when crops finish', '서버 코드가 바뀌었어요. 눌러서 적용': 'Server code changed. Click to apply',
    '소리 켜기/끄기': 'Sound on/off',
    '🔔 알림': '🔔 Alerts', '모두 읽음': 'Mark all read', '알림을 모두 읽음으로': 'Mark all alerts as read', '눌러서 이 작물 보기': 'Click to see this crop',
    '작업이 끝나거나 답을 기다리면 여기에 쌓여요': 'Alerts pile up here when work finishes or needs your answer',
    '열매가 열렸어요': 'Ripened', '물을 기다려요': 'Needs water', '벌레가 생겼어요': 'Got a bug', '사용법 보기': 'How to use', '울타리(보안 단계) 바꾸기': 'Change fence (security level)', '연결된 AI': 'Connected AI',
    '🔌 연결: …': '🔌 AI: …', '확인 중…': 'Checking…', '🔑 로그인': '🔑 Login', '누르면 터미널에서 다시 로그인': 'Log in again in a terminal',
    '✅ 로그인됨': '✅ Logged in', '⏳ 로그인 기다리는 중…': '⏳ Waiting for login…',
    '열린 로그인 창(브라우저)에서 로그인을 마치면 바로 바뀌어요': 'Finish logging in in the browser window that opened — this updates right away',
    '✅ 로그인됐어요! 바로 쓰면 돼요': "✅ You're logged in! Ready to go",
    '⚠️ 로그인이 끝나지 않았어요. 다시 [🔑 로그인]을 눌러 주세요': "⚠️ Login didn't finish. Click [🔑 Log in] to try again",
    '⚠️ 로그인 창을 못 열었어요. 세션 텃밭을 다시 시작한 뒤 해 보세요': "⚠️ Couldn't open the login window. Restart Session Farm and try again",
    '⛔ 로그인 필요': '⛔ Login needed',
    '모든 작물에 똑같이 적용돼요 · 보내기 전에 비밀키·개인정보를 내 PC에서 검사해요 (누르면 단계 바꾸기)': 'Applies to all crops · checks for secrets and personal data on this PC before sending (click to change level)', '⛔ Claude 없음': '⛔ Claude not found', '🔑 API 키 사용': '🔑 Using API key',
    // 왼쪽: 밭·창고
    '작물 목록 펼치기': 'Show crops', '작물 목록 접기': 'Hide crops', '🌱 작물 고르기': '🌱 Pick a crop', '🧺 창고에서 고르기': '🧺 Pick from barn',
    '농부 숨기기': 'Hide farmer', '농부 보이기': 'Show farmer', '이 텃밭에 심을 작물 바꾸기': 'Change the crop for this bed', '터미널 등에서 열려 있어요': 'Open in a terminal etc.',
    '접기 ▴': 'Collapse ▴', '밭에서 내려온 세션들': 'Sessions off the farm', '대화 기록은': 'Conversation logs are deleted after',
    '일 지나면 자동 삭제돼요. 오래된 것부터 정리하세요.': 'days. Tidy up the oldest first.', '수확한 것도 보기': 'Show harvested',
    '🎉 창고가 비었어요. 다 정리했어요!': '🎉 The barn is empty. All tidy!', '🌱 아직 밭이 비었어요.': '🌱 The farm is empty.', '위쪽': 'Widen the', '를 늘리거나,': 'above, or start a new session with', '로 새 세션을 시작해 보세요.': '.',
    // 가운데
    '왼쪽 밭의 작물을 눌러 보세요.': 'Click a crop on the farm.', '작물 하나가 세션 하나예요.': 'Each crop is one session.',
    '🌱 새로 심은 작물이 자라는 중…': '🌱 New crop growing…', '🌱 새로 심은 작물': '🌱 New crop', '새로 심은 작물': 'New crop',
    '이름 바꾸기 (터미널 /resume 목록에도 반영돼요)': 'Rename (also shows in the terminal /resume list)',
    '🔌 텃밭에서 연결 중': '🔌 Connected in Farm', '💻 마지막 사용: 터미널': '💻 Last used: terminal', '🌱 마지막 사용: 텃밭': '🌱 Last used: Farm',
    '↩ 창고에서 꺼내기': '↩ Take out of barn', '🧺 수확하기 (정리 완료)': '🧺 Harvest (done)', '📌 고정 풀기': '📌 Unpin', '📌 밭에 다시 심기': '📌 Replant on farm',
    '수확하기': 'Harvest', '🌱 자라는 중… 직전 답': '🌱 Growing… previous answer', '답을 찾는 중이에요. 열매가 열리면 알려 드릴게요.': "Working on it. I'll tell you when it ripens.",
    '🛠 이 세션에서 한 일': '🛠 What this session did', '고친 파일 없음 (질문·조회만 한 세션)': 'No files changed (questions/lookups only)', '불러오는 중…': 'Loading…',
    '기록이 없어요': 'No history', '(답 없음 — 멈췄거나 자라는 중)': '(No answer — stopped or still growing)', '최신순)': 'newest first)',
    // 벌레 카드
    '🔑 로그인이 끊겼어요': '🔑 Logged out', '🚫 훅이 질문을 막았어요': '🚫 A hook blocked the question', '⚠️ 자라다가 오류로 멈췄어요': '⚠️ Stopped with an error',
    '🐛 AI 프로세스가 꺼졌어요': '🐛 The AI process stopped', '🐛 AI 프로세스가 예고 없이 끝났어요': '🐛 The AI process exited unexpectedly', '🐛 벌레가 생겼어요': '🐛 Something went wrong',
    '로그인이 끊겨서 이 질문을 못 보냈어요. [🔑 다시 로그인]을 누르면 터미널이 열리고 브라우저 로그인 창이 떠요. 로그인한 뒤 같은 질문을 다시 보내면 이어서 자라요.': "You were logged out, so this question wasn't sent. Click [🔑 Log in again] to open a terminal and a browser login. After logging in, send the same question again to continue.",
    'UserPromptSubmit 훅(보안 검사 등)이 이 질문을 모델에 보내기 전에 막았어요. 비밀키·개인정보처럼 보이는 부분을 빼거나 바꿔서 다시 보내 주세요.': 'A UserPromptSubmit hook (security check, etc.) blocked this question before it reached the model. Remove or change anything that looks like a secret or personal data and send again.',
    '세션은 살아 있어요. 아래 오류를 보고 다시 보내면 이어서 자라요.': 'The session is still alive. Check the error below and send again to continue.',
    '연결이 끊겨서 세션을 닫았어요. 다시 보내면 같은 세션을 이어서 열어요.': 'The connection dropped, so the session was closed. Send again to reopen the same session.',
    '보낸 질문': 'Question sent', '사유': 'Reason', '경고 메시지': 'Warnings', 'stderr: 남은 출력 없음': 'stderr: no output left',
    "🛡️ 회사 보안 장비가 이 질문을 막았어요": "🛡️ The company security gateway blocked this question", "🛡️ 회사 보안 장비가 이 질문을 막았어요.": "🛡️ The company security gateway blocked this question.", "Claude에게 가지 않아서 답이 없어요.": "It never reached Claude, so there's no answer.", "보안 장비의 검사기가 잠깐 응답하지 않아서 안전하게 막은 거예요. 질문 문제가 아닐 수 있으니, 잠시 뒤 그대로 다시 보내 보세요.": "The gateway's checker didn't respond for a moment, so it blocked to be safe. It may not be your question — try sending it again as is in a little while.", "개인정보(이름·메일 등)가 있다고 판단했어요. 이 질문뿐 아니라 이 대화에 앞서 들어온 파일·명령 결과 때문일 수도 있어요. 이름을 빼거나 🙈 가려서 보내 보고, 계속 막히면 새 대화로 시작해 보세요.": "It judged that there was personal data (names, emails, etc.). It may come not only from this question but also from files or command results earlier in this conversation. Try removing names or sending with 🙈 name tags; if it keeps getting blocked, start a new conversation.", "Claude에게 가지 않아서 답이 없어요. 내용을 조금 바꿔서 다시 보내 보세요.": "It never reached Claude, so there's no answer. Try changing the wording a little and send again.", "🛡️ 명령 결과가 회사 보안 장비에 통째로 가려져서, Claude는 그 내용을 못 봤어요": "🛡️ A command result was fully masked by the company security gateway, so Claude could not see it", "🛡️ 답이 오지 않았어요 · 아래는 그 전 답": "🛡️ No answer came · below is the previous answer", "(답 없음 — 보안 장비가 막음)": "(No answer — blocked by the security gateway)", "보안 장비가 보낸 원문": "Original message from the gateway", "보안 장비가 질문을 막았어요": "The security gateway blocked a question", "🛡️ 보안 검사가 남긴 메시지": "🛡️ Message from the security check", "🛡️ 보안 검사가 메시지를 남겼어요": "🛡️ The security check left a message",
    '🔑 다시 로그인': '🔑 Log in again', '📜 로그 전체 보기': '📜 Full log', '📋 로그 파일 경로 복사': '📋 Copy log file path', '✔ 확인했어요 (표시 지우기)': '✔ Got it (clear)',
    // 입력창
    '권한': 'Permission', '기본': 'Default', '💧 물 주기': '💧 Water', '⏹ 멈추기': '⏹ Stop', '🔌 닫기': '🔌 Close', '텃밭의 연결을 닫아요': "Close Farm's connection",
    '수정·실행 때마다 허용/거절을 물어봐요': 'Asks before every edit or command', '파일 수정은 바로, 명령 실행만 물어봐요': 'Edits files directly, asks only before commands',
    '아무것도 바꾸지 않고 계획만 세워요': 'Changes nothing, only plans', '묻지 않고 전부 진행해요': 'Does everything without asking',
    '이 작물이 쓸 모델 — 다음 질문부터 적용': 'Model for this crop — applies from the next question',
    '이 작물(세션)에 이어서 물어보기 — Enter 보내기, Shift+Enter 줄바꿈': 'Keep asking this crop (session) — Enter to send, Shift+Enter for a new line',
    '🔌 연결됨 · 15분 쉬면 자동으로 닫혀요': '🔌 Connected · closes after 15 idle minutes', '이전 버전': 'Older versions',
    '가장 가벼움 · 한도 적게 씀': 'Lightest · uses little quota', '가벼움 · 한도 아낌': 'Light · saves quota', '기본 · 복잡한 일': 'Standard · complex work', '가장 강력 · 한도 많이 씀': 'Most capable · uses more quota',
    // 보내기 전 검사
    '🙈 이름표로 바꿔 보내기': '🙈 Send with name tags', '그대로 보내기': 'Send as is', '✏️ 고치기': '✏️ Edit',
    // 질문함
    '끌어서 너비 조절 · 더블클릭하면 기본 크기': 'Drag to resize · double-click for default', '↔ 기본 너비로 되돌렸어요': '↔ Back to the default width',
    '🐔 농부 질문함': '🐔 Farmer Inbox', '이 작물만': 'This crop only', '고른 작물의 질문만 보기': "Only the selected crop's questions", '농부 질문함 열기': 'Open Farmer Inbox', '닫기': 'Close',
    '🔧 허락': '🔧 Permission', '❓ 질문': '❓ Question', '📋 계획': '📋 Plan', '❓ 질문이 있어요': '❓ A question for you', '📋 계획을 확인해 주세요': '📋 Please review the plan',
    '✅ 허용': '✅ Allow', '🚫 거절': '🚫 Deny', '❌ 거절': '❌ Deny', '✅ 이대로 진행': '✅ Go ahead', '✏️ 더 다듬기': '✏️ Refine more',
    '거절 이유나 대신 할 일 (선택)': 'Reason, or what to do instead (optional)', '🐔 질문함에서 답을 기다려요': '🐔 Waiting for your answer in the inbox', '✅ 답하기': '✅ Answer', '건너뛰기': 'Skip', '계획 보기': 'View plan', '자세히 보기': 'Details',
    '직접 입력 (선택)': 'Type your own (optional)', '고칠 점 (선택)': 'What to change (optional)', '거절 이유 (선택)': 'Reason for denying (optional)',
    '− 바꾸기 전': '− Before', '+ 바꾼 후': '+ After', '+ 새로 쓸 내용': '+ New content',
    '🧑‍🌾 농부가 물어볼 게 생기면': '🧑‍🌾 When the farmer has a question,', '여기에 쌓여요.': 'it piles up here.', '다른 작물 돌보면서 틈틈이 답하면 돼요.': 'Answer whenever you can while tending other crops.',
    '이 작물은 조용해요.': 'This crop is quiet.',
    // 사용량
    '📊 사용량': '📊 Usage', '지금 새로 확인': 'Check now', '오늘 쓴 토큰 없음': 'No tokens used today', '한도 확인 중…': 'Checking limits…',
    '플랜 한도 정보가 없어요 (API 키 사용이거나 지원 안 하는 계정)': 'No plan limit info (API key or unsupported account)', '작물을 고르면 그 세션의 모델이 보여요': "Pick a crop to see its session's model",
    // 새로 심기
    '새 세션을 시작해요. 같은 폴더면 같은 텃밭 칸에 자라요': 'Start a new session. Sessions from the same folder grow in the same bed',
    '작업 폴더': 'Working folder', '📂 다른 폴더…': '📂 Other folder…', '목록에 없는 폴더를 고르기': "Pick a folder that isn't listed", '📂 고르는 중…': '📂 Picking…',
    '모델': 'Model', '첫 부탁': 'First request', '무엇을 할까요?': 'What should I do?', '🌱 심기': '🌱 Plant', '취소': 'Cancel', '저장': 'Save',
    // 울타리
    '울타리 (보안 단계)': 'Fence (security level)', '질문을 보내기 전에 무엇을 검사할지 골라요. 검사는 이 PC 안에서만 해요': 'Choose what to check before sending. Checks run only on this PC',
    '울타리 — 모든 작물에 똑같이 적용돼요 (누르면 단계 바꾸기)': 'Fence — applies to all crops alike (click to change level)',
    '외부 스캐너 실행 파일 경로 (엄격 · 선택)': 'External scanner executable path (Tight · optional)',
    '예: C:\\tools\\gitleaks.exe — 비워 두면 내장 규칙만 써요': 'e.g. C:\\tools\\gitleaks.exe — leave empty to use built-in rules only',
    '로그 파일에 질문 내용 앞부분 남기기 (문제가 생겼을 때 원인 찾기용 · 기본은 안 남김)': 'Keep the start of each question in log files (for troubleshooting · off by default)',
    // ❓ 사용법 머리
    '세션 텃밭 사용법': 'How to use Session Farm', 'AI 작업 세션을 텃밭처럼 한눈에 보고, 여기서 바로 이어서 부탁해요': 'See your AI work sessions at a glance like a farm, and keep asking right here',
    // 토스트·알림
    '📋 복사했어요': '📋 Copied', '복사 실패': 'Copy failed', '아직 자라는 중이라 수확할 수 없어요': "It's still growing, so it can't be harvested yet", '🧺 수확해서 창고에 넣었어요': '🧺 Harvested into the barn',
    '이름을 못 바꿨어요': "Couldn't rename", '선택지를 골라 주세요': 'Please pick an option', '⚠️ 이미 끝난 질문이에요': '⚠️ That question is already finished',
    '첫 부탁을 적어 주세요': 'Please write your first request', '✓ 복사됨': '✓ Copied', '로그인돼 있어요 · 누르면 다시 로그인': 'Logged in · click to log in again', '로그인 확인 중…': 'Checking login…', '로그인이 필요해요 · 누르면 로그인': 'Login needed · click to log in', 'Claude 실행 파일을 찾지 못했어요': "Couldn't find the Claude executable", 'API 키 사용': 'Using an API key', '🔄 다시 시작하는 중…': '🔄 Restarting…',
    '이미 끝난 질문이에요': 'That question is already finished', '보내지 못했어요': "Couldn't send", '이름표로 바꾸지 못했어요. 직접 고쳐 주세요': "Couldn't replace with name tags. Please edit it yourself",
    '비밀키나 개인정보처럼 보이는 게 있어요. 확인해 주세요': 'Something looks like a secret or personal data. Please check', '폴더 선택 창을 띄우지 못했어요': "Couldn't open the folder picker",
    '저장하지 못했어요': "Couldn't save", '자라다가 멈췄어요': 'Stopped while growing', '훅이 질문을 막았어요': 'A hook blocked the question', '심지 못했어요': "Couldn't plant", '🌱 새 작물을 심었어요': '🌱 Planted a new crop',
    '📂 폴더 선택 창이 이미 열려 있어요 (다른 창 뒤에 있을 수 있어요)': '📂 The folder picker is already open (it may be behind another window)', '📂 폴더 선택 창을 띄우지 못했어요': "📂 Couldn't open the folder picker",
    '모델을 못 바꿨어요': "Couldn't change the model", '저장하지 못했어요': "Couldn't save", '권한을 못 바꿨어요': "Couldn't change permission",
    '⚠️ 바꿔 보내지 못했어요. 직접 고쳐 주세요': "⚠️ Couldn't replace them. Please edit it yourself", '↩ 막힌 질문을 입력창에 되돌려 놨어요. 고쳐서 다시 보내 주세요': '↩ The blocked question is back in the input. Edit and send again',
    '⚠️ 비밀키나 개인정보처럼 보이는 게 있어요. 확인해 주세요': '⚠️ Something looks like a secret or personal data. Please check', '다른 곳에 열려 있는 세션이에요': 'This session is open somewhere else', '보내기 실패': 'Send failed',
    '📊 사용량을 새로 확인하는 중…': '📊 Checking usage…', '🔑 로그인이 필요해요. 오른쪽 위 [🔑 로그인]을 눌러 주세요.': '🔑 Please log in with [🔑 Login] at the top right.',
    '🔑 로그인 터미널을 열었어요. 로그인이 끝나면 저절로 바뀌어요': '🔑 Opened a login terminal. This updates by itself after you log in', '⚠️ 터미널을 못 열었어요. 터미널에서 claude auth login 으로 직접 로그인해 주세요': "⚠️ Couldn't open a terminal. Run claude auth login in a terminal yourself",
    '🔌 텃밭 서버와 연결이 끊겼어요. 다시 연결하는 중…': '🔌 Lost connection to the Farm server. Reconnecting…', '🔌 다시 연결됐어요': '🔌 Reconnected', '⏳ 켜는 중…': '⏳ Starting…', '🔌 다시 켜기': '🔌 Start again',
    '🔌 텃밭 서버가 꺼져 있어요.': '🔌 The Farm server is off.',
    // 서버가 보내는 문구
    '세션을 찾을 수 없어요.': "Couldn't find the session.", '이름이 비었어요.': 'The name is empty.', '질문이 비었어요.': 'The question is empty.',
    '텃밭 화면에서 온 요청이 아니라서 막았어요. 창을 새로고침(F5)해 주세요.': 'Blocked because the request did not come from the Farm page. Please refresh (F5).',
    // 농부·하늘
    '질문함에 물어볼 게 있어요!': 'Questions in the inbox!', '앗, 벌레가!': 'Uh-oh, a bug!', '열매가 열렸어요!': 'Fruit is ripe!', '물 주는 중…': 'Watering…', '다음 일 기다리는 중': 'Waiting for the next job', '꾸벅꾸벅…': 'Dozing…',
    '열매가 열렸어요! 🍅': 'Fruit is ripe! 🍅', '오늘도 풍년이에요 🌾': 'A bumper crop today 🌾', '수확할 준비 됐어요 🧺': 'Ready to harvest 🧺',
    '앗, 벌레가! 🐛 작물을 눌러 이유를 보세요': 'Uh-oh, a bug! 🐛 Click the crop to see why', '으악 밭에 문제가! 🐛': 'Yikes, trouble in the field! 🐛',
    '물 주는 중이에요 💧': 'Watering 💧', '쑥쑥 자라라~ 🌱': 'Grow, grow~ 🌱', '거름 주는 중이에요 🌾': 'Adding compost 🌾', '잡초 뽑는 중이에요 🌿': 'Pulling weeds 🌿', 'AI 농부가 열심히 생각 중이에요 🤔': 'The AI farmer is thinking hard 🤔',
    '다음 작물 기다리는 중이에요 🌱': 'Waiting for the next crop 🌱', '밭 둘러보는 중이에요 👀': 'Looking around the farm 👀', '언제든 새로 심어요! 🌱': 'Plant something new anytime! 🌱',
    '쿨… 쿨… 😴': 'Zzz… 😴', '음냐… 새로 심을 거 있으면 깨워 주세요… 😴': 'Mmm… wake me if you plant something… 😴', '허수아비랑 교대했어요… 😴': 'The scarecrow took over my shift… 😴',
    '질문함 확인해 주세요! 🐔': 'Check the inbox! 🐔', '어서 오세요! 🌱': 'Welcome! 🌱', '다시 왔어요! 🧑‍🌾': "I'm back! 🧑‍🌾",
    '새벽 농사시네요… 🌙 무리하지 마세요': "Farming at dawn… 🌙 Don't overdo it", '닭도 아직 자요 🐔💤': 'Even the chickens are asleep 🐔💤',
    '좋은 아침이에요! ☀️ 밭에 이슬이 맺혔어요': 'Good morning! ☀️ Dew on the field', '오늘도 쑥쑥 키워 봐요 🌱': "Let's grow lots today 🌱",
    '햇볕 좋다~ 작물들이 신났어요 🌤': 'Lovely sunshine~ the crops are happy 🌤', '물 줄 작물 없나 둘러보는 중이에요 👀': 'Checking if any crop needs water 👀',
    '점심시간이에요! 새참 드세요 🍱': 'Lunchtime! Grab a bite 🍱', '밥은 드시고 하세요~ 🍚': "Don't skip your meal~ 🍚",
    '노을 예쁘다… 오늘도 수고 많으셨어요 🌇': 'Pretty sunset… great work today 🌇', '해 지기 전에 수확할 거 있나요? 🧺': 'Anything to harvest before sunset? 🧺',
    '야근이세요? ☕ 무리하지 마세요': "Working late? ☕ Don't overdo it", '밤이 깊었어요… 내일 키워도 괜찮아요 🌙': "It's late… tomorrow is fine too 🌙",
    '메리 크리스마스! 🎄': 'Merry Christmas! 🎄', '산타도 텃밭 하나 갖고 싶대요 🎅': 'Even Santa wants a farm 🎅', '눈 덮인 밭도 예쁘죠? ❄️': 'Snowy fields are pretty too ❄️',
    '새해 복 많이 받으세요! 🎍': 'Happy New Year! 🎍', '올해도 풍년 들게 해 봐요 🌾': "Let's make it a bumper year 🌾", '해피 뉴 이어! 🎆': 'Happy New Year! 🎆',
    '해피 할로윈! 🎃': 'Happy Halloween! 🎃', '오늘은 호박이 주인공이에요 🎃': 'Pumpkins are the stars today 🎃',
    '해피 발렌타인데이! 💝': "Happy Valentine's Day! 💝", '오늘은 딸기가 제철이에요 🍓❤️': 'Strawberries are in season today 🍓❤️',
    '해피 화이트데이! 🍭': 'Happy White Day! 🍭', '사탕 하나 드릴까요? 🍬': 'Want a candy? 🍬',
    '오늘부터 텃밭 말고 양식장 합니다… 농담이에요 🤪': "From today we're a fish farm… just kidding 🤪", '농부 그만둡니다! …는 거짓말 🤪': "I quit farming! …not 🤪",
    '불금이에요! 🔥 오늘은 일찍 퇴근해요': "It's Friday! 🔥 Leave early today", '금요일 오후엔 밭일도 쉬엄쉬엄 🍺': 'Take it easy on Friday afternoons 🍺',
    '월요일이네요… 커피부터 한잔 ☕': "It's Monday… coffee first ☕", '월요병엔 새싹 구경이 약이에요 🌱': 'Sprouts cure the Monday blues 🌱',
  }));

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DAYS = { 일: 'Sun', 월: 'Mon', 화: 'Tue', 수: 'Wed', 목: 'Thu', 금: 'Fri', 토: 'Sat' };
  const alt = o => Object.keys(o).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const STATE_RE = new RegExp(alt(STATE), 'g'), MODE_RE = new RegExp(alt(MODE), 'g'), HOLI_RE = new RegExp(alt(HOLI), 'g'), PERIOD_RE = new RegExp(alt(PERIOD), 'g'), TYPES_RE = new RegExp(alt(TYPES), 'g');
  const ago = [[/(\d+)분 전/g, '$1m ago'], [/(\d+)시간 전/g, '$1h ago'], [/(\d+)일 전/g, '$1d ago'], [/^방금$/, 'just now'], [/ 방금$/, ' just now']];
  const RULES = [
    [/^\((\d+)\) 세션 텃밭$/, '($1) Session Farm'],
    [/(\d{4})\. (\d+)\. (\d+)\. (오전|오후) (\d+):(\d+)(:\d+)?/g, (_, y, mo, d, ap, h, mi) => `${mo}/${d}/${y} ${h}:${mi} ${ap === '오전' ? 'AM' : 'PM'}`],
    [/^(.+) \(누르면 한마디\)$/, (_, a) => `${EXACT.get(a) || a} (click to chat)`],
    // 날짜 칠판·기념일
    [/(\d+)월 (\d+)일 \((.)\)/g, (_, m, d, w) => `${MONTHS[m - 1]} ${d} (${DAYS[w] || w})`],
    [/오늘은 (.+)!/g, (_, n) => `Today is ${HOLI[n] || n}!`],
    [/다가오는 날/g, 'Coming up'], [/· 오늘!/g, '· Today!'],
    [HOLI_RE, m => HOLI[m]], [PERIOD_RE, m => PERIOD[m]],
    // 밭
    [/^텃밭 (\d+)칸 · 작물 (\d+)그루(?: · 최근 (.+))?$/, (_, b, c, r) => `${b} bed${b === '1' ? '' : 's'} · ${c} crop${c === '1' ? '' : 's'}${r ? ' · last ' + ({ '1시간': '1h', '3시간': '3h', '12시간': '12h', '24시간': '24h', '3일': '3d' }[r] || r) : ''}`], [/^1그루$/, '1 crop'], [/^(\d+)그루$/, '$1 crops'], [/^\+(\d+)그루 더 보기 ▾$/, '+$1 more ▾'],
    [/^전체 (\d+)$/, 'All $1'], [/^(\d+)번$/, '#$1'],
    [/^(.+) 이 텃밭엔 이제 (토마토|당근|옥수수|딸기|가지)[을를] 심어요$/, (_, e, c) => `${e} This bed now grows ${CROP[c]}`],
    [/ 텃밭 · (\d+)번$/, ' bed · #$1'], [/ 텃밭$/, ' bed'],
    [/^🕐 심은 날 /, '🕐 Planted '], [/^⏱ 마지막 활동 /, '⏱ Last active '], [/^🗓 자동삭제 D-/, '🗓 Auto-delete D-'],
    [/^💻 지금 (.+)에서 열림( \(작업 중\))?$/, (_, w, b) => `💻 Open in ${w} now${b ? ' (working)' : ''}`],
    [/^🧺 (.+)에 수확했는데, 그 뒤에 다시 대화해서 밭에 돌아왔어요\. 끝났으면 한 번 더 $/, '🧺 Harvested at $1, but it came back after more conversation. If it is done, click '],
    [/^를 눌러 주세요\.$/, ' again.'],
    [/^🧾 마지막 부탁 \(내 질문\) · /, '🧾 Last request (my question) · '], [/^🧑‍🌾 농부의 답 · /, "🧑‍🌾 Farmer's answer · "],
    [/^커밋 (\d+)회$/, (_, c) => `${c} commit${c === '1' ? '' : 's'}`], [/^📜 이전 대화 \($/, '📜 Earlier conversation ('], [/^개 · 최신순\)$/, ' · newest first)'],
    [/^🔧 이 답에서 사용한 도구 (\d+)개/, '🔧 Tools used for this answer: $1'], [/^🔧 지금까지 사용한 도구 (\d+)개/, '🔧 Tools used so far: $1'], [/^🔧 사용한 도구 (\d+)개$/, '🔧 Tools used: $1'],
    [/ · 💬 중간 메모 (\d+)개/, ' · 💬 Notes: $1'],
    // 벌레 카드
    [/^🎚 권한 /, '🎚 Permission '], [/^👉 직전 동작: 권한 바꾸기 /, '👉 Last action: change permission '], [/^👉 직전 동작: 질문 보내기 /, '👉 Last action: send question '],
    [/^마지막 결과 · /, 'Last result · '], [/^stderr 마지막 (\d+)줄$/, 'stderr last $1 lines'],
    // 입력창·잠금
    [/^💻 이 세션은 지금 $/, '💻 This session is open in '],
    [/^에 열려 있어요( \(작업 중\))?\. (.+?)[을를] 닫으면 여기서 바로 이어서 할 수 있어요\.$/, (_, b, w) => `${b ? ' (working)' : ''}. Close ${w} to continue here.`],
    [/^정책상 못 써요 — /, 'Blocked by policy — '], [/ \(정책상 금지\)$/, ' (blocked by policy)'],
    [/^⛔ 정책상 '전부 허용'은 못 써요 — /, "⛔ 'Allow all' is blocked by policy — "],
    [/^보안 · (간편|표준|엄격)$/, (_, l) => 'Security · ' + ({ 간편: 'Light', 표준: 'Basic', 엄격: 'Tight' })[l]],
    [/^울타리 · (간편|표준|엄격)$/, (_, l) => 'Fence · ' + ({ 간편: 'Light', 표준: 'Basic', 엄격: 'Tight' })[l]],
    [/^권한: (.+?)( — 묻지 않고 진행해요)?$/, (_, m, b) => `Permission: ${MODE[m] || m}${b ? ' — proceeds without asking' : ''}`],
    [/^기본 \((.+)\)$/, 'Default ($1)'],
    [/^🧠 이 작물은 이제 (.+)로 키워요$/, '🧠 This crop now uses $1'], [/^🧠 다음 질문부터 (.+)로 키워요$/, '🧠 Uses $1 from the next question'],
    [/^울타리를 (.+)\(으\)로 바꿨어요$/, (_, l) => `Fence set to ${SEC[l] || l}`],
    [/^⚠️ 보내기 전에 확인해 주세요 — (.+)처럼 보이는 게 (\d+)개 있어요$/, (_, k, n) => `⚠️ Please check before sending — ${n} item(s) look like ${k.replace(TYPES_RE, m => TYPES[m])}`],
    // 질문함
    [/^(🔧 )?(.+) 실행해도 될까요\?$/, '$1May I run $2?'],
    [/^다른 작물에 질문 (\d+)개가 있어요\.$/, 'Other crops have $1 question(s).'],
    [/^(?:🐔 질문 ([0-9]+)개)?(?: · )?(?:🔔 새 알림 ([0-9]+)개)? — 열기$/, (_, q, n) => [q && `🐔 ${q} question(s)`, n && `🔔 ${n} new alert(s)`].filter(Boolean).join(' · ') + ' — open'],
    [/^보내지 못해서 질문을 입력창에 되돌려 놨어요 — (.+)$/, (_, w) => "Couldn't send, so your question is back in the input box — " + w.replace('회사 보안 장비가 막았어요 (작물을 눌러 자세히 보기)', 'blocked by the company security gateway (click the crop for details)').replace('고쳐서 다시 보내 주세요', 'edit it and send again').replace(/^훅이 질문을 막았어요/, 'A hook blocked it').replace(/^자라다가 멈췄어요/, 'Stopped while growing').replace(/^벌레가 생겼어요/, 'Got a bug')],
    [/^🐔 (?:(\d+)번 )?\[(.+)\] 질문함에 물어볼 게 생겼어요$/, (_, n, t) => `🐔 ${n ? '#' + n + ' ' : ''}[${t}] has a question in the inbox`],
    [/^\((\d+)\) 세션 텃밭$/, '($1) Session Farm'],
    // 알림
    [/^🍅 \[(.+)\] 열매가 열렸어요!$/, '🍅 [$1] is ripe!'], [/^🍅 열매가 열렸어요 · /, '🍅 Ripe · '], [/^작물을 눌러 답을 확인하세요$/, 'Click the crop to see the answer'],
    [/^💧 \[(.+)\] 물을 기다려요 \(내 답 기다림\)$/, '💧 [$1] needs water (waiting for you)'], [/^💧 물을 기다려요 · /, '💧 Needs water · '], [/^농부 질문함에서 답해 주세요$/, 'Answer in the Farmer Inbox'],
    [/^🐛 \[(.+)\] 벌레가 생겼어요 — 작물을 누르면 이유가 보여요$/, '🐛 [$1] has a bug — click the crop to see why'], [/^🐛 벌레가 생겼어요 · /, '🐛 Bug · '],
    [/^🐛 세션에 벌레가 생겼어요: (.*) — 작물을 누르면 이유가 보여요$/, '🐛 Session bug: $1 — click the crop to see why'],
    [/^🚫 훅이 질문을 막았어요: (.*) — 작물을 누르면 자세히 보여요$/, '🚫 A hook blocked the question: $1 — click the crop for details'],
    [/^⚠️ 자라다가 멈췄어요: (.*) — 작물을 누르면 자세히 보여요$/, '⚠️ Stopped: $1 — click the crop for details'],
    [/^🛡️ 명령 결과 (\d+)개가 회사 보안 장비에 통째로 가려져서, Claude는 그 내용을 못 보고 답했어요\.$/, '🛡️ $1 command result(s) were fully masked by the company security gateway, so Claude answered without seeing them.'],
    [/^🌱 지금 자라는 중 · /, '🌱 Growing now · '], [/^🐔 질문함에서 답을 기다려요$/, '🐔 Waiting for your answer in the inbox'],
    [/자라는 중인 작물이 (\d+)개 있어요\. 끝난 뒤에 적용돼요\./, '$1 crop(s) still growing. Applies when they finish.'],
    [/^서버 코드가 바뀌었어요\. 눌러서 적용 \(연결된 세션은 다음에 보내면 이어서 열려요\)$/, 'Server code changed. Click to apply (connected sessions reopen on your next message)'],
    // 농부
    [/^질문함에 물어볼 게 (\d+)개 있어요! 🐔$/, '$1 question(s) in the inbox! 🐔'], [/^벌레 먹은 작물이 (\d+)그루 있어요\. 확인해 주세요 🐛$/, '$1 crop(s) have bugs. Please check 🐛'],
    [/ \(누르면 한마디\)$/, ' (click to chat)'],
    // 사용량
    [/^(\d+)시간 한도$/, '$1-hour limit'], [/^7일 한도$/, '7-day limit'], [/^7일 (Opus|Sonnet) 한도$/, '7-day $1 limit'], [/^(.+) 한도$/, '$1 limit'],
    [/(\d+)% 사용, (\d+)% 남음/, '$1% used, $2% left'],
    [/(\d+)시간 한도:/g, '$1-hour limit:'], [/7일 (Opus|Sonnet) 한도:/g, '7-day $1 limit:'], [/7일 한도:/g, '7-day limit:'], [/ 한도:/g, ' limit:'],
    [/ — (가장 가벼움 · 한도 적게 씀|가벼움 · 한도 아낌|기본 · 복잡한 일|가장 강력 · 한도 많이 씀)$/, (_, d) => ' — ' + EXACT.get(d)], [/^(\d+)% 남음$/, '$1% left'],
    [/^내일 (.+) 초기화$/, 'resets tomorrow $1'], [/^(.+) 초기화$/, 'resets $1'], [/^(.+) 플랜$/, '$1 plan'],
    [/^오늘 쓴 토큰 · 세션 (\d+)개 \(터미널 포함\)$/, 'Tokens today · $1 sessions (incl. terminal)'],
    [/^입력 (.+) · 출력 (.+)$/, 'In $1 · Out $2'], [/^캐시 재사용 /, 'Cache reuse '], [/ 이 작물:$/, ' This crop:'], [/· 누적 출력 /, '· total output '],
    [/^한도를 못 읽었어요: /, "Couldn't read limits: "],
    // 연결·로그인
    [/^🔌 연결: /, '🔌 AI: '], [/^연결할 AI: /, 'AI to connect: '], [/ \(준비 중\)/g, ' (coming soon)'],
    [/^🔑 (.*) 로그인$/, '🔑 Log in'], [/^인증 실패: /, 'Auth failed: '], [/^로그인 방식: /, 'Login method: '],
    [/^이름을 못 바꿨어요: /, "Couldn't rename: "], [/^그 경로에 스캐너 파일이 없어요: /, 'No scanner file at that path: '],
    [MODE_RE, m => MODE[m]], [STATE_RE, m => STATE[m]],
    [/^(\d+)\. (.+) — /, '$1. $2 — '],
    [/김가남/g, 'Ganam Kim'], [/ · made by /, ' · made by '],
  ];

  // 사용자 글(세션 제목·질문·답·코드·폴더 이름)이 들어가는 곳 — RULES는 여기서 안 쓴다
  const USER = '.bubble, .answer, .d-title, .row .t, .row .p, .news-item .nt, .ct-t, .sign .name, .icard-title, .perm-summary, .perm-code, .tool-line, .notes, .turn .q, pre, code, .secret-list, textarea, input, select#newCwd, .files';

  function tr(s, user) {
    if (!s || !/[가-힣]/.test(s)) return s;
    const t = s.trim();
    const ex = EXACT.get(t);
    if (ex != null) return s.replace(t, ex);
    if (user) return s;
    let r = t;
    for (const [re, to] of [...ago, ...RULES]) { re.lastIndex = 0; if (re.test(r)) { re.lastIndex = 0; r = r.replace(re, to); } }
    return r === t ? s : s.replace(t, r);
  }
  const ATTRS = ['title', 'placeholder', 'label'];
  const inUser = el => !!(el && el.closest && el.closest(USER));
  function doText(n) {
    const p = n.parentElement;
    if (!p || p.closest('script, style, [data-no-tr]')) return;
    // 목록 줄의 "프로젝트 · 3분 전"은 시간 부분만
    if (p.matches('.row .p')) { const v = n.nodeValue.replace(/ · (\d+)분 전$/, ' · $1m ago').replace(/ · (\d+)시간 전$/, ' · $1h ago').replace(/ · (\d+)일 전$/, ' · $1d ago').replace(/ · 방금$/, ' · just now'); if (v !== n.nodeValue) n.nodeValue = v; return; }
    const v = tr(n.nodeValue, inUser(p));
    if (v !== n.nodeValue) n.nodeValue = v;
  }
  function doEl(el) {
    if (el.closest?.('[data-no-tr]')) return;
    for (const a of ATTRS) if (el.hasAttribute && el.hasAttribute(a)) {
      const v = tr(el.getAttribute(a), false);
      if (v !== el.getAttribute(a)) el.setAttribute(a, v);
    }
  }
  function walk(root) {
    if (root.nodeType === 3) return doText(root);
    if (root.nodeType !== 1) return;
    applyBlocks(root);
    doEl(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let n; while ((n = w.nextNode())) n.nodeType === 3 ? doText(n) : doEl(n);
  }

  // 안내문 블록 (태그가 섞여 조각 번역이 어색한 곳)
  const BLOCKS = {
    '.help-grid': `
      <div class="help-card"><h4>🌱 Crop = session, bed = folder</h4>
        <p>Recent sessions grow as crops. Sessions from the same working folder gather in the same bed. Click the crop icon on a bed's sign to change its crop.</p>
        <p class="help-dots"><span>🌱 Growing</span><span>💧 Needs water <small>(waiting for you)</small></span><span>✨ Just ripened</span><span>🧺 Ready to harvest</span><span>🐛 Bug <small>(stopped/error)</small></span></p></div>
      <div class="help-card"><h4>💧 Keep asking</h4>
        <p>Click a crop, type in the box at the bottom and press <b>💧 Water</b>. <b>Enter</b> to send, <b>Shift+Enter</b> for a new line.</p>
        <p>Pick a 🧠 model per crop. Light requests, light model!</p></div>
      <div class="help-card"><h4>🚦 4 permission modes</h4>
        <p><b>Ask each time</b> asks before every edit or command<br><b>Auto-edit</b> edits files directly, asks only before commands<br><b>Plan only</b> changes nothing, just plans<br><b>Allow all</b> does everything without asking (careful!)</p></div>
      <div class="help-card"><h4>🐔 Farmer Inbox</h4>
        <p>When the AI asks "May I do this?", a card piles up in the inbox on the right. Click <b>Allow / Deny</b>.</p>
        <p>Until you answer, that crop keeps waiting.</p></div>
      <div class="help-card"><h4>Fence (security level)</h4>
        <p>Before sending, secrets and personal data are checked on this PC. Click the <b>fence sign</b> in the sky strip above the farm (or the badge in 🌱 New planting) to choose <b>Light / Basic / Tight</b>. It applies to all crops.</p>
        <p>Names and emails can be sent as name tags like <b>[Name1]</b>, and are shown as the originals on screen.</p></div>
      <div class="help-card"><h4>💡 Good to know</h4>
        <p>· Make the window half-width for <b>work mode</b> (answer + input first)<br>· <b>🧺 Harvest</b> finished sessions into the barn<br>· Sessions open in a terminal show 💻 and are locked here<br>· Uses the AI account you are logged in with</p></div>`,
    '.help-foot': 'More details are in <b>README.en.md</b> in the app folder. Open this guide again anytime with <b>❓</b> at the top right.',
    '.levels': `
      <label class="level"><input type="radio" name="secLevel" value="light"><div><b>🌱 Light</b><span>Checks only secrets (API keys, tokens, private keys, password values). Warns but lets you send as is.</span></div></label>
      <label class="level"><input type="radio" name="secLevel" value="basic"><div><b>🌿 Basic <small>default</small></b><span>+ personal data (email, phone, ID numbers, cards, accounts) and person names. Recommends <b>sending with name tags</b>. Sending as is is also allowed.</span></div></label>
      <label class="level"><input type="radio" name="secLevel" value="tight"><div><b>🌳 Tight</b><span>Basic + an external secret scanner (gitleaks, etc.). If anything is found, <b>sending as is is blocked</b>. Question text is never written to logs.</span></div></label>`,
    '.secret-sub': 'Sending with name tags replaces names, emails, etc. with tags like <code>[Name1]</code>; answers show the original values on the Farm screen. Secrets are removed as <code>[removed secret]</code>.',
    '.relaunch-tip': 'The first time, your browser asks "Open?" → Open. If that fails, click the <b>Session Farm</b> icon on your desktop (no new window opens).',
    '.farm-empty-plant': '🌱 The farm is empty.<br>Widen the <b>Range</b> at the top, or start a new session with <b>🌱 Plant new</b>.',
  };
  function applyBlocks(root) {
    for (const [sel, html] of Object.entries(BLOCKS)) {
      const els = root.matches?.(sel) ? [root] : [...(root.querySelectorAll?.(sel) || [])];
      for (const el of els) if (!el.dataset.en) {
        // 라디오 선택 상태는 지킨다
        const checked = el.querySelector?.('input:checked')?.value;
        el.innerHTML = html; el.dataset.en = '1';
        if (checked) { const i = el.querySelector(`input[value="${checked}"]`); if (i) i.checked = true; }
      }
    }
  }

  // 화면에 새로 그려지는 것도 계속 바꾼다 (영어 결과엔 한글이 거의 없어서 무한 반복 안 됨)
  const mo = new MutationObserver(list => {
    for (const m of list) {
      if (m.type === 'characterData') doText(m.target);
      else if (m.type === 'attributes') doEl(m.target);
      else for (const n of m.addedNodes) walk(n);
    }
  });
  mo.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  document.addEventListener('DOMContentLoaded', () => walk(document.documentElement));

  // 확인 창
  const LONG = {
    '로그인 창을 열까요?': 'Open the login window?\nLog in to your Claude account in the browser, and Farm updates the moment you finish.',
    'Claude 실행 파일을 찾지 못했어요.': "Couldn't find the Claude executable.\nSession Farm seems incompletely installed. Please run the installer again.",
    '서버를 새 버전으로 다시 시작할까요?': 'Restart the server with the new version?\nSessions connected to Farm will briefly disconnect and reopen when you send the next question.',
  };
  const trLong = m => { for (const [k, v] of Object.entries(LONG)) if (String(m).startsWith(k)) return v; return tr(String(m), false); };
  const oc = window.confirm.bind(window), oa = window.alert.bind(window);
  window.confirm = m => oc(trLong(m));
  window.alert = m => oa(trLong(m));
  window.FarmLang.tr = s => tr(s, false);
})();
