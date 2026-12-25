#!/bin/sh
# Installs or updates the Lampa server in ~/lampa-torbox (LAMPA_DIR to change it) and starts it: one command for both.
#   curl -fsSL https://edembey.github.io/lampa-torbox/install.sh | sh      (Linux: | sudo sh, then the folder is /root/lampa-torbox)
#   ... | sh -s mac      a Mac without Docker (server/mac.sh): encodes video on the Mac's GPU
# Without git the repository's archive is unpacked over the folder; server/.env and server/wireproxy.conf are not in
# it, so they stay. All in main, called on the last line: a half-downloaded script runs nothing.
set -e

main() {
  DIR="${LAMPA_DIR:-$HOME/lampa-torbox}"
  REPO=https://github.com/EdemBey/lampa-torbox

  # A server already started from another folder (an earlier git clone): this one would replace its containers
  # without its .env and wireproxy.conf.
  other=$(docker inspect -f '{{ index .Config.Labels "com.docker.compose.project.working_dir" }}' alloha 2>/dev/null || true)
  if [ "${1:-}" != mac ] && [ -n "$other" ] && [ "$other" != "$DIR/server" ]; then
    echo "Сервер уже установлен в $other. Обновите его там:"
    echo "  cd \"$other\" && git pull && ./start.sh"
    exit 1
  fi

  # git --version, not command -v: a fresh Mac has a git that only offers to install the developer tools
  if [ -d "$DIR/.git" ] && git --version >/dev/null 2>&1; then
    echo "Обновляю $DIR"
    git -C "$DIR" pull --ff-only -q
  elif [ ! -e "$DIR" ] && git --version >/dev/null 2>&1; then
    echo "Скачиваю в $DIR"
    git clone -q --depth 1 "$REPO.git" "$DIR"
  else
    echo "Скачиваю в $DIR"
    tmp=$(mktemp -d)
    if command -v curl >/dev/null 2>&1; then
      curl -fsSL "$REPO/archive/refs/heads/master.tar.gz" | tar -xz -C "$tmp"
    else
      wget -qO- "$REPO/archive/refs/heads/master.tar.gz" | tar -xz -C "$tmp"
    fi
    mkdir -p "$DIR"
    cp -R "$tmp"/lampa-torbox-master/. "$DIR"/
    rm -rf "$tmp"
  fi

  if [ "${1:-}" = mac ]; then exec sh "$DIR/server/mac.sh"; fi
  exec sh "$DIR/server/start.sh"
}

main "$@"
