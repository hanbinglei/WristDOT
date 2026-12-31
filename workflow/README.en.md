# Set up WristDOT with your Dot

**English** · [简体中文](README.md) · [Prompt for Dot](PROMPT.en.txt)

Send your Dot the verified original ZIP for this version and paste the contents of `PROMPT.en.txt` into the same chat. If attachments are unavailable, extract the ZIP in a private local folder and share this guide. Keep personal builds and configuration details on your own devices.

WristDOT sends short messages to one Dot by email. The band uses your phone for network access. Your private Google Apps Script project handles Gmail. After setup you can turn off the computer. Both packages include this guide. Follow only the path for the ZIP you downloaded.

| What you see at the root of the extracted ZIP | Path |
| --- | --- |
| A ready-made `.rpk` and a WristDOT Link `.abp` | **Universal** · 0.6.1 preview · `org.wristdot.link` · v42 |
| `wrist.cjs` and `engine/` with no ready-made app | **Personal** · 0.5.14 R2 · `org.wristdot.band` · v41 |

If you see the repository source tree instead, download a packaged ZIP from Releases. Never combine files from different builds. The universal preview has passed offline tests. Actual Bluetooth setup, phone connectivity and email delivery still need verification on your device.

### For the Dot guiding setup

Draw this tracker in chat and update it as you go. Explain the current step, its risks, how to undo it and the evidence of success. Ask for just the next action. Use the wearer's language and quote the Chinese labels. Confirm consent for external changes. Pause observation during sensitive input. A cloud session cannot establish what is installed on the wearer's computer. If you lack local access, guide the wearer by hand. This attachment gives instructions only. It grants no access.

```text
WristDOT    0 of 7
Now       1  Check the band, account and files
Next      2  Try the connection or a local build
          3  Deploy the personal email service
          4  Connect the app to that service
          5  Choose the recipient and session length
          6  Restore the phone connection and pair
Optional  7  Send a question and read the reply
```

## 1. Check the band, account and files

- Confirm the device is a **Xiaomi Smart Band 9 Pro** and syncs with Mi Fitness. Use a trusted computer with AstroBox. Avoid unbinding the band. No Bluetooth key is needed in this chat.
- Confirm privately that your Dot has an email address and that your ChatGPT sign-in email matches the primary Gmail or Workspace address you plan to use. An alias or hidden relay can break ownership checks. If your organization blocks anonymous web apps or Gmail API access, stop here.
- Compare the ZIP's SHA-256 with the matching `.sha256` download. On Windows use `Get-FileHash -LiteralPath "filename.zip"`. On macOS use `shasum -a 256 "filename.zip"`. Replace the sample filename with the actual download. The universal ZIP includes `SHA256SUMS.txt`. The personal ZIP has `CHECKSUMS.json`, checked by its local tools. Stop if anything differs.
- Review [permissions and shutdown](#privacy-and-shutdown) before proceeding. Try the next step without granting mailbox access.

## 2. Check compatibility first

**Universal.** The plugin targets AstroBox API Level 4, designed for 2.2.6. Installation writes to your computer and band and can interrupt phone sync. Check for an existing app with the same package ID before proceeding. This preview uses a temporary signing key. A future update may require removing it and setting it up again.

1. With the wearer's permission, import the included `.abp` into AstroBox's plugin manager. Enable WristDOT Link. It needs the device list and interconnect send and receive permissions. The wearer handles Xiaomi sign-in and device approval.
2. Connect only the target band. Temporarily turn off phone Bluetooth if needed. Keep the existing binding. Install the included `.rpk` through AstroBox and open **腕上DOT通用** on the band.
3. Tap **接收配置** (Receive setup) on the band. In Link, choose **核对唯一连接的手环** (Check the only connected band). Compare the six characters on both screens. Tap **一致** (Match) on the band only if they agree.
4. When Link displays the URL field, leave it empty. Cancel on both sides using **取消** or **取消同步**. Disconnect AstroBox, restore phone Bluetooth and check Mi Fitness sync. This completes the trial. If the two-minute window expires, check the connection and try once more. If it still fails, pause before granting Google access. Remove only the new test app and plugin if desired, then try the personal package.

**Personal.** Open a local terminal inside the extracted ZIP. Use Node.js 20 or newer, preferably 24, and npm. Build checks have been run on Windows x64. macOS and Linux still need validation. With permission, run `node wrist.cjs prepare`. This verifies the files, rehearses setup with fictional messages, downloads pinned build tools and compiles a disposable test app with a dummy URL. Wait for **试编译通过** (Test build passed). If it fails, resolve the build problem before deploying. You can stop here with no Gmail changes.

## 3. Deploy the personal email service

**Both paths.** The Gmail scopes grant read access to your whole mailbox and the ability to send as you. The public web app runs under your account. People with its URL can attempt requests, consume quota or trigger pairing emails. Continue only if you accept these permissions.

1. Sign in to [Google Apps Script](https://script.google.com/home) with the intended account. Create a new private project with no collaborators or triggers.
2. Replace the sample code in `Code.gs` with the entire contents of `google/Code.gs`. In Project Settings, show the manifest and replace `appsscript.json` with `google/appsscript.json`. Save. Verify Gmail v1, V8, `gmail.readonly` and `gmail.send`. A standard Cloud project may also require enabling the Gmail API. **Leave Private.gs out of this deployment.**
3. Choose **Deploy → New deployment → Web app**. Set **Execute as** to yourself and **Who has access** to **Anyone**, without sign-in. Keep editor access private. The wearer reviews the Google permissions and approves the versioned deployment personally. Stop if policy blocks it.
4. Keep the web app URL ending in `/exec` on your own device. Avoid sharing it in chat, screenshots, logs or terminal commands. A browser visit alone cannot verify delivery. To stop now, archive the deployment and revoke the script's Google access.

## 4. Connect the app to your deployment

**Universal.** Repeat the device check from step 2. After the numbers match, privately paste your complete Google web app URL into Link. Select **检查地址** (Check URL). Compare the last eight characters of the deployment ID immediately before `/exec` with your own deployment page. Select **发送个人服务地址** (Send service URL). Verify the same eight characters on the band before tapping **保存** (Save).

After saving, verify **已保存个人服务** (Personal service saved) and the suffix. Reopening now takes you directly to pairing. Tap **服务** (Service) to check the suffix again. If Link missed the confirmation, check the band before retrying. A matching suffix helps detect mistakes. Always verify the full URL at the source. If it is wrong, follow the reset instructions below. Disconnect AstroBox and restore Mi Fitness sync.

**Personal.** In a private interactive terminal in the extracted folder, run `node wrist.cjs build`. When prompted for `/exec`, paste the URL yourself into the hidden input and press Enter. Wait for a verified RPK and SHA-256 in `private-output/`. Only install the file generated in this run. It contains your private URL. Keep it local. If the build fails, you can archive the inactive deployment.

## 5. Choose the recipient and session length

**Both paths.** First confirm that step 3 produced a versioned deployment. In that project's private editor, create `Private.gs` and paste `private/Private.gs`. Save the draft. **Never deploy the draft containing these administration functions.** Keep the public version from step 3.

Under Project Settings → Script properties, add one property named `WD`. Enter your primary Gmail address, one space, then the full address from your own Dot's profile. Confirm both addresses privately. A wrong recipient may receive your message. The script checks address format and Gmail ownership. It cannot decide which Dot you meant.

Run exactly one function once in the private editor.

| Function | Session after pairing |
| --- | --- |
| `activateMyBand` | 30 minutes |
| `activateMyBand24h` | 24 hours |

Anyone holding a paired band may be able to read or send messages during that period. On successful activation, the temporary `WD` property disappears. If the service is already active, stop and check its existing settings.

By default, the inbox covers requests from the band. To also view recent messages from your chosen Dot, including reminders and replies to email sent elsewhere, explicitly opt in by setting `WD_DIRECT` to `ON` after activation and before pairing. Remove that property to stop future direct-mail queries.

## 6. Restore the phone connection and pair

**Personal only.** After the wearer confirms the target, package ID and version, install the private RPK in AstroBox. Check before overwriting any existing installation. If necessary, pause phone Bluetooth without unbinding. Disconnect the computer after installation.

**Both paths.** Restore phone Bluetooth and check Mi Fitness sync. Open WristDOT. If the first save screen is still open, tap **进入 DOT** (Open Dot). Tap **获取配对码** (Get pairing code) once. This sends an email to your own Gmail. Enter the four digits on the band within three minutes. If busy, wait. A new code does not immediately invalidate an earlier one. Never share a code in chat.

Look for **问 DOT** (Ask Dot). Try typing and discard the draft. Pairing is now verified. After the session expires, request another code. The saved deployment can stay in place.

## 7. Optional live test

The wearer chooses whether to send a real email. Use a harmless question. Tap **核对** (Check) to send the draft to your own script for verification. Check the recipient and text, then tap **确认发送** (Confirm send) once. Dot may treat it as a real task. A sent email cannot reliably be recalled.

WristDOT waits automatically for up to three minutes in the foreground. The first automatic check begins about 25 seconds after submission. Tap **立即刷新** (Refresh now) for a manual check. If interrupted, open **收件箱** (Inbox) and refresh the original request. Avoid duplicate sends.

Only mark the full test complete when the correct reply appears under the original question on the band. If skipped, record “Paired, live delivery untested.” Keep a short progress note with no personal details. Verify phone sync again. Record locked-phone behavior separately.

## Everyday use

A saved, current pairing opens at the home screen. Tap **问 DOT** to start typing while the connection is checked. If offline, tap **重新检查** to retry the draft check once connected. A new send still requires confirmation.

Screen sleep pauses polling. The app keeps text and reading position in memory for up to five minutes while hidden. Closing the app clears unsent text. After reopening, tap **查回信** to check the most recent request. If delivery is uncertain, tap **查原编号** to check the original ID. The band stores at most one pending or recent request ID with your session.

## Privacy and shutdown

- The universal band app stores the URL locally. The personal build embeds it in the RPK. Treat the computer, clipboard, host app and band as sensitive. The matching numbers help avoid mistakes and do not authenticate ownership.
- If the band goes missing or you suspect unauthorized use, run `lockMyBand` in the private editor to revoke sessions and pause pairing. If you accidentally deployed the admin functions, archive that deployment immediately.
- To clear a saved universal configuration, lock the old pairing first. Open **设置 → 个人服务** (Settings → Personal service) or **服务** (Service) on the unpaired screen. Tap **重设 → 确认清除** (Reset → Confirm clear). **清除配置** means Clear configuration. Local reset leaves the online service intact.
- To shut down completely, archive all active deployments of this project, revoke its Google authorization and remove the app and plugin if desired. Mail already sent or received stays in Gmail.
- Use the band only where communication is permitted. Avoid private third-party information and confidential work material. Troubleshooting needs just the version, step and short error code.
