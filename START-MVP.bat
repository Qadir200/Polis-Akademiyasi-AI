@echo off
setlocal
cd /d "%~dp0"
title Polis Akademiyasi MVP
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Node.js 22.13 ve ya daha yeni versiya teleb olunur.
  pause
  exit /b 1
)
set "PORT=49213"
set "POLIS_CONTENT_MODE=mvp"
set "POLIS_URL=http://127.0.0.1:%PORT%"
set "POLIS_OLD_PID="
for /f %%p in ('powershell -NoProfile -Command "(Get-NetTCPConnection -State Listen -LocalPort %PORT% -ErrorAction SilentlyContinue | Select-Object -First 1).OwningProcess"') do set "POLIS_OLD_PID=%%p"
if defined POLIS_OLD_PID (
  echo DIQQET: %PORT% portunda artiq bir server isleyir. Proses nomresi: %POLIS_OLD_PID%
  echo Yeni server basladilmadi ve isleyen server baglanmadi.
  echo Kohne serverin penceresini baglayin, sonra bu fayli yeniden acin.
  pause
  exit /b 1
)
if not exist .env echo XEBERDARLIQ: .env tapilmadi. AI ve WhatsApp acarlari yuklenmeyecek.
echo Qeyd: AI admin panelde aktivdirse, suallar odenisli API cagirisi yarada biler.
echo Serveri dayandirmaq ucun bu pencerede Ctrl+C basin.
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "for ($i = 0; $i -lt 60; $i++) { try { if ((Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 '%POLIS_URL%/healthz').StatusCode -eq 200) { Start-Process '%POLIS_URL%/admin/'; break } } catch { }; Start-Sleep -Milliseconds 500 }" >nul 2>&1
node --env-file-if-exists=.env src\server.mjs
set "POLIS_EXIT_CODE=%ERRORLEVEL%"
if not "%POLIS_EXIT_CODE%"=="0" pause
exit /b %POLIS_EXIT_CODE%
