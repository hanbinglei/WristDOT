# 版本与依据

Workflow R2 增加 Dot 在对话中展示的七步引导，本次应用升级到 0.5.14 / v41。每个人从同一 ZIP 开始，生成的个人安装包仅供自己使用。

本包仅用于本人私有安装。本包基于 0.5.14 客户端，应用标识为 org.wristdot.band。rehearsal.cjs 用内存模拟 Google 和设备环境，不验证账号、网络、触控或蓝牙。请以实际账号、组织政策及设备验证为准。

- template 是腕上DOT 0.5.14 / v41 的编译输入，部署地址与设备存储槽为占位符。压缩包不含成品 RPK、签名密钥、原部署、原用户邮箱、配对记录或生产数据。
- google/Code.gs 来自与 0.5.14 配套的本地收发服务源码，支持固定 24 小时或 30 分钟配对，独立来信默认关闭。接收者需在自己的项目内完成部署和验证。private/Private.gs 为独立初始化、备用取码与锁定，仅放私人编辑稿。没有跨用户中继。
- engine 仅含 npm 依赖声明和校验锁文件，未打包第三方工具、运行库或 AstroBox。工具链使用 aiot-toolkit 2.0.5、@aiot-toolkit/jsc 1.0.10 及 adm-zip 0.5.16。生成的调试 RPK 用于本人侧载。不要公开分发个人成品或密钥。
- CHECKSUMS.json 是解压文件的完整性清单。核验压缩包来源需另从可信渠道核对整包 SHA-256。

## 官方参考

- [DOT 的电脑访问与附件](https://help.openai.com/en/articles/20001530-getting-started-with-your-dot)
- [DOT 邮箱与本人身份](https://help.openai.com/en/articles/20001732-set-up-and-use-your-dots-email)
- [Google Apps Script 网络应用](https://developers.google.com/apps-script/guides/web)、[高级服务](https://developers.google.com/apps-script/guides/services/advanced)、[Gmail 授权范围](https://developers.google.com/workspace/gmail/api/auth/scopes)
- [AstroBox 下载与设备支持](https://astrobox.online/en/downloads/)、[安装说明](https://abox.run/docs/usage/install)
- [Node.js 下载](https://nodejs.org/en/download)、[Vela 网络请求支持表](https://iot.mi.com/vela/quickapp/zh/features/network/fetch.html)
