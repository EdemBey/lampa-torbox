@echo off
rem The Lampa server for Windows, in the portable zip and in the installer (tools/build-windows.sh, server/windows/setup.iss).
rem Lampa with the plugins at http://this-computer:8790; closing this window stops it, TorrServer included.
rem /autostart (the installer's start with Windows): no browser, and quiet when it already runs.
chcp 65001 >nul
cd /d "%~dp0"
rem Installed (installed.txt from the installer): Program Files is read-only, so what changes lives in the user's profile.
set "DATA=%~dp0data"
if exist "%~dp0installed.txt" set "DATA=%LOCALAPPDATA%\Lampa Server"
set "PATH=%~dp0bin;%PATH%"
set "PORT=8790"
set "LAMPA_DIR=%~dp0lampa"
set "CURL_IMPERSONATE=%~dp0bin\curl-impersonate.exe"
set "TORRSERVER=http://127.0.0.1:8090"
set "SMART_DIR=%TEMP%\lampa-smart"
set "TURBO_STATE=%DATA%\turbo.json"
set "ALLOHA_STATE=%DATA%\alloha_token"
set "TS_EXE=%~dp0bin\TorrServer.exe"
rem A second start would fail to bind and, on its way out, stop the first one's TorrServer: it opens Lampa instead.
powershell -nop -c "if (Get-NetTCPConnection -LocalPort 8790 -State Listen -EA 0) { exit 1 }" || (
  if /i not "%~1"=="/autostart" start "" http://localhost:8790
  exit /b 1
)
if not exist "%DATA%\torrserver" mkdir "%DATA%\torrserver"
if not exist "%DATA%\settings.txt" (
  echo # Tokens, if you have them: remove the # and put the value after =
  echo #ALLOHA_TOKEN=
  echo #TURBO_DOMAIN=
  echo #TURBO_ID=
) > "%DATA%\settings.txt"
rem what an earlier run left: a closed window does not always let it clean up
if exist "%SMART_DIR%" rd /s /q "%SMART_DIR%"

rem /b: TorrServer shares this window, so closing it stops TorrServer too. Only this computer reaches it, through the helper.
start "" /b bin\TorrServer.exe -i 127.0.0.1 -p 8090 -d "%DATA%\torrserver" -l "%DATA%\torrserver.log" >nul 2>nul
rem Lampa in the browser once the server answers
if /i not "%~1"=="/autostart" start "" /b powershell -nop -c "for ($i = 0; $i -lt 60; $i++) { try { (New-Object Net.Sockets.TcpClient '127.0.0.1', 8790).Close(); Start-Process 'http://localhost:8790'; break } catch { Start-Sleep 1 } }"

echo Lampa запускается. Если Windows спросит про доступ к сети - нажмите «Разрешить» (частные сети), иначе телевизор и телефон его не увидят.
echo.
echo   На этом компьютере:            http://localhost:8790
echo   С телефона или телевизора:     http://АДРЕС:8790, где АДРЕС - строка IPv4 вида 192.168.x.x (адреса 172.x не подходят):
ipconfig | findstr /c:"IPv4"
echo   В Media Station X (Start Parameter) - тот же адрес без http://, например 192.168.1.50:8790
echo   Токены Alloha и Turbo, если нужны: %DATA%\settings.txt
echo.
echo Пока это окно открыто, сервер работает. Закройте окно, чтобы остановить.
echo.
rem Optional, one per line in settings.txt (kept on update): ALLOHA_TOKEN=..., TURBO_DOMAIN=..., TURBO_ID=...
bin\node.exe "--env-file-if-exists=%DATA%\settings.txt" app\alloha.mjs
rem only this folder's TorrServer: one the user runs on their own stays
powershell -nop -c "Get-Process TorrServer -EA 0 | ? Path -eq $env:TS_EXE | Stop-Process -Force" >nul 2>nul
echo Сервер остановлен.
pause
