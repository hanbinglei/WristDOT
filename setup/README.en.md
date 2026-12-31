# WristDOT 0.6.2 · Set up by device code

Xiaomi Smart Band 9 Pro · v43 · org.wristdot.link · [中文](README.md) · [Prompt for Dot](PROMPT.en.txt)

If you see a placeholder below, live setup is unavailable. Use the offline demo with sample data only.

Open **@@ORIGIN@@/** only after checking it against the trusted release. The operator can see the service URL during setup. The relay keeps it in memory until pickup or expiry. The band contacts your own service directly for daily use.

Dot should show seven steps in chat, explain risks and rollback, and ask the wearer to handle private input and confirm external changes. Never collect email addresses, codes, URLs, screenshots or credentials in chat.

1. Check the ZIP digest, SHA256SUMS.txt and phone sync. Your ChatGPT login must match the Gmail or Workspace primary address you authorize. Your Dot needs its own email address. Check that your organization allows the Gmail service and a web app accessible without sign-in.
2. Install only the RPK in AstroBox with the wearer's approval. Verify the app identifier and version. A different signing key may require a fresh installation. Lock the old session before removing anything. Disconnect AstroBox and restore Bluetooth and Mi Fitness. No plugin is needed. Skip linking again if the correct URL was retained.
3. Explain full Gmail read and send permissions and the risk of unwanted pairing requests and quota usage. With consent, create a private [Apps Script project](https://script.google.com/home) containing only google/Code.gs and google/appsscript.json. Enable Gmail v1. Deploy a versioned web app that runs as the owner and permits anyone to access it. Keep the /exec URL private.
4. Only after deployment, add private/Private.gs to the editor draft. **Never deploy the admin functions.** Set script property WD to your primary Gmail address, one space and your Dot address. Verify both. Run exactly one activation function. Use activateMyBand for 30 minutes, activateMyBand24h for 24 hours, activateMyBand7d for 7 days or activateMyBand30d for 30 days. Longer sessions require an updated client and backend. Existing activated services should not be activated again. A person holding a paired band can read and send messages. Reopening never extends expiry. Optional direct mail requires explicit consent and WD_DIRECT set to ON before pairing.
5. Tap 获取设备码, enter the six digits on the setup page and compare the next number on both screens. Tap 一致 only if identical. Paste your own /exec URL in the verified page. Compare its final eight deployment ID characters with Google, confirm and send. Compare again on the band before tapping 保存. Look for 已保存个人服务. The entire link expires in five minutes. Cancel on mismatch.
6. Tap 进入 DOT and 获取配对码 once. Enter the four digits from your own email within three minutes. Look for 问 DOT. After session expiry, repeat only the email step.
7. Sending a real message is optional. Tap 核对 to check the draft with your private service. Only the wearer should tap 确认发送. A message may initiate a real task. Check the original ID if delivery is uncertain. Confirm success only once the correct response appears on the band.

To revoke access, run lockMyBand in the private editor. To clear the address, use 设置 → 个人服务 → 重设 → 确认清除. Archive the web app and revoke Google access to shut down. Existing mail stays in Gmail. Verify iPhone and locked-phone behavior separately.