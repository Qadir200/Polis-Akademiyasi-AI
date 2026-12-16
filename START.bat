@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Node.js 22.13 ve ya daha yeni versiya teleb olunur.
  pause
  exit /b 1
)
if /I "%~1"=="--with-env" (
  node --env-file-if-exists=.env src\server.mjs
) else (
  node src\server.mjs
)
set "POLIS_EXIT_CODE=%ERRORLEVEL%"
if not "%POLIS_EXIT_CODE%"=="0" pause
exit /b %POLIS_EXIT_CODE%
