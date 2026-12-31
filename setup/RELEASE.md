# 腕上DOT 发布签名与首次关联

## 0.6.5 / v46

安装者使用[同一个 RPK 和配置包](temporary/README.md)。手环标识保持 `org.wristdot.link`，个人地址仍在 `wd.link.v1`。当前发布入口为 `npm run build:temporary` 和 `npm run package:temporary`。构建器在副本上更新版本号，旧的固定站演练、插件回归命令使用独立版本号与临时签名，勿分发回归包。

### 签名连续性

- 维护者使用 Windows 和 PowerShell 7。密钥由当前 Windows 用户的 [DPAPI](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.dataprotectionscope) 保护，保存在 `%USERPROFILE%\AppData\Local\WristDOT\signing\org.wristdot.link.dpapi`。同一 Windows 账号下运行的代码也可能解密。不要在不可信的代码或依赖环境中使用发布签名。构建时临时产生明文 PEM，正常退出会清理。若进程异常终止，请检查本次专属临时目录。
- 公开指纹见 [release-cert.sha256](../tools/release-cert.sha256)。构建和打包均检查包内证书。核对证书指纹是检查签名身份连续性的一步，还需从可信渠道核对整个 RPK 的 SHA-256。勿仅凭包内清单信任下载文件。
- `Init` 只用于全新签名且没有指纹时。缺失或不匹配会中止发布。不得删除指纹、自动换签或以测试包代替发布包。0.6.4 及更早版本使用临时证书，不能保证覆盖安装。0.6.5 起需保持包名、证书、递增版本号和存储格式。实际升级仍受固件和安装器影响。
- 更换电脑或重装系统前，在可信离线介质上备份，手动输入独立的长密码。只复制 DPAPI 文件可能无法恢复。在新电脑使用同一份公开指纹恢复。以下盘符仅为示例。不要在聊天里传递文件或密码。

```powershell
pwsh -NoProfile -File tools/release-key.ps1 -Action Backup -BackupPath E:\WristDOT-backup.pfx
pwsh -NoProfile -File tools/release-key.ps1 -Action Restore -BackupPath E:\WristDOT-backup.pfx
```

### 设备登记与撤销

取码权限、可选的永久信任和普通会话分别校验。设备凭证只用于申请及验证邮箱配对码，服务端保存摘要并绑定到个人账号和 DOT。每个私人服务允许一个有效登记。该凭证可被复制，无法证明硬件身份。四位配对码和邮箱授权信息不会放进 RPK。

首次登记只在激活或本人重新开放后的 15 分钟可用。该窗口内知道地址的人可能尝试取码。邮箱验证成功后，服务关闭窗口并撤销先前未用的登记申请。普通配对到期和退出后仍保留取码登记。换机与丢失时使用私人脚本的 `lockMyBand`，随后按需运行 `openMyBandRegistration`。八位电脑码用于本人恢复登记。旧客户端或服务需要同时升级。

### 免输网址方案

| 入口 | 首次操作 | 条件与代价 |
| --- | --- | --- |
| 随包临时站 | 在手环输入临时站标识，电脑填六位码 | 无需维护固定站。每次 [Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) 都有临时域名，适合测试，公网和真机尚未验证。 |
| 预设地址加临时站回退 | 在手环点「获取设备码」，网页填六位码，也可选临时站 | 已在同一客户端离线模拟。需要维护可信 HTTPS 入口，运营方会接触个人部署地址。当前分发包没有预设该地址。 |
| 只下载临时站标识 | 电脑先登记站点，手环用短码查找它 | 仍需要稳定的发现服务，还要验证标识来源和到期，增加一次中转，暂不采用。 |

六位码只在生成它的服务内有意义。随机临时域名、相同安装包、零固定服务这三个条件同时存在时，手环仍要通过某个渠道获得站点标识。现阶段优先保留临时站。双入口开发原型由 `source('temporary', relay)` 生成，普通命令不注入地址。启用前需确认域名控制和维护计划，按[服务部署边界](BUILD.md)审查，再用虚构信息、真实代理和真机验证。不得自动连接未选择的服务。

### 实机检查

1. 记录安装前版本、服务地址末八位是否匹配和配对状态，不记录地址或凭证。覆盖失败先停下，未经许可不要卸载。
2. 同签名高版本覆盖后重开，检查是否跳过临时站。核对正常会话、永久信任和退出后重新取码。手机恢复运动健康后关闭 AstroBox。
3. 在可控测试账号撤销设备，确认旧凭证不能取码、续期或读信。重新登记后验证只有当前设备能申请。实机验证由佩戴者安排。
