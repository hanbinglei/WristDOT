# WristDOT

**English** · [简体中文](README.zh-CN.md)

Ask your Dot a question from a Xiaomi Smart Band 9 Pro. Type with a nine-key keyboard, review the message and read the reply on your wrist. Your phone provides the network connection. Once setup is complete, the computer can stay off.

**[Download WristDOT 0.6.0 for Smart Band 9 Pro](https://github.com/hanbinglei/WristDOT/releases/download/v0.6.0-preview.1-en/WristDOT-0.6.0-preview.1-EN-ZH.zip)** · [Release notes and SHA-256](https://github.com/hanbinglei/WristDOT/releases/tag/v0.6.0-preview.1-en) · [Setup prompt for Dot](workflow/PROMPT.en.txt)

Everyone installs the same RPK. The ZIP includes WristDOT Link, the Google scripts and setup instructions in English and Simplified Chinese. Each wearer connects their own Gmail and Dot. No coding or build tools are required.

<p align="center">
  <img src="docs/home.png" width="28%" alt="WristDOT home screen with optional incoming mail enabled">
  <img src="docs/keys.png" width="28%" alt="Nine-key input with Chinese word suggestions">
  <img src="docs/reply.png" width="28%" alt="A simulated reply on the band">
</p>
<p align="center">Offline demo · Xiaomi Smart Band 9 Pro · 336 × 480</p>

## Get started

1. Download the ZIP above and verify its SHA-256. Attach the complete ZIP to your Dot, then paste the [English prompt](workflow/PROMPT.en.txt) or [Chinese prompt](workflow/PROMPT.txt). Use the included RPK and Link plugin. Ignore references to older alternative packages in archived documents.
2. Have your Dot guide you through installation and the connection check in AstroBox. The **0.6.0 download requires WristDOT Link for first-time setup**. Check compatibility before granting Gmail access.
3. Deploy your own Google Apps Script service, transfer its address to the band and reconnect Mi Fitness. Enter your four-digit code from Gmail on the band. Keep your account details, service URL, codes and test messages private.

> Help me set up the included WristDOT RPK and Link plugin. Show my progress, explain permissions and how to undo each step, and ask me for one action at a time.

See the [English guide](workflow/README.en.md) for button translations. The band interface is in Chinese. The keyboard supports Chinese Pinyin, English and numbers.

## Using WristDOT

**Band → phone → your Google Apps Script service → Gmail → your Dot**

Tap 问 DOT to write. Swipe sideways for more candidates or up to select. Review the draft, then tap 确认发送 once. The first automatic check starts about 25 seconds after submission while the waiting screen is active. Check the original question in 收件箱 if the connection drops. Email delivery time varies.

## Before granting access

- You need a Dot with its own email address. Your ChatGPT sign-in email must match the primary Gmail or Google Workspace address you authorize. Workspace policies must allow the Gmail service and a web app accessible without sign-in.
- Each user deploys a separate service. Google grants the script read access to your **entire mailbox** and permission to **send as you**. The script targets one Dot. The optional incoming mail view starts off.
- The web app runs as you. Anyone with its public URL can attempt requests, use quota or trigger rate-limited pairing emails. Keep your deployment URL and codes private. Read the [permissions and shutdown guide](workflow/README.en.md#privacy-and-shutdown) before deploying.
- The published package supports 30 minutes or 24 hours per pairing. If your band goes missing, run `lockMyBand` in your private script editor. Removing the app alone leaves the service active.

WristDOT is an independent experiment designed for the 9 Pro in portrait orientation. Phone OS, firmware and background restrictions can affect connectivity. The iPhone combination remains unverified. Use it where wearable communication is allowed. The app does not record audio. Times are shown in Japan time.

## Development preview · 0.6.2

The device-code setup page is an **offline demo**. It has no live public relay yet. This work is separate from the 0.6.0 download. The goal is to close AstroBox after installation, link the band once through a browser, then use the wearer’s own service. The development client and service add optional 7-day and 30-day sessions. Physical testing remains open.

With Node.js 24, run these commands in the repository root.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run demo:offline
```

Open `dist/WristDOT-0.6.2-Setup-Demo.html` to try linking with synthetic data. See [relay and build notes](setup/BUILD.md), [device checks](docs/DAILY.md), [plugin build](universal/BUILD.en.md) and [references](workflow/SOURCES.md).
