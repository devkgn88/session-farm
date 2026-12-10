<div align="center">

<img src="icon.png" width="96" alt="Session Farm icon">

# Session Farm

**See your AI coding sessions as a pixel farm — and keep working with them right there 🌱**

![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4?logo=windows&logoColor=white)
![Claude](https://img.shields.io/badge/for-Claude%20Code-D97757)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

[**⬇️ Download**](../../../releases/latest) · [Getting started](#-install--3-steps) · [한국어](../README.md)

<img src="farm.en.png?v=0.1.2" alt="Session Farm" width="900">

<sub>Not an official Anthropic product · a personal app that runs with your own Claude account</sub>

</div>

---

## ✨ What it does

| Feature | What it means |
|---|---|
| 🌾 **One bed = one project folder** | Sessions started in the same folder grow side by side |
| 🍅 **One crop = one session** | The crop's look tells you its state at a glance |
| 💧 **Keep asking right there** | Ask, approve permissions, and plant new sessions — all in the app |
| **Fence (security levels)** | Checks for secrets and personal data on your PC before sending |

## 🌱 Crop states

| Look | Meaning |
|---|---|
| 🌱 **Growing** | The AI is working |
| 💧 **Needs water** | Waiting for your answer (drooping leaves, cracked soil) |
| ✨ **Just ripened** | A new answer arrived |
| 🧺 **Ready to harvest** | All done |
| 🐛 **Bug** | Something went wrong — click to see why |

<details>
<summary><b>🌾 Crop guide</b> — tomato · carrot · corn · strawberry · eggplant</summary>
<br>

Each crop looks different from the sprout stage, so you can tell projects apart at a glance.

<img src="crops.en.png" alt="5 crops × 5 states" width="640">

</details>

## 🚀 Install — 3 steps

**1️⃣ Download** — `SessionFarm-Setup-x.y.z.exe` from [Releases](../../../releases/latest)

**2️⃣ Install** — run it (no admin rights needed)

**3️⃣ Log in** — open 🌱 Session Farm and click **🔑 Log in** at the top right

> All you need is **a Claude account with Claude Code access**. If this PC is already logged in to Claude Code, it just works.

<details>
<summary>⚠️ A blue "Windows protected your PC" screen appears</summary>
<br>

This free personal app isn't code-signed. Click **More info → Run anyway**.
</details>

<details>
<summary>📦 I'd rather install from a zip</summary>
<br>

Install [Node.js](https://nodejs.org) LTS first, unzip the zip from Releases and double-click **`install.bat`** in the `bin` folder.
</details>

<details>
<summary>🔄 How do I update?</summary>
<br>

Just run a newer installer. Your settings and history stay as they are. Do it when no crop is growing (the installer briefly stops the farm server).

🔔 To hear about new versions, turn on **Watch → Custom → Releases** at the top right of this repository. The app itself never checks the internet for updates.
</details>

## 🧭 More

<details>
<summary><b>Half-screen work mode</b> — keep it next to your code</summary>
<br>

Make the window half-width and it switches to answer + input first. Permission questions for the current crop appear right above the input.

<img src="work-mode.en.png?v=0.1.2" alt="Work mode" width="480">

</details>

<details>
<summary><b>Fence — 3 security levels</b></summary>
<br>

| Level | Checks | When something is found |
|---|---|---|
| 🌱 Light | Secrets | Warning only |
| 🌿 Basic (default) | + personal data · person names | Suggests sending with name tags (`[Name1]`) |
| 🌳 Tight | + external scanner (gitleaks, etc.) | Blocks sending as is |

All checks run **on your PC only**. Even when sent as name tags, you still see the original names on screen. The tag-to-original pairs are stored only in `aliases.json` in the app folder and never leave your PC (delete it and tags in past answers will no longer be shown as the original values).

If a company security gateway blocks a question or fully masks a command result, the crop shows 🛡️ with the reason and what to do.

The fence in the sky strip above the farm changes shape with the level (Light = low posts · Basic = wooden fence · Tight = tall fence + padlock). Click the **Security · Basic** sign on the fence to change it; hover for a description. It applies to all crops.
</details>

<details>
<summary><b>And also</b></summary>
<br>

- 🌐 **Korean / English** switch (⚙️ Settings at the top right)
- 🧑‍🌾 The **farmer** reacts to your farm — click to chat
- ☀️ The sky changes with time of day, seasons and holidays
- 🧺 **Harvest** finished sessions into the barn
- 💻 Sessions open in a terminal are shown and locked here (to keep history clean)
</details>

## 🗑 Uninstall

- **Installed with the exe** → Settings → Apps → Installed apps → Session Farm → Uninstall
- **Installed from zip** → run `uninstall.bat` in the `bin` folder → delete the folder

<sub>Your Claude login and session history (the `.claude` folder) belong to Claude and are not touched.</sub>

## 🔒 Privacy

- Never **asks for, reads, or stores** your login credentials
- The server only listens on **your PC (127.0.0.1)**
- Question text is not written to logs by default

## 🤝 Contributing · 📄 License

Bug reports, ideas and PRs are welcome → [CONTRIBUTING.md](CONTRIBUTING.md)

[MIT](../LICENSE) — use, modify and share freely. **Just keep the `LICENSE` file and the author credit (© 2026 Ganam Kim).**

<sub>The MIT license covers this app's code only. The Claude Agent SDK downloaded during install is not included in this repository and is governed by [Anthropic's terms](https://code.claude.com/docs/en/legal-and-compliance).</sub>

<div align="center">
<br>
made with 🌱 by Ganam Kim
</div>
