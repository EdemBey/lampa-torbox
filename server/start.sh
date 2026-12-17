#!/bin/sh
# `docker compose up -d` with the GPU passed through when the host has one; without a GPU it is the plain CPU setup.
set -e
cd "$(dirname "$0")"
files="-f docker-compose.yml"
if [ -e /dev/dri/renderD128 ]; then
  RENDER_GID=$(stat -c %g /dev/dri/renderD128)
  export RENDER_GID
  files="$files -f docker-compose.gpu.yml"
  echo "start.sh: GPU /dev/dri/renderD128 found (group $RENDER_GID), video is encoded on it"
else
  echo "start.sh: no /dev/dri, video is encoded on the CPU"
fi
# shellcheck disable=SC2086
exec docker compose $files up -d --build "$@"
