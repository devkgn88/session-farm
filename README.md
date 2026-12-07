# 🌱 세션 텃밭 (Session Farm)

**made by 김가남** · MIT License · [English](README.en.md)

AI 코딩 도우미 세션들을 픽셀 텃밭으로 한눈에 보고, 거기서 바로 이어서 일을 시키는 내 PC 전용 앱이에요.

- 🌾 **텃밭 한 칸 = 프로젝트 폴더**, 🍅 **작물 하나 = 세션**. 같은 폴더에서 시작한 세션은 같은 칸에 나란히 자라요.
- 작물 모양으로 상태를 봐요: 🌱 자라는 중 · 💧 물 주세요(내 답 기다림) · ✨ 방금 열림 · 🧺 수확 가능 · 🐛 벌레(문제 생김)
- 앱 안에서 바로 질문하고, 권한 요청에 답하고, 새 세션을 심을 수 있어요.

> ⚠️ 이 앱은 **Anthropic의 공식 제품이 아니에요.**
> Anthropic의 공식 Claude Agent SDK로 **본인 Claude 계정**에 로그인해서 쓰는 개인 도구예요.
> 이 앱은 로그인 정보를 받거나 저장하지 않아요.

## 설치 (Windows)
1. Claude 계정이 있으면 돼요. (Claude Code를 쓸 수 있는 요금제)
2. [Releases](../../releases/latest)에서 **`SessionFarm-Setup-x.y.z.exe`** 를 받아 실행해요.
   - 처음엔 "Windows의 PC 보호" 파란 창이 뜰 수 있어요. 개인이 만든 무료 앱이라 서명이 없어서 그래요 → **추가 정보 → 실행**
   - Node.js가 없으면 설치 중에 같이 깔지 물어봐요.
3. 바탕화면·시작 메뉴의 🌱 **세션 텃밭**으로 열고, 오른쪽 위 **🔑 로그인**을 눌러 내 계정으로 로그인해요. (이미 Claude Code에 로그인한 PC면 바로 써져요)

관리자 권한 없이 내 계정 폴더(`AppData\Local\Programs\SessionFarm`)에 설치돼요. 새 버전은 새 설치 파일을 그냥 실행하면 덮어써요.

<details><summary>exe 대신 zip으로 설치하기</summary>

[Node.js](https://nodejs.org) LTS를 먼저 설치하고, Releases의 `SessionFarm-x.y.z.zip`을 풀어서 **`설치.bat`** 을 더블클릭하세요. 새 버전도 같은 방법으로 덮어쓰면 돼요.
</details>

## 제거
- exe로 설치했다면: **설정 → 앱 → 설치된 앱 → 세션 텃밭 → 제거**
- zip으로 설치했다면: 폴더의 **`제거.bat`** 실행 → 폴더 삭제

Claude 로그인과 대화 기록(`.claude` 폴더)은 Claude 것이라 건드리지 않아요.

## 같이 키우기
버그 제보·아이디어·PR 환영해요. [CONTRIBUTING.md](CONTRIBUTING.md)를 봐 주세요. 🌱

## 라이선스
[MIT](LICENSE) — 누구나 자유롭게 쓰고, 고치고, 나누고, 팔아도 돼요.
단 **`LICENSE` 파일과 만든 사람 표시(© 2026 김가남)는 꼭 남겨 주세요.** 그게 이 라이선스의 유일한 조건이에요. 🌱

MIT는 이 앱의 코드에만 해당해요. 설치할 때 함께 받는 Claude Agent SDK(`@anthropic-ai/claude-agent-sdk`)는 이 저장소에 들어 있지 않고, [Anthropic의 약관](https://code.claude.com/docs/en/legal-and-compliance)을 따라요.
