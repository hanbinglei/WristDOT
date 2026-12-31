# WristDOT · 腕上DOT

[English](README.md) · **简体中文**

在小米手环 9 Pro 上用九键写一个问题，确认后发给自己的 DOT，再抬腕读回信。手机负责联网，设置完成后电脑可以关机。

**[下载腕上DOT 0.6.5 Workflow 完整包](https://github.com/hanbinglei/WristDOT/releases/download/v0.6.5-preview.1/WristDOT-0.6.5-preview.1-EN-ZH.zip)** · [版本与校验](https://github.com/hanbinglei/WristDOT/releases/tag/v0.6.5-preview.1) · [给 DOT 的提示词](setup/temporary/PROMPT.txt)

完整包包含已签名的手环应用、个人 Google 服务脚本、临时站和中英文配置指引。请选择 Release 附件里的 Workflow ZIP。GitHub 自动生成的源码压缩包不含安装用 RPK。

<p align="center">
  <img src="docs/home.png" width="28%" alt="腕上DOT 首页，可选的 DOT 来信入口已开启">
  <img src="docs/keys.png" width="28%" alt="按 5 和 3 输入进度">
  <img src="docs/reply.png" width="28%" alt="分屏阅读模拟回信">
</p>
<p align="center">离线演示画面 · 小米手环 9 Pro · 336 × 480</p>

## 首次使用

1. 把[完整包链接](https://github.com/hanbinglei/WristDOT/releases/download/v0.6.5-preview.1/WristDOT-0.6.5-preview.1-EN-ZH.zip)和[中文提示词](setup/temporary/PROMPT.txt)或[英文提示词](setup/temporary/PROMPT.en.txt)交给自己的 DOT。运行前核对发布页上的 SHA-256。
2. 按[配置指南](setup/temporary/README.md)用 AstroBox 安装 RPK，安装后断开并恢复手机运动健康连接。无需安装 Link 插件。
3. 在本人 Google 账号部署收发服务。用电脑上的 Node.js 和 cloudflared 开启临时站，手环输入站点标识，核对双端数字。首次邮箱验证成功后完成设备登记。私密信息和验证码由本人填写。

## 日常使用

**手环 → 手机 → 个人 Google Apps Script 服务 → Gmail → 自己的 DOT**

点「问 DOT」输入中文、英文或数字。横滑切换候选，上划选词。核对草稿后点一次「确认发送」。在等待页，首次自动查询约在提交后 25 秒。回信时间取决于实际邮件往返。中断后从「收件箱」查原问题，避免重复发送。

## 隐私与兼容性

- 需要具备邮箱的 DOT，ChatGPT 登录邮箱与授权的 Gmail 或 Workspace 主地址一致。单位政策需允许 Gmail 服务及匿名网络应用。
- Google 授权范围包含整箱只读及代表本人发信。服务固定一个 DOT，独立来信默认关闭。公开入口可能被他人尝试调用、触发取码邮件或占用配额。请先阅读[权限与停用](SECURITY.md)。
- 普通期限可选 30 分钟、24 小时、7 天或 30 天。永久信任需另行确认并验证专用邮箱码。手环遗失时尽快在私人编辑器运行 `lockMyBand`。仅卸载应用不会停用服务。
- 9 Pro 竖屏预览版。实际互联及邮件往返仍需在本人设备验证，尤其是 iPhone 和长时间锁屏。仅在允许通信的场合使用，客户端不采集声音。

## 临时站预览版 0.6.5

[签名、升级与首次关联](setup/RELEASE.md) · 首次验证后仅允许已登记的手环主动取码。0.6.5 开始使用固定签名，旧版迁移可能需要重装。发布构建必须使用维护者的签名。

普通配对仍有固定期限。需要永久信任时，使用同版服务，在未配对页点「信任设置 → 我已了解 → 永久信任」，再输入本人收到的专用邮箱码。遗失时立即运行 `lockMyBand`。

按[临时站说明](setup/temporary/README.md)操作。手环输入站点标识，个人 Google 地址在电脑本机页面填写。手环领取后自动撤站，最长运行十分钟。地址保存后，重开直接使用。已完成本机模拟，公网和真机待验。准备好[编译环境](universal/BUILD.md)后依次运行 `npm run build:temporary`、`npm run package:temporary`。这两个命令仅在本机生成安装包。

## 固定站点演练版 0.6.2

早期固定站点演练使用模拟数据。公共配置站点尚未上线，0.6.5 完整包使用临时站。

开发者可用 Node.js 24 在仓库根目录执行以下命令。

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run demo:offline
```

打开 `dist/WristDOT-0.6.2-Setup-Demo.html`，用模拟数据演练。参见[设备码站点和构建说明](setup/BUILD.md)、[实机验收清单](docs/DAILY.md)、[插件构建说明](universal/BUILD.md)与[参考资料](workflow/SOURCES.md)。
