# WristDOT · 腕上DOT

[English](README.md) · **简体中文**

在小米手环 9 Pro 上用九键写一个问题，确认后发给自己的 DOT，再抬腕读回信。手机负责联网，设置完成后电脑可以关机。

**[下载腕上DOT 0.6.0 免编译 ZIP](https://github.com/hanbinglei/WristDOT/releases/download/v0.6.0-preview.1-en/WristDOT-0.6.0-preview.1-EN-ZH.zip)** · [版本与校验](https://github.com/hanbinglei/WristDOT/releases/tag/v0.6.0-preview.1-en) · [给 DOT 的提示词](workflow/PROMPT.txt)

所有人安装同一个 RPK。包内含 WristDOT Link 插件、Google 脚本和中英文配置指引。每位佩戴者单独配置自己的 Gmail 和 DOT，无需编译。

<p align="center">
  <img src="docs/home.png" width="28%" alt="腕上DOT 首页，可选的 DOT 来信入口已开启">
  <img src="docs/keys.png" width="28%" alt="按 5 和 3 输入进度">
  <img src="docs/reply.png" width="28%" alt="分屏阅读模拟回信">
</p>
<p align="center">离线演示画面 · 小米手环 9 Pro · 336 × 480</p>

## 首次使用

1. 下载上面的 ZIP，核对 SHA-256。把整包交给自己的 DOT，再贴入[中文提示词](workflow/PROMPT.txt)或[英文提示词](workflow/PROMPT.en.txt)。按包内的 RPK 和 Link 插件步骤操作，跳过旧说明中的其他下载选项。
2. 让 DOT 引导安装和试连。**当前下载的 0.6.0 首次配置需要 AstroBox 和 WristDOT Link 插件。** 先确认设备支持，再考虑授权 Gmail。
3. 在本人 Google 账号部署收发服务，把服务地址同步到手环，恢复手机运动健康连接。在手环输入本人 Gmail 收到的四位配对码。登录、授权和敏感信息由本人操作。

> 请带我配置包内的腕上DOT 和 Link 插件。先在聊天里画出进度，每一步说明用途、权限和撤销方法，需要我操作时一次只告诉我一件事。

## 日常使用

**手环 → 手机 → 个人 Google Apps Script 服务 → Gmail → 自己的 DOT**

点「问 DOT」输入中文、英文或数字。横滑切换候选，上划选词。核对草稿后点一次「确认发送」。在等待页，首次自动查询约在提交后 25 秒。回信时间取决于实际邮件往返。中断后从「收件箱」查原问题，避免重复发送。

## 隐私与兼容性

- 需要具备邮箱的 DOT，ChatGPT 登录邮箱与授权的 Gmail 或 Workspace 主地址一致。单位政策需允许 Gmail 服务及匿名网络应用。
- Google 授权范围包含整箱只读及代表本人发信。服务固定一个 DOT，独立来信默认关闭。公开入口可能被他人尝试调用、触发取码邮件或占用配额。请先阅读[权限与停用](SECURITY.md)。
- 已发布的配置包支持 30 分钟或 24 小时配对。手环遗失时尽快在私人编辑器运行 `lockMyBand`。仅卸载应用不会停用服务。
- 9 Pro 竖屏预览版。实际互联及邮件往返仍需在本人设备验证，尤其是 iPhone 和长时间锁屏。仅在允许通信的场合使用，客户端不采集声音。

## 开发中的 0.6.2

设备码关联目前只完成本地演练，公共 HTTPS 站点尚未上线。目标是安装后关闭 AstroBox，首次用网页关联，之后手环直接连接本人的服务。新版客户端和脚本另支持 7 天或 30 天的可选会话。该流程尚未包含在上方 0.6.0 下载包内。

开发者可用 Node.js 24 在仓库根目录执行以下命令。

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run demo:offline
```

打开 `dist/WristDOT-0.6.2-Setup-Demo.html`，用模拟数据演练。参见[设备码站点和构建说明](setup/BUILD.md)、[实机验收清单](docs/DAILY.md)、[插件构建说明](universal/BUILD.md)与[参考资料](workflow/SOURCES.md)。
