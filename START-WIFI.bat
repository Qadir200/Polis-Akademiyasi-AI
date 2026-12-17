@echo off
setlocal
cd /d "%~dp0"
title Polis Akademiyasi MVP - Wi-Fi
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Node.js 22.13 ve ya daha yeni versiya teleb olunur.
  pause
  exit /b 1
)
set "PORT=49213"
set "POLIS_LAN_PORT=49214"
set "POLIS_CONTENT_MODE=mvp"
set "POLIS_URL=http://127.0.0.1:%PORT%"
set "POLIS_LAN_HOST="
for /f %%a in ('powershell -NoProfile -Command "$a = Get-NetAdapter -Physical -ErrorAction SilentlyContinue | Where-Object { $_.Status -eq 'Up' -and $_.PhysicalMediaType -match '802\.11' }; $ip = $a | ForEach-Object { Get-NetIPAddress -InterfaceIndex $_.ifIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue } | Where-Object { $_.IPAddress -match '^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)' } | Select-Object -First 1; if ($ip) { $ip.IPAddress }"') do set "POLIS_LAN_HOST=%%a"
if not defined POLIS_LAN_HOST (
  echo Aktiv Wi-Fi baglantisinin sexsi IPv4 unvani tapilmadi.
  echo Komputeri Wi-Fi sebekesine qosun ^(VPN, WSL ve virtual adapterler nezere alinmir^), sonra bu fayli yeniden acin.
  echo Yalniz bu komputerde islemek ucun START-MVP.bat istifade edin.
  pause
  exit /b 1
)
for %%p in (%PORT% %POLIS_LAN_PORT%) do (
  for /f %%i in ('powershell -NoProfile -Command "(Get-NetTCPConnection -State Listen -LocalPort %%p -ErrorAction SilentlyContinue | Select-Object -First 1).OwningProcess"') do (
    echo DIQQET: %%p portunda artiq bir server isleyir. Proses nomresi: %%i
    echo Yeni server basladilmadi ve isleyen server baglanmadi.
    echo Kohne serverin penceresini baglayin, sonra bu fayli yeniden acin.
    pause
    exit /b 1
  )
)
if not exist .env echo XEBERDARLIQ: .env tapilmadi. AI ve WhatsApp acarlari yuklenmeyecek.
echo.
echo Telefonda bu unvani yazin: http://%POLIS_LAN_HOST%:%POLIS_LAN_PORT%/
echo Telefon bu komputerle eyni Wi-Fi sebekesinde olmalidir. Yalniz etibarli Wi-Fi-da istifade edin.
echo Elaqe sifrelenmir. AI aktivdirse, telefon suallari da odenisli API limitinden gedir.
echo Admin panel yalniz bu komputerde aciqdir: %POLIS_URL%/admin/
echo Komputer acik qalmalidir. Serveri dayandirmaq ucun bu pencerede Ctrl+C basin.
echo.
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "for ($i = 0; $i -lt 60; $i++) { try { if ((Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 '%POLIS_URL%/healthz').StatusCode -eq 200) { Start-Process '%POLIS_URL%/admin/'; break } } catch { }; Start-Sleep -Milliseconds 500 }" >nul 2>&1
node --env-file-if-exists=.env src\server.mjs
set "POLIS_EXIT_CODE=%ERRORLEVEL%"
if not "%POLIS_EXIT_CODE%"=="0" pause
exit /b %POLIS_EXIT_CODE%
