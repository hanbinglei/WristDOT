# Building the universal preview

[简体中文](BUILD.md) · [User setup](../workflow/README.en.md)

The release ZIP includes a prebuilt band app and AstroBox API Level 4 plugin. These steps are for maintainers rebuilding from source. Use an isolated checkout on Windows x64 with PowerShell 7, Node.js 24, Rust 1.96 and the wasm32-wasip2 target. Use an ASCII path without spaces. If the GNU linker has trouble with the checkout path, point CARGO_TARGET_DIR at a separate ASCII build directory.

From the repository root, run the following commands. The first build downloads dependencies. The plugin build checks the hashes of the pinned [AstroBox WIT files](https://github.com/AstralSightStudios/AstroBox-Plugin-WIT/tree/571123672aa40ac2e22202872b7f191dd94c6675). Review third-party notices in companion-v4/NOTICES.txt when updating dependencies.

```powershell
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm ci --prefix engine --ignore-scripts --no-audit --no-fund
$env:NODE_PATH=(Get-Item -LiteralPath engine/node_modules).FullName
pwsh -NoProfile -File tools/build-link.ps1
npm run build:universal
npm run package:universal
node tools/check-release.cjs
```

The preview builder creates and removes a temporary signing key. An independently rebuilt RPK may require a fresh installation. The universal app shares the personal client's keyboard, session handling, transport and Google scripts. It stores the deployment URL after setup.

Rust tests cover the API 4 plugin's message states. JavaScript integration tests use the API 5 reference implementation in companion/ and a mock host. Test Bluetooth messages, host permissions and reconnection on real hardware. Start by checking cancellation, expiry and mismatched codes without authorizing Gmail. Then follow the user guide for an optional live exchange.
