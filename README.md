# WristDOT

**English** · [简体中文](README.zh-CN.md)

Ask your personal Dot a question from a Xiaomi Smart Band 9 Pro and read the reply on your wrist. Write a short message, check the draft and tap once to send. Your phone provides the network connection. After setup, you can turn off your computer.

**[Download the universal ZIP](https://github.com/hanbinglei/WristDOT/releases/download/v0.6.1-preview.1/WristDOT-0.6.1-preview.1-EN-ZH.zip)** · [English setup guide](workflow/README.en.md) · [Copy the prompt for Dot](workflow/PROMPT.en.txt) · [Releases and checksums](https://github.com/hanbinglei/WristDOT/releases/tag/v0.6.1-preview.1)

<p align="center">
  <img src="docs/home.png" width="28%" alt="WristDOT home screen with optional incoming mail enabled">
  <img src="docs/keys.png" width="28%" alt="Nine-key input with Chinese word suggestions">
  <img src="docs/reply.png" width="28%" alt="A simulated reply on the band">
</p>

**Universal 0.6.1 · v42** and **personal build 0.5.14 · v41** open directly to the paired home screen. Start typing during connection checks. Tap 核对 to verify the draft with your script, then 确认发送 to send. Reply checks begin automatically after about 25 seconds and pause during sleep. A live page keeps drafts in memory for up to five minutes. Reopen and tap 查回信 to check the last sent request. See [offline checks and device checklist](docs/DAILY.md).

<p align="center">Earlier UI demo · Xiaomi Smart Band 9 Pro · 336 × 480</p>

**Preview status** — The universal app and AstroBox plugin have been built and tested offline. Bluetooth setup and live email delivery with this preview still need testing on a physical band. The band, plugin and local setup tools display Chinese. The [English guide](workflow/README.en.md) translates the controls you need. The keyboard supports Chinese Pinyin, English letters and numbers.

## Set up with your Dot

1. Choose one ZIP below and attach the original download to your Dot. The GitHub **Source code** archives are for developers.
2. Paste the contents of [PROMPT.en.txt](workflow/PROMPT.en.txt) into the same conversation, or use the short message below.
3. Follow the steps in chat. You handle sign-in, permissions, private addresses, device confirmation and any real test message. If your Dot cannot open the ZIP, extract it locally and share `README.en.md`.

> Help me set up WristDOT using README.en.md. Show my progress, explain the purpose and risks of each step, and tell me how to undo it. When you need me, give me one action at a time.

| Download | How the band gets your service address | Choose this if… |
| --- | --- | --- |
| [Universal preview · 0.6.1](https://github.com/hanbinglei/WristDOT/releases/download/v0.6.1-preview.1/WristDOT-0.6.1-preview.1-EN-ZH.zip) | Everyone installs the same RPK. WristDOT Link transfers your own deployment URL through AstroBox. | You can use an API Level 4 plugin. Try the connection before granting Gmail access. |
| [Personal build · 0.5.14 R2](https://github.com/hanbinglei/WristDOT/releases/download/v0.6.1-preview.1/WristDOT-Workflow-0.5.14-Dot-R2-EN-ZH.zip) | A local build embeds your URL in a private RPK. Keep that file on your own devices. | The plugin is unavailable and you have a computer with Node.js 20+ and npm. |

Both packages include English and Simplified Chinese instructions and prompts. Existing users can keep their installed app. A new preview signature may require a fresh install and pairing. Lock the old session before uninstalling. The two apps use separate identifiers and do not share pairing data.

## How messages travel

**Band → phone → your Google Apps Script deployment → Gmail → your Dot**

Your Dot replies by email. WristDOT checks for a reply in the original thread. Delivery time varies. The first automatic check starts about 25 seconds after submission when the waiting screen is open.

| On the band · 0.6.1 download | What to do |
| --- | --- |
| 问 DOT · Ask Dot | Type your question. For Chinese, use full Pinyin, initials or a mix. Swipe sideways for more candidates and up to select. |
| 核对 → 确认发送 | Send the draft to your own script for verification, review it and confirm once. If the connection drops, check the original message before sending anything else. |
| 等回信 · Wait for a reply | After sending, WristDOT checks automatically for up to three minutes. Tap 立即刷新 to check now. Leaving the screen stops polling. |
| 收件箱 · Inbox | Open a request and swipe up or down to read longer replies. Optional DOT 来信 also shows other messages from your designated Dot. |

## Before granting access

- You need a Dot with its own email address. Your ChatGPT sign-in email must match the primary Gmail or Google Workspace address you authorize. Workspace policies must allow the Gmail service and a web app accessible without sign-in.
- Each user deploys a separate service. Google grants the script read access to your **entire mailbox** and permission to **send as you**. The script targets one Dot. The optional incoming mail view starts off.
- The web app runs as you. Anyone with its public URL can attempt requests, use quota or trigger rate-limited pairing emails. Keep your deployment URL, codes and personal RPK private. Read the [permissions and shutdown guide](workflow/README.en.md#privacy-and-shutdown) before deploying.
- Sessions last 30 minutes or 24 hours. If your band goes missing, run `lockMyBand` in your private script editor. Removing the app alone leaves the service active.

WristDOT is an independent experiment designed for the 9 Pro in portrait orientation. Phone OS, firmware and background restrictions can affect connectivity. The iPhone combination remains unverified. Use it where wearable communication is allowed. The app does not record audio. Times are shown in Japan time.

## Development

Use Node.js 24 for development. From the repository root, run the following commands to build the personal workflow ZIP and run the JavaScript tests and offline rehearsal with simulated email.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
```

To generate only the personal ZIP and SHA-256 file in `dist/`, run `npm run package`. The [universal build](universal/BUILD.en.md) also requires the Vela toolchain and a Rust component build.

| Source | Purpose |
| --- | --- |
| `client/` | Vela UI, keyboard, vocabulary, sessions and transport |
| `universal/` and `companion-v4/` | Setup screen and the AstroBox API 4 plugin included in the preview |
| `companion/` | Experimental API 5 implementation for development |
| `google/` and `private/` | Versioned web app and separate editor-only administration functions |
| `workflow/` and `engine/` | Setup guides, rehearsal and pinned build dependencies |
| `tools/` and `tests/` | Packaging, vocabulary generation and regression tests |

The Pinyin table uses Windows ICU to annotate GB2312 characters, with local adjustments for pronunciation and candidate order. See [references](workflow/SOURCES.md) for the original sources.
