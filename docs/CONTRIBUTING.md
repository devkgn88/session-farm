# 🤝 같이 키우기 (Contributing)

버그 제보 · 아이디어 · PR 모두 환영해요 🌱
큰 변경은 **이슈로 먼저** 얘기해 주세요.

## 📜 꼭 지켜 주세요

| 규칙 | 내용 |
|---|---|
| 🔑 **로그인 정보** | 읽지도 저장하지도 않아요. 로그인은 공식 `claude auth login`에 맡겨요 |
| 🏠 **내 PC에서만** | 서버는 `127.0.0.1`에서만 열고, 질문 내용은 기본으로 로그에 남기지 않아요 |
| 🙈 **개인 정보 금지** | 실명 · 메일 · 회사 이름 · 사내 경로를 코드 · 문서 · 테스트에 넣지 않아요 (예시는 지어낸 값만) |
| 🌱 **만든 사람 표시** | `LICENSE`와 © 2026 김가남 표시는 남겨 주세요 |

## 🛠 개발할 때

```
npm install
node server/server.js     # http://127.0.0.1:7790
FARM_PORT=7791 node server/server.js   # 테스트용 포트
npm test                  # 문법 검사
node installer/build.js   # 배포 파일(exe·zip) — Inno Setup 7 필요
```

- 🗂 **폴더**: `server/` 서버 · `public/` 화면 · `providers/` AI 연결 부품 · `bin/` 설치·제거·다시시작·실행 · `installer/` 배포 파일 만들기 · `docs/` 그림과 문서
- 🔌 **다른 AI를 연결하려면** `providers/claude/`를 본떠 `providers/<이름>/`을 만들고 `providers/index.js`에 등록하면 돼요.
- 🌐 **화면에 새 문구를 넣었다면** `public/i18n.js`에 영어도 같이 넣어 주세요.

---

# 🤝 Contributing

Bug reports, ideas and PRs are welcome 🌱 Please **open an issue first** for big changes.

## 📜 Ground rules

| Rule | Details |
|---|---|
| 🔑 **Credentials** | Never read or store them. Leave login to the official `claude auth login` |
| 🏠 **Local only** | Serve on `127.0.0.1` only, and don't log prompt text by default |
| 🙈 **No personal data** | No real names, emails, company names or internal paths in code, docs or tests (use made-up examples) |
| 🌱 **Credit** | Keep `LICENSE` and the © 2026 Ganam Kim credit |

## 🛠 Development

```
npm install
node server/server.js     # http://127.0.0.1:7790
FARM_PORT=7791 node server/server.js   # test port
npm test                  # syntax check
node installer/build.js   # release files (exe, zip) — needs Inno Setup 7
```

- 🗂 **Folders**: `server/` server · `public/` UI · `providers/` AI connectors · `bin/` install, uninstall, restart, launch · `installer/` release builder · `docs/` images and docs
- 🔌 **To connect another AI**, copy the shape of `providers/claude/` into `providers/<name>/` and register it in `providers/index.js`.
- 🌐 **Added UI text?** Please add the English to `public/i18n.js` too.
