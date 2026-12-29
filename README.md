# WristDOT · 腕上DOT

在小米手环 9 Pro 上用九键写一个问题，确认后发给自己的 DOT，再抬腕读回信。消息通过自己部署的 Google Apps Script 和 Gmail 往返。手机负责联网，配置完成后电脑可以关机。

**[下载 0.5.13 配置包](https://github.com/hanbinglei/WristDOT/releases/download/v0.5.13/WristDOT-Workflow-0.5.13.zip)**　·　[首次配置](workflow/START_HERE.md)　·　[给 DOT 的工作流](workflow/WORKFLOW.md)　·　[排障与撤销](workflow/RECOVERY.md)

<p align="center">
  <img src="docs/home.png" width="28%" alt="腕上DOT 首页，可选的 DOT 来信入口已开启">
  <img src="docs/keys.png" width="28%" alt="按 5 和 3 输入进度">
  <img src="docs/reply.png" width="28%" alt="分屏阅读模拟回信">
</p>

<p align="center">离线演示画面 · 小米手环 9 Pro · 336 × 480</p>

## 开始使用

需要具备专属邮箱的个人 DOT、与 ChatGPT 登录地址一致的 Gmail 或 Google Workspace 主地址，以及已连接小米运动健康的手环。首次配置需要一台能运行 Node.js 和安装手环应用的电脑。工作区账号还需允许相应的 Google 服务和匿名网络应用。

1. 在 [Releases](https://github.com/hanbinglei/WristDOT/releases) 下载文件名以 **WristDOT-Workflow** 开头的 ZIP。GitHub 自动提供的 Source code 是开发源码。
2. 把完整配置包交给自己的 DOT，或解压到电脑上的独立目录。Windows 用户可双击 `Start-Windows.cmd`，配合 `START.html` 完成五步配置。
3. 在自己的 Google 账号中建立独立服务，按向导生成专属 RPK，再用 AstroBox 安装到手环。恢复手机连接后，点「获取配对码」，在三分钟内填入本人邮箱收到的四位数。

可以把下面这段话连同配置包交给 DOT。

> 请先读 START_HERE.md 和 WORKFLOW.md，检查我的电脑并离线演练，然后协助我配置腕上DOT。安装、账号授权、公开部署和真实发信前请让我确认。私人地址和配对码由我在本地填写。

## 手环上的操作

| 想做什么 | 操作 |
| --- | --- |
| 用中文提问 | 点「问 DOT」。按 5、3 选「进度」。支持简拼、全拼和混拼，横滑换候选，上划选词。也能输入英文和数字。 |
| 发出消息 | 点「完成」后检查草稿，核对内容再点「确认发送」。回执中断时查原消息，避免重复投递。 |
| 等待回信 | 点「等回信 3 分钟」。从提交起约 25 秒开始查询，离开等待页后停止。点「立即刷新」可先查一次。 |
| 读长回复 | 在「收件箱」打开原消息，上下滑动翻页。可选的「DOT 来信」还能查看指定 DOT 主动发来的提醒。 |
| 配对一次用一天 | 在私人编辑器首次激活时选 `activateMyBand24h`。短时模式用 `activateMyBand`，有效期 30 分钟。只运行其中一个。 |

## 隐私与兼容性

- 每位使用者都要建立自己的服务。Google 授权包括读取整个邮箱及代表本人发信。脚本把目标固定为一个 DOT，独立来信默认关闭。网络应用以本人身份执行，公开入口可能被他人调用或消耗配额。请先阅读[权限与风险](SECURITY.md)。
- 公开配置包不含预先绑定的安装包。成品 RPK 含私人服务地址，请留在自己设备上。手环丢失时尽快运行 `lockMyBand`。
- 公开版应用标识为 `org.wristdot.band`。与其他标识的版本分开安装，旧配对不会自动迁移。当前版本针对 9 Pro 竖屏设计。手机系统、固件和锁屏状态会影响联网，iPhone 组合仍需实测。
- 这是独立开发的实验项目。请在允许使用可穿戴设备通讯的场景中使用。客户端不采集语音，时间提示使用日本时间。

## 开发与验证

推荐 Node.js 24。仓库根目录的构建依赖只有 adm-zip。以下命令会生成配置包，并使用虚构消息离线跑完配对、输入、等待、收信和撤销。

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
```

只生成配置包可执行 `npm run package`。输出为 `dist/WristDOT-Workflow-0.5.13.zip` 和 SHA-256 校验文件。正式配置请解压到新的私人目录，避免将个人输出混入源码。

| 目录 | 内容 |
| --- | --- |
| `client/` | Vela 页面、九键、词表、会话和通信。网址与存储槽在个人构建时替换。 |
| `google/` | 公开部署的服务代码与最小项目清单。 |
| `private/` | 仅供本人放入私人编辑稿的管理函数模板，正式部署中不包含这些函数。 |
| `workflow/`、`engine/` | 收件方配置向导、离线演练和 Vela 编译依赖锁文件。 |
| `tools/`、`tests/` | 词表生成、配置包构建和回归测试。 |

拼音基础表由 `tools/pinyin.ps1` 调用 Windows ICU 对 GB2312 汉字逐字注音生成，另有本地多音字及词序调整。编译工具不随配置包分发，依赖版本及参考资料见[来源说明](workflow/SOURCES.md)。
