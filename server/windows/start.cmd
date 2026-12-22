@echo off
rem The portable Lampa server for Windows (tools/build-windows.sh puts this in the zip): double-click, nothing to install.
rem Lampa with the plugins at http://this-computer:8790; closing this window stops it, TorrServer included.
chcp 65001 >nul
cd /d "%~dp0"
set "PATH=%~dp0bin;%PATH%"
set "PORT=8790"
set "LAMPA_DIR=%~dp0lampa"
set "CURL_IMPERSONATE=%~dp0bin\curl-impersonate.exe"
set "TORRSERVER=http://127.0.0.1:8090"
set "SMART_DIR=%TEMP%\lampa-smart"
set "TURBO_STATE=%~dp0data\turbo.json"
set "ALLOHA_STATE=%~dp0data\alloha_token"
set "TS_EXE=%~dp0bin\TorrServer.exe"
rem A second start would fail to bind and, on its way out, stop the first one's TorrServer.
powershell -nop -c "if (Get-NetTCPConnection -LocalPort 8790 -State Listen -EA 0) { exit 1 }" || (
  echo Сервер уже запущен в другом окне. Адрес: http://localhost:8790
  pause
  exit /b 1
)
if not exist data\torrserver mkdir data\torrserver
if not exist data\settings.txt (
  echo # Tokens, if you have them: remove the # and put the value after =
  echo #ALLOHA_TOKEN=
  echo #TURBO_DOMAIN=
  echo #TURBO_ID=
) > data\settings.txt
rem what an earlier run left: a closed window does not always let it clean up
if exist "%SMART_DIR%" rd /s /q "%SMART_DIR%"

rem /b: TorrServer shares this window, so closing it stops TorrServer too. Only this computer reaches it, through the helper.
start "" /b bin\TorrServer.exe -i 127.0.0.1 -p 8090 -d "%~dp0data\torrserver" -l "%~dp0data\torrserver.log" >nul 2>nul

echo Lampa запускается. Если Windows спросит про доступ к сети - нажмите «Разрешить» (частные сети), иначе телевизор и телефон его не увидят.
echo.
echo   На этом компьютере:            http://localhost:8790
echo   С телефона или телевизора:     http://АДРЕС:8790, где АДРЕС - строка IPv4 вида 192.168.x.x (адреса 172.x не подходят):
ipconfig | findstr /c:"IPv4"
echo   В Media Station X (Start Parameter) - тот же адрес без http://, например 192.168.1.50:8790
echo.
echo Пока это окно открыто, сервер работает. Закройте окно, чтобы остановить.
echo.
rem Optional, one per line in data\settings.txt (kept on update with data): ALLOHA_TOKEN=..., TURBO_DOMAIN=..., TURBO_ID=...
bin\node.exe --env-file-if-exists=data\settings.txt app\alloha.mjs
rem only this folder's TorrServer: one the user runs on their own stays
powershell -nop -c "Get-Process TorrServer -EA 0 | ? Path -eq $env:TS_EXE | Stop-Process -Force" >nul 2>nul
echo Сервер остановлен.
pause
