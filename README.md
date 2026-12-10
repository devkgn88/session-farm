<div align="center">

<img src="docs/icon.png" width="96" alt="세션 텃밭 아이콘">

# 세션 텃밭 (Session Farm)

**AI 코딩 세션을 픽셀 텃밭으로 한눈에 보고, 거기서 바로 이어서 일을 시켜요 🌱**

![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4?logo=windows&logoColor=white)
![Claude](https://img.shields.io/badge/for-Claude%20Code-D97757)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

[**⬇️ 다운로드**](../../releases/latest) · [사용법](#-설치--3단계면-끝) · [English](docs/README.en.md)

<img src="docs/farm.png?v=0.1.2" alt="세션 텃밭 화면" width="900">

<sub>Anthropic의 공식 제품이 아니에요 · 내 Claude 계정으로 쓰는 개인 앱이에요</sub>

</div>

---

## ✨ 이런 앱이에요

| 기능 | 설명 |
|---|---|
| 🌾 **텃밭 한 칸 = 프로젝트 폴더** | 같은 폴더에서 시작한 세션은 같은 칸에 나란히 자라요 |
| 🍅 **작물 하나 = 세션** | 작물 모양만 봐도 지금 어떤 상태인지 보여요 |
| 💧 **바로 이어서 부탁** | 질문하기 · 권한 허락하기 · 새 세션 심기까지 앱 안에서 |
| **울타리 (보안 단계)** | 보내기 전에 비밀키·개인정보를 내 PC 안에서 검사해요 |

## 🌱 작물 상태

| 모양 | 뜻 |
|---|---|
| 🌱 **자라는 중** | AI가 일하는 중이에요 |
| 💧 **물 주세요** | 내 답을 기다려요 (잎이 축 처지고 땅이 갈라져요) |
| ✨ **방금 열림** | 새 답이 왔어요 |
| 🧺 **수확 가능** | 다 끝났어요 |
| 🐛 **벌레** | 문제가 생겼어요 — 누르면 이유가 보여요 |

<details>
<summary><b>🌾 작물 도감 보기</b> — 토마토 · 당근 · 옥수수 · 딸기 · 가지</summary>
<br>

작물마다 새싹부터 모양이 달라서, 칸만 봐도 어느 프로젝트인지 알 수 있어요.

<img src="docs/crops.png" alt="작물 5종 × 상태 5가지" width="640">

</details>

## 🚀 설치 — 3단계면 끝

**1️⃣ 받기** — [Releases](../../releases/latest)에서 `SessionFarm-Setup-x.y.z.exe`

**2️⃣ 설치** — 받은 파일 실행 (관리자 권한 필요 없어요)

**3️⃣ 로그인** — 🌱 세션 텃밭을 열고 오른쪽 위 **🔑 로그인**

> 필요한 건 **Claude Code를 쓸 수 있는 Claude 계정** 하나예요. 이미 Claude Code에 로그인한 PC면 바로 써져요.

<details>
<summary>⚠️ "Windows의 PC 보호" 파란 창이 떠요</summary>
<br>

개인이 만든 무료 앱이라 코드 서명이 없어서 그래요. **추가 정보 → 실행**을 누르면 돼요.
</details>

<details>
<summary>📦 exe 대신 zip으로 설치하고 싶어요</summary>
<br>

[Node.js](https://nodejs.org) LTS를 먼저 설치하고, Releases의 zip을 풀어서 **`bin` 폴더의 `install.bat`** 을 더블클릭하세요.
</details>

<details>
<summary>🔄 새 버전으로 바꾸려면?</summary>
<br>

새 설치 파일을 그냥 실행하면 덮어써요. 설정과 기록은 그대로예요. 자라는 중인 작물이 없을 때 해 주세요 (설치하면서 텃밭 서버를 잠깐 꺼요).

🔔 새 버전 소식은 이 저장소 오른쪽 위 **Watch → Custom → Releases** 를 켜 두면 받을 수 있어요. 앱은 인터넷에 따로 묻지 않아요.
</details>

## 🧭 더 알아보기

<details>
<summary><b>반쪽 화면 작업 모드</b> — 코드 옆에 띄워 놓고 쓰기</summary>
<br>

창을 반쪽으로 줄이면 답과 입력창 위주로 바뀌어요. 지금 작물의 권한 질문은 입력창 바로 위에 떠요.

<img src="docs/work-mode.png?v=0.1.2" alt="작업 모드" width="480">

</details>

<details>
<summary><b>울타리 — 보안 단계 3가지</b></summary>
<br>

| 단계 | 검사 | 걸렸을 때 |
|---|---|---|
| 🌱 간편 | 비밀키 | 경고만 |
| 🌿 표준 (기본) | + 개인정보 · 사람 이름 | 이름표(`[이름1]`)로 바꿔 보내기 추천 |
| 🌳 엄격 | + 외부 스캐너(gitleaks 등) | 그대로 보내기 막음 |

검사는 전부 **내 PC 안에서만** 해요. 이름표로 바꿔 보내도 화면에는 원래 이름이 보여요. 이름표와 원래 값의 짝은 앱 폴더의 `aliases.json`에만 저장되고 밖으로 나가지 않아요 (지우면 지난 답의 이름표는 원래 값으로 안 돌아와요).

회사 보안 장비가 질문을 막거나 명령 결과를 통째로 가리면, 작물에 🛡️ 표시와 함께 이유와 할 일을 보여 줘요.

밭 위 하늘 띠의 울타리가 단계마다 모양이 달라요(간편 = 낮은 말뚝 · 표준 = 나무 울타리 · 엄격 = 높은 울타리 + 자물쇠). 울타리에 걸린 **보안 · 표준** 팻말을 누르면 바꿀 수 있고, 마우스를 올리면 단계 설명이 나와요. 모든 작물에 똑같이 적용돼요.
</details>

<details>
<summary><b>그 밖에</b></summary>
<br>

- 🌐 **한국어 / English** 전환 (오른쪽 위 ⚙️ 설정)
- 🧑‍🌾 **농부**가 밭 상태에 따라 움직이고, 누르면 한마디 해요
- ☀️ 시간대 · 계절 · 기념일마다 하늘이 바뀌어요
- 🧺 다 끝난 세션은 **수확**해서 창고로
- 💻 터미널에서 열려 있는 세션은 표시되고, 텃밭에선 잠겨요 (기록 꼬임 방지)
</details>

## 🗑 제거

- **exe로 설치** → 설정 → 앱 → 설치된 앱 → 세션 텃밭 → 제거
- **zip으로 설치** → `bin` 폴더의 `uninstall.bat` 실행 → 폴더 삭제

<sub>Claude 로그인과 대화 기록(`.claude` 폴더)은 Claude 것이라 건드리지 않아요.</sub>

## 🔒 안심하고 쓰세요

- 로그인 정보를 **받지도, 읽지도, 저장하지도** 않아요
- 서버는 **내 PC(127.0.0.1)** 에서만 열려요
- 질문 내용은 기본으로 로그에 남기지 않아요

## 🤝 같이 키우기 · 📄 라이선스

버그 제보 · 아이디어 · PR 환영해요 → [CONTRIBUTING.md](docs/CONTRIBUTING.md)

[MIT](LICENSE) — 자유롭게 쓰고 고치고 나눠도 돼요. **`LICENSE`와 만든 사람 표시(© 2026 김가남)만 남겨 주세요.**

<sub>MIT는 이 앱의 코드에만 해당해요. 설치할 때 받는 Claude Agent SDK는 이 저장소에 들어 있지 않고 [Anthropic의 약관](https://code.claude.com/docs/en/legal-and-compliance)을 따라요.</sub>

<div align="center">
<br>
made with 🌱 by 김가남
</div>
