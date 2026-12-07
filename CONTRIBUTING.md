# 🤝 같이 키우기 (Contributing)

버그 제보, 아이디어, PR 모두 환영해요 🌱 큰 변경은 이슈로 먼저 얘기해 주세요.

이 약속만 지켜 주세요.
- 로그인 정보 파일은 읽지도 저장하지도 않아요. 로그인은 각자 설치한 공식 CLI에 맡겨요.
- 서버는 내 PC(`127.0.0.1`)에서만 열고, 질문 내용은 기본으로 로그에 남기지 않아요.
- 회사·개인 정보(실명·메일·사내 경로 등)는 코드·문서·테스트에 넣지 않아요. 예시는 지어낸 값만.
- `LICENSE`와 만든 사람 표시(© 2026 김가남)는 남겨 주세요.

다른 AI를 연결하고 싶다면 `providers/claude/`를 본떠 `providers/<이름>/` 폴더를 만들고 `providers/index.js`에 등록하면 돼요.

---

Bug reports, ideas and PRs are welcome 🌱 Please open an issue first for big changes.

Ground rules: never read or store login credential files (leave login to the official CLIs) · serve on `127.0.0.1` only and don't log prompt text by default · no company or personal data in code, docs or tests (use made-up examples) · keep `LICENSE` and the author credit (© 2026 Ganam Kim).

To connect another AI, copy the shape of `providers/claude/` into `providers/<name>/` and register it in `providers/index.js`.

배포 파일(설치 exe·zip) 만들기 / Build release files: `node installer/build.js` (Inno Setup 7 needed for the exe)
