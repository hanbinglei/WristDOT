# PowerShell 7，在仓库根目录运行。需预先具备 Rust 与 wasm32-wasip2 目标。
$ErrorActionPreference='Stop'
$base='https://raw.githubusercontent.com/AstralSightStudios/AstroBox-Plugin-WIT/571123672aa40ac2e22202872b7f191dd94c6675'
$pin=@{
    'astrobox-psys-host-v4.wit'='3A738461E869D0EA71E6205335F6913C995856EEE193595B96296492C0B48770'
    'astrobox-psys-plugin-v4.wit'='F6424E862F152ADE521FA0814D5259D9B1329A48630E9B269CF07AAD1E4BBA8E'
}
[IO.Directory]::CreateDirectory("$PWD/build/wit/deps") | Out-Null
Copy-Item -LiteralPath companion-v4/world.wit -Destination build/wit/world.wit
foreach($name in $pin.Keys){
    $file="build/wit/deps/$name"
    if(!(Test-Path -LiteralPath $file)){Invoke-WebRequest "$base/deps/$name" -OutFile "$PWD/$file"}
    if((Get-FileHash -LiteralPath $file).Hash -ne $pin[$name]){throw "接口文件与锁定版本不同 $name"}
}
$previous=$env:CARGO_TARGET_WASM32_WASIP2_RUSTFLAGS
$target=if($env:CARGO_TARGET_DIR){$env:CARGO_TARGET_DIR}else{'build/target'}
try {
    $env:CARGO_TARGET_WASM32_WASIP2_RUSTFLAGS="--remap-path-prefix=$HOME=/build/home --remap-path-prefix=$PWD=/build/source $previous"
    cargo test --locked --manifest-path companion-v4/Cargo.toml --target-dir $target --release
    if($LASTEXITCODE){throw '插件测试失败'}
    cargo build --locked --manifest-path companion-v4/Cargo.toml --target-dir $target --target wasm32-wasip2 --release
    if($LASTEXITCODE){throw '插件编译失败'}
    Copy-Item -LiteralPath "$target/wasm32-wasip2/release/wristdot_link.wasm" -Destination build/link.wasm
}finally{
    $env:CARGO_TARGET_WASM32_WASIP2_RUSTFLAGS=$previous
}
