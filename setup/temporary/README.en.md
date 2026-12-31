# WristDOT 0.6.5 · Temporary setup preview

Xiaomi Smart Band 9 Pro · v46 · org.wristdot.link · [中文](README.md) · [Prompt for Dot](PROMPT.en.txt)

Local simulations only. Live tunnel connectivity and hardware pairing still need testing. Save the Google web app address once. Repeat setup only if the address changes or local data is lost. When a fixed term expires, request a new email code.

## Temporary relay

- Extract the whole package on the wearer's computer. If you have chat access only, guide the wearer locally. Run `node --version` and `cloudflared --version` there. Use Node.js 22 or 24 and [official cloudflared](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/). Ask before installing software. No npm install or Cloudflare account is required. Leave pre-existing tunnel configs untouched.
- Only after steps 1 through 4, with consent and the phone connected, run `node setup/temporary.cjs` in the extracted folder. Keep the terminal open. Open its 127.0.0.1 link on this computer. Enter the displayed label on the band via 输入站点, including hyphens. Pick a letter group, then a character. Tap 核对 and check the whole label.
- Quick Tunnels are for testing. Anyone with the random URL can try the band API. Only the local page accepts the private URL. Cloudflare handles network traffic including the service address on pickup. The relay stores it in memory. It closes about four seconds after pickup or after ten minutes total. Press Ctrl+C to end early. Closing a tab leaves the relay running. Verify terminal exit. If the address was not saved, start again with a fresh label.
- For a rehearsal, append 32 uppercase X characters and /exec to https://script.google.com/macros/s/ and cancel when the band shows the suffix. Never save this dummy address. Start again for real setup.

Dot should show seven steps in chat, explain risks and rollback, and ask the wearer to handle private input and confirm external changes. Never collect email addresses, codes, URLs, screenshots or credentials in chat.

1. Check the ZIP digest, SHA256SUMS.txt and phone sync. Your ChatGPT login must match the Gmail or Workspace primary address you authorize. Your Dot needs its own email address. Check that your organization allows the Gmail service and a web app accessible without sign-in.
2. Install only the RPK in AstroBox with the wearer's approval. Verify the app identifier and version. The fixed release certificate begins at 0.6.5. Earlier builds may need a fresh install. Verify upgrades on the actual band. Lock the old session before removing anything. Disconnect AstroBox and restore Bluetooth and Mi Fitness. No plugin is needed. Skip linking again if the correct URL was retained.
3. Explain full Gmail read and send permissions and the risk of unwanted pairing requests and quota usage. With consent, create a private [Apps Script project](https://script.google.com/home) containing only google/Code.gs and google/appsscript.json. Enable Gmail v1. Deploy a versioned web app that runs as the owner and permits anyone to access it. Keep the /exec URL private.
4. Only after deployment, add private/Private.gs to the editor draft. **Never deploy the admin functions.** Set script property WD to your primary Gmail address, one space and your Dot address. Verify both. Run exactly one activation function. Use activateMyBand for 30 minutes, activateMyBand24h for 24 hours, activateMyBand7d for 7 days or activateMyBand30d for 30 days. Longer sessions require an updated client and backend. Existing activated services should not be activated again. A person holding a paired band can read and send messages. Reopening never extends expiry. Optional direct mail requires explicit consent and WD_DIRECT set to ON before pairing.
5. Tap 获取设备码, enter the six digits on the setup page and compare the next number on both screens. Tap 一致 only if identical. Paste your own /exec URL in the verified page. Compare its final eight deployment ID characters with Google, confirm and send. Compare again on the band before tapping 保存. Look for 已保存个人服务. The entire link expires in five minutes. Cancel on mismatch.
6. For permanent trust see below. For fixed terms tap 进入 DOT and 获取配对码 once. Enter the four digits from your own email within three minutes. Look for 问 DOT. After session expiry, repeat only the email step.
7. Sending a real message is optional. Tap 核对 to check the draft with your private service. Only the wearer should tap 确认发送. A message may initiate a real task. Check the original ID if delivery is uncertain. Confirm success only once the correct response appears on the band.

### First registration and replacement

- Use both this RPK and the matching Google service. Each private project registers one band. Activation opens a 15-minute registration window. The first successful email verification closes it. Anyone with the URL during that window might trigger a code email. Codes last at most three minutes and cannot outlast the initial window.
- For an existing deployment, retain the URL and properties, update the versioned mail service, then update the private editor functions. Existing sessions do not enroll automatically. With the wearer ready, run `openMyBandRegistration` in the private editor for a new window if unregistered. Do not reactivate. Skip the temporary site if the correct URL is saved.
- A separate credential lets the enrolled band request codes after logout or expiry. It cannot read or send mail. Treat it as copyable. Logout revokes the session and permanent trust but keeps registration.
- For loss or replacement, run `lockMyBand` to revoke registration, sessions and unused codes. Only then reopen registration. To recover, run `pairMyBand` privately and enter its eight-digit email code on the intended band. This replaces the registration and starts a fixed-term session.

## Optional permanent trust

Choose 信任设置 → 我已了解 → 永久信任 on the unpaired band. Only the wearer should accept the warning and enter the dedicated four-digit code from the email marked 永久信任. Back cancels. 原期限 requests a regular code. Ordinary and desktop codes cannot enable permanent trust. Existing sessions keep their term. Use 设置 → 退出配对 → 确认退出 before switching.

Anyone with the band or a copy of its local credential can keep reading and sending messages. The band exchanges this credential for a fresh 24-hour session on reopen or expiry. If offline, retry when connected. Settings shows 永久信任. Sending still requires confirmation.

Logout, replacement pairing or lockMyBand revokes access. Run lockMyBand immediately if the band is lost or logout is uncertain. Set WD_TRUST to OFF after activation to disable permanent trust. WD_SESSION_HOURS affects ordinary pairing only.

Use this RPK and its matching google/Code.gs. Upgrade only the public mail code and manifest at the same URL. Keep properties and private admin functions separate.

To revoke access, run lockMyBand in the private editor. To clear the address, use 设置 → 个人服务 → 重设 → 确认清除. Archive the web app and revoke Google access to shut down. Existing mail stays in Gmail. Verify iPhone and locked-phone behavior separately.