# WristDOT · 腕上DOT

[English](README.md) · **简体中文**

在小米手环 9 Pro 上用九键写一个问题，确认后发给自己的 DOT，再抬腕读回信。消息通过自己部署的 Google Apps Script 和 Gmail 往返。手机负责联网，配置完成后电脑可以关机。

**[通用版 ZIP · 0.6.1 预览](https://github.com/hanbinglei/WristDOT/releases/download/v0.6.1-preview.1/WristDOT-0.6.1-preview.1-EN-ZH.zip)**　·　[个人编译版 ZIP · 0.5.14 R2](https://github.com/hanbinglei/WristDOT/releases/download/v0.6.1-preview.1/WristDOT-Workflow-0.5.14-Dot-R2-EN-ZH.zip)　·　[版本与校验](https://github.com/hanbinglei/WristDOT/releases/tag/v0.6.1-preview.1)

<p align="center">
  <img src="docs/home.png" width="28%" alt="腕上DOT 首页，可选的 DOT 来信入口已开启">
  <img src="docs/keys.png" width="28%" alt="按 5 和 3 输入进度">
  <img src="docs/reply.png" width="28%" alt="分屏阅读模拟回信">
</p>

**通用预览版 0.6.1 / v42 与个人编译版 0.5.14 / v41** 已配对时直达首页，连接中可以输入。点「核对」交给个人服务检查，确认发送后约 25 秒自动查回信。熄屏暂停新查询，页面存活时保留输入最多 5 分钟。重新打开可点「查回信」。详见 [日常流程与统一验收清单](docs/DAILY.md)。

<p align="center">早期版本离线演示 · 小米手环 9 Pro · 336 × 480</p>

## 开始使用

把上方任选一个原始 ZIP 拖给自己的 Dot，复制包内 [PROMPT.txt](workflow/PROMPT.txt) 的全文，或直接发下面这句话。对话里就能看进度，首次登录、账号授权、核对地址和设备确认由本人完成。

> 请先读包内 README.md，帮我配置腕上DOT。请在对话里画出进度，逐步讲解用途、风险和撤销方式，能代办的请代办，需要我操作时只说下一件事。

| 选哪个包 | 安装与配置 | 验证范围 |
| --- | --- | --- |
| [通用版](universal/README.md) | 每人安装同一个 RPK，用包内的 AstroBox Link 插件把本人服务地址同步到手环。佩戴者免编译。 | 9 Pro 预览，面向 AstroBox API 4。已做编译和离线测试，首次使用先试连，真机互联待验证。 |
| [个人编译版 R2](workflow/README.md) | Dot 协助在本机试编译、生成个人 RPK。需要 Node.js 和 npm。保留手动操作指引。 | 使用 0.5.14 客户端，适合插件不可用时。已有用户可继续使用原版。 |

预览版使用临时签名，升级时可能需要重新安装和配对。卸载前请先锁定旧会话。

两条路线都要求拥有专属邮箱的个人 DOT，ChatGPT 登录邮箱与 Gmail 或 Google Workspace 主地址一致，有权限创建匿名网络应用。每人独立部署、独立授权。Dot 如果只能读附件，会改为逐步指导。无法打开 ZIP 时，在本地解压，把 README.md 交给它。GitHub 自动生成的 Source code 供开发使用。

## 手环上的操作

| 想做什么 | 操作 |
| --- | --- |
| 用中文提问 | 点「问 DOT」。按 5、3 选「进度」。支持简拼、全拼和混拼，横滑换候选，上划选词。也能输入英文和数字。 |
| 发出消息 | 点「核对」让个人服务检查草稿，确认内容后点一次「确认发送」。回执中断时查原消息，避免重复投递。 |
| 等待回信 | 提交后约 25 秒开始自动查询，前台最多等 3 分钟。熄屏暂停，离开等待页后停止。点「立即刷新」可先查一次。 |
| 读长回复 | 在「收件箱」打开原消息，上下滑动翻页。可选的「DOT 来信」还能查看指定 DOT 主动发来的提醒。 |
| 配对一次用一天 | 在私人编辑器首次激活时选 `activateMyBand24h`。短时模式用 `activateMyBand`，有效期 30 分钟。只运行其中一个。 |

## 隐私与兼容性

- 每位使用者都要建立自己的服务。Google 授权包括读取整个邮箱及代表本人发信。脚本把目标固定为一个 DOT，独立来信默认关闭。网络应用以本人身份执行，公开入口可能被他人调用或消耗配额。请先阅读[权限与风险](SECURITY.md)。
- 通用 RPK 不含个人地址。个人编译的 RPK 含私人服务地址，请留在自己设备上。手环丢失时尽快运行 `lockMyBand`。
- 通用版标识为 `org.wristdot.link`，个人版标识为 `org.wristdot.band`。与其他标识的版本分开安装，旧配对不会自动迁移。当前版本针对 9 Pro 竖屏设计。手机系统、固件和锁屏状态会影响联网，iPhone 组合仍需实测。
- 这是独立开发的实验项目。请在允许使用可穿戴设备通讯的场景中使用。客户端不采集语音，时间提示使用日本时间。

## 开发与验证

推荐 Node.js 24。仓库根目录的构建依赖只有 adm-zip。以下命令会生成配置包，并使用虚构消息离线跑完配对、输入、等待、收信和撤销。

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
```

只生成配置包可执行 `npm run package`。输出为 `dist/WristDOT-Workflow-0.5.14-Dot-R2-EN-ZH.zip` 和 SHA-256 校验文件。正式配置请解压到新的私人目录，避免将个人输出混入源码。

| 目录 | 内容 |
| --- | --- |
| `universal/`、`companion-v4/` | [通用版构建](universal/BUILD.md)、同步页和 API 4 插件。companion/ 为 API 5 实验源代码，仅用于开发。 |
| `client/` | Vela 页面、九键、词表、会话和通信。网址与存储槽在个人构建时替换。 |
| `google/` | 公开部署的服务代码与最小项目清单。 |
| `private/` | 仅供本人放入私人编辑稿的管理函数模板，正式部署中不包含这些函数。 |
| `workflow/`、`engine/` | 收件方配置向导、离线演练和 Vela 编译依赖锁文件。 |
| `tools/`、`tests/` | 词表生成、配置包构建和回归测试。 |

拼音基础表由 `tools/pinyin.ps1` 调用 Windows ICU 对 GB2312 汉字逐字注音生成，另有本地多音字及词序调整。编译工具不随配置包分发，依赖版本及参考资料见[来源说明](workflow/SOURCES.md)。
