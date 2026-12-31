# 通用版开发与验收

佩戴者直接下载原始 ZIP。下面是维护者的构建流程。0.6.1-preview.1 共用 0.5.14 的九键、会话、Google 传输和脚本。tools/universal.cjs 在临时目录生成独立应用，使用一次性自签名，清理临时签名，后续构建不能保证覆盖安装。

Windows x64，PowerShell 7，Node.js 24，Rust 1.96 与 wasm32-wasip2。建议用无空格的英文目录，GNU 链接器在部分中文路径下可能失败，可把 CARGO_TARGET_DIR 指向独立的英文构建目录。首次构建需要联网获取锁定依赖。tools/build-link.ps1 下载并校验两份 [AstroBox WIT](https://github.com/AstralSightStudios/AstroBox-Plugin-WIT/tree/571123672aa40ac2e22202872b7f191dd94c6675) 接口文件，已缓存可复用。依赖更新时重新核对 companion-v4/NOTICES.txt。

    npm ci --ignore-scripts --no-audit --no-fund
    npm test
    npm ci --prefix engine --ignore-scripts --no-audit --no-fund
    $env:NODE_PATH=(Get-Item -LiteralPath engine/node_modules).FullName
    pwsh -NoProfile -File tools/build-link.ps1
    npm run build:universal
    npm run package:universal
    node tools/check-release.cjs

正式打包只选 companion-v4 的 API 4 组件。参阅 [接口等级](https://abox.run/docs/plugin-development/v2/general/apilevel)、[API 4 异步接口](https://abox.run/docs/plugin-development/v4/whats-new)、[互联事件](https://abox.run/docs/plugin-development/v5/host-api/device) 和 [Vela interconnect](https://iot.mi.com/vela/quickapp/zh/features/network/interconnect.html)。companion/ 是另一套 API 5 参考实现，未放入发布包。JS 集成测试使用该参考插件和模拟宿主，Rust 单测覆盖出货插件的消息状态。两者都未验证实际宿主事件格式、手环权限或连接质量。

真机验收先依次测试拒绝错误编号、取消、超时、重新握手。可用无效的虚构部署地址测试保存与重开，通过未配对页「服务」核对末八位后直接重设，跳过取码。统一实机验收见 [日常流程与验收清单](../docs/DAILY.md)。再按 README.md 完成本人的独立部署、授权和自愿的往返测试。记录设备型号、固件、手机系统、AstroBox 版本和步骤结果，不收集地址或正文。
