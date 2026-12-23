#!/bin/sh
# Starts (or updates) the server: the published image (ghcr.io/edembey/lampax-web) when it can be pulled, a local build
# otherwise; with an Intel/AMD GPU (/dev/dri) or an NVIDIA one the GPU image is built here and the GPU passed through. Then it waits for
# the server and prints the addresses to open, in the browser and in Media Station X.
set -e
cd "$(dirname "$0")"

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker не установлен (или терминал открыт раньше, чем его поставили: закройте терминал и откройте снова)."
  echo "Установить: https://docs.docker.com/get-docker/"
  echo "(на Mac и Windows — Docker Desktop; на Linux: curl -fsSL https://get.docker.com | sudo sh), потом запустите это снова."
  exit 1
fi
if ! docker info >/dev/null 2>&1; then
  echo "Docker установлен, но не отвечает."
  echo "Mac и Windows: откройте Docker Desktop и подождите, пока он запустится."
  echo "Linux: sudo systemctl start docker; и запускайте через sudo (у обычного пользователя нет доступа к Docker)."
  exit 1
fi
if ! docker compose version >/dev/null 2>&1; then
  echo "Нет «docker compose». Обновите Docker: https://docs.docker.com/get-docker/"
  exit 1
fi

# The NVIDIA driver makes a /dev/dri node too, but VAAPI cannot encode on it: that one is not for the first branch.
# nvidia-smi can be there without a card it may use, hence -L; and the card can still be refused to a container
# (no NVIDIA Container Toolkit): then the server starts on the CPU.
if [ -e /dev/dri/renderD128 ] && [ "$(cat /sys/class/drm/renderD128/device/vendor 2>/dev/null)" != 0x10de ]; then
  RENDER_GID=$(stat -c %g /dev/dri/renderD128)
  export RENDER_GID
  echo "start.sh: GPU /dev/dri/renderD128 found (group $RENDER_GID), video is encoded on it"
  docker compose -f docker-compose.yml -f docker-compose.gpu.yml up -d --build "$@"
elif nvidia-smi -L >/dev/null 2>&1 && echo "start.sh: NVIDIA GPU found, giving it to the container" \
  && docker compose -f docker-compose.yml -f docker-compose.nvidia.yml up -d --build "$@"; then
  :
else
  echo "start.sh: no GPU a container can use, video is encoded on the CPU (an NVIDIA card needs the NVIDIA Container Toolkit)"
  if docker compose pull alloha; then
    docker compose up -d "$@"
  else
    echo "start.sh: the published image could not be pulled, building it here"
    docker compose up -d --build "$@"
  fi
fi

# The server answers in a few seconds, but its health check runs once a minute (server/Dockerfile): up to 3 minutes.
i=0
while [ "$i" -lt 90 ] && [ "$(docker inspect -f '{{.State.Health.Status}}' alloha 2>/dev/null)" != healthy ]; do
  i=$((i + 1))
  sleep 2
done
if [ "$(docker inspect -f '{{.State.Health.Status}}' alloha 2>/dev/null)" != healthy ]; then
  echo "Сервер не запустился за 3 минуты. Что случилось: docker compose logs alloha"
  exit 1
fi

# This machine's address on the home network: the one a TV reaches it at.
ip=$(ip route get 1.1.1.1 2>/dev/null | awk '{for (i = 1; i < NF; i++) if ($i == "src") { print $(i + 1); exit }}')
[ -n "$ip" ] || ip=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)
[ -n "$ip" ] || ip="<адрес этого компьютера>"
echo
echo "Готово! Сервер работает."
echo "  Lampa в браузере (телефон, компьютер, телевизор в той же сети):  http://$ip:8790"
echo "  Media Station X на телевизоре, Start Parameter:                   $ip:8790"
