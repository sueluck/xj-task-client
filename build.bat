@echo off
chcp 65001 >nul
cd /d "%~dp0"

set "ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/"
set "ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/"
set "ELECTRON_CACHE=C:\Users\sue\AppData\Local\electron\Cache2"
set "CSC_IDENTITY_AUTO_DISCOVERY=false"

if not exist "%ELECTRON_CACHE%" mkdir "%ELECTRON_CACHE%"

set "ELECTRON_ZIP=%ELECTRON_CACHE%\electron-v42.3.2-win32-x64.zip"
if exist "%ELECTRON_ZIP%" (
  echo [OK] 已找到本地 Electron: %ELECTRON_ZIP%
) else (
  echo [!!] 未找到 %ELECTRON_ZIP%
  echo     请确认文件名必须是 electron-v42.3.2-win32-x64.zip
  pause
  exit /b 1
)

echo 使用缓存目录: %ELECTRON_CACHE%
echo.

if exist "C:\soft\env\nodejs\npm.cmd" (
  call "C:\soft\env\nodejs\npm.cmd" run build
) else (
  call npm run build
)

pause
