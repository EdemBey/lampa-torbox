@echo off
rem Starts (or updates) the Lampa server on Windows with Docker Desktop: double-click this file.
chcp 65001 >nul
cd /d "%~dp0"
where docker >nul 2>nul || (
  echo Docker не установлен. Установите Docker Desktop: https://docs.docker.com/desktop/setup/install/windows-install/
  echo Потом запустите этот файл снова.
  pause
  exit /b 1
)
docker info >nul 2>nul || (
  echo Docker Desktop не запущен. Откройте его, подождите, пока он запустится, и запустите этот файл снова.
  pause
  exit /b 1
)
docker compose pull alloha || docker compose build alloha
docker compose up -d || (
  echo Не получилось запустить. Подробности: docker compose logs alloha
  pause
  exit /b 1
)
echo.
echo Готово! Сервер запускается, через минуту откройте в браузере:  http://localhost:8790
echo С телефона или телевизора: http://АДРЕС-КОМПЬЮТЕРА:8790. Адрес - строка IPv4 ниже вида 192.168.x.x, адреса 172.x не подходят:
ipconfig | findstr /c:"IPv4"
echo В Media Station X (Start Parameter) - тот же адрес без http://, например 192.168.1.50:8790
pause
