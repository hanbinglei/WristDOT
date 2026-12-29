@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0" || exit /b 1
where node.exe >nul 2>nul
if errorlevel 1 (
  echo 未找到 Node.js。请先让 DOT 核对环境，暂时不用授权邮箱。
  pause
  exit /b 1
)
node.exe wrist.cjs setup
if errorlevel 1 (
  echo 未完成。请核对上方提示，不要发送私人网址。
  pause
  exit /b 1
)
echo 请核对上面的文件名，成品在 private-output 文件夹中。
pause
