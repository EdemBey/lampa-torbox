#!/bin/sh
# Starts the server: the published image (ghcr.io/edembey/lampax-web) when it can be pulled, a local build otherwise;
# with an Intel/AMD GPU (/dev/dri) the GPU image is built here and the GPU passed through.
set -e
cd "$(dirname "$0")"
if [ -e /dev/dri/renderD128 ]; then
  RENDER_GID=$(stat -c %g /dev/dri/renderD128)
  export RENDER_GID
  echo "start.sh: GPU /dev/dri/renderD128 found (group $RENDER_GID), video is encoded on it"
  # shellcheck disable=SC2086
  exec docker compose -f docker-compose.yml -f docker-compose.gpu.yml up -d --build "$@"
fi
echo "start.sh: no /dev/dri, video is encoded on the CPU"
if docker compose pull alloha; then
  exec docker compose up -d "$@"
fi
echo "start.sh: the published image could not be pulled, building it here"
exec docker compose up -d --build "$@"
