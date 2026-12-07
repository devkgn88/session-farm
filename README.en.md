# 🌱 Session Farm

**made by Ganam Kim (김가남)** · MIT License · [한국어](README.md)

A local app that shows your AI coding assistant sessions as a pixel-art vegetable garden, and lets you keep working with them right from there.

- 🌾 **One garden bed = one project folder**, 🍅 **one crop = one session**. Sessions started in the same folder grow side by side in the same bed.
- Read the state from the crop: 🌱 growing · 💧 needs water (waiting for you) · ✨ just ripened · 🧺 ready to harvest · 🐛 bugs (something went wrong)
- Ask follow-up questions, answer permission requests, and plant new sessions without leaving the app.

> ⚠️ This is **not an official Anthropic product.**
> It is a personal tool that uses the official Claude Agent SDK, signed in **with your own Claude account**.
> The app never asks for, reads, or stores your login credentials.

## Install (Windows)
1. All you need is a Claude account (a plan that includes Claude Code).
2. Download **`SessionFarm-Setup-x.y.z.exe`** from [Releases](../../releases/latest) and run it.
   - Windows may show a blue "Windows protected your PC" screen because this free personal app is not code-signed → **More info → Run anyway**
   - If Node.js is missing, the installer offers to install it.
3. Open 🌱 **Session Farm** from the desktop or Start menu and click **🔑 Log in** at the top right to sign in with your account. (If this PC is already logged in to Claude Code, it just works)

It installs into your own user folder (`AppData\Local\Programs\SessionFarm`) without admin rights. To update, just run a newer installer.

<details><summary>Install from zip instead</summary>

Install [Node.js](https://nodejs.org) LTS first, unzip `SessionFarm-x.y.z.zip` from Releases and double-click **`설치.bat`** (install). Updating works the same way.
</details>

## Uninstall
- Installed with the exe: **Settings → Apps → Installed apps → Session Farm → Uninstall**
- Installed from zip: run **`제거.bat`** (uninstall) in the folder, then delete the folder

Your Claude login and session history (the `.claude` folder) belong to Claude and are not touched.

## Contributing
Bug reports, ideas and PRs are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). 🌱

## License
[MIT](LICENSE) — free to use, modify, share, and even sell.
The only condition: **keep the `LICENSE` file and the author credit (© 2026 Ganam Kim).** 🌱

The MIT license covers this app's code only. The Claude Agent SDK (`@anthropic-ai/claude-agent-sdk`) downloaded during install is not included in this repository and is governed by [Anthropic's terms](https://code.claude.com/docs/en/legal-and-compliance).
