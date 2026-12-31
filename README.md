# WristDOT

**English** · [简体中文](README.zh-CN.md)

Ask your Dot a question from a Xiaomi Smart Band 9 Pro. Type with a nine-key keyboard, review the message and read the reply on your wrist. Your phone provides the network connection. Once setup is complete, the computer can stay off.

**[Download the 0.6.5 Workflow ZIP](https://github.com/hanbinglei/WristDOT/releases/download/v0.6.5-preview.1/WristDOT-0.6.5-preview.1-EN-ZH.zip)** · [Release notes and SHA-256](https://github.com/hanbinglei/WristDOT/releases/tag/v0.6.5-preview.1) · [Setup prompt for Dot](setup/temporary/PROMPT.en.txt)

The Workflow ZIP includes the signed band app, Google scripts, temporary relay and bilingual setup guides. Use the ZIP under **Assets**. GitHub’s generated source archives omit the installable RPK.

<p align="center">
  <img src="docs/home.png" width="28%" alt="WristDOT home screen with optional incoming mail enabled">
  <img src="docs/keys.png" width="28%" alt="Nine-key input with Chinese word suggestions">
  <img src="docs/reply.png" width="28%" alt="A simulated reply on the band">
</p>
<p align="center">Offline demo · Xiaomi Smart Band 9 Pro · 336 × 480</p>

## Get started

1. Give your Dot the [Workflow ZIP link](https://github.com/hanbinglei/WristDOT/releases/download/v0.6.5-preview.1/WristDOT-0.6.5-preview.1-EN-ZH.zip) and the [English prompt](setup/temporary/PROMPT.en.txt) or [Chinese prompt](setup/temporary/PROMPT.txt). Verify the release checksum before running anything.
2. Follow the [setup guide](setup/temporary/README.en.md). Use AstroBox for installation, then disconnect it and reconnect Mi Fitness. No Link plugin is required. The band interface is in Chinese.
3. Deploy your personal Google service. Run the temporary relay on your computer with Node.js and cloudflared. Enter the site label on the band and verify the matching digits. The first email verification registers the band. Keep your account details, service URL and codes private.

## Using WristDOT

**Band → phone → your Google Apps Script service → Gmail → your Dot**

Tap 问 DOT to write. Swipe sideways for more candidates or up to select. Review the draft, then tap 确认发送 once. The first automatic check starts about 25 seconds after submission while the waiting screen is active. Check the original question in 收件箱 if the connection drops. Email delivery time varies.

## Before granting access

- You need a Dot with its own email address. Your ChatGPT sign-in email must match the primary Gmail or Google Workspace address you authorize. Workspace policies must allow the Gmail service and a web app accessible without sign-in.
- Each user deploys a separate service. Google grants the script read access to your **entire mailbox** and permission to **send as you**. The script targets one Dot. The optional incoming mail view starts off.
- The web app runs as you. Anyone with its public URL can attempt requests, use quota or trigger rate-limited pairing emails. Keep your deployment URL and codes private. Read the [permissions and shutdown guide](setup/temporary/README.en.md) before deploying.
- Fixed terms are 30 minutes, 24 hours, 7 days or 30 days. Permanent trust requires a separate confirmation and email code. If your band goes missing, run `lockMyBand` in your private script editor. Removing the app alone leaves the service active.

WristDOT is an independent experiment designed for the 9 Pro in portrait orientation. Phone OS, firmware and background restrictions can affect connectivity. The iPhone combination remains unverified. Use it where wearable communication is allowed. The app does not record audio. Times are shown in Japan time.

## Temporary pairing preview · 0.6.5

[Release signing and pairing design](setup/RELEASE.md) · The first successful email verification registers one band for code requests. The owner can revoke it with `lockMyBand`. The fixed signing certificate starts with 0.6.5. Earlier builds may require reinstallation. Release builds require the maintainer’s signing key.

Fixed terms remain the default. With the matching service, choose 信任设置 → 我已了解 → 永久信任 on the unpaired band and verify the separate email code to enable permanent trust. Run `lockMyBand` if the band is lost.

See the [local setup guide](setup/temporary/README.en.md). One RPK accepts the temporary site label. The wearer enters the Google URL on the local computer. The relay closes after pickup or ten minutes. Reopening the app reuses the saved address. Only local simulations have run. The live tunnel and hardware still need testing. With the [build tools](universal/BUILD.en.md) ready, run `npm run build:temporary` then `npm run package:temporary`.

## Fixed-site demo · 0.6.2

The earlier fixed-site demo uses synthetic data. There is no shared public relay. The 0.6.5 download uses a temporary relay.

With Node.js 24, run these commands in the repository root.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run demo:offline
```

Open `dist/WristDOT-0.6.2-Setup-Demo.html` to try linking with synthetic data. See [relay and build notes](setup/BUILD.md), [device checks](docs/DAILY.md), [plugin build](universal/BUILD.en.md) and [references](workflow/SOURCES.md).
