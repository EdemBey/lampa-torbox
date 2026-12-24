#!/bin/sh
# The Lampa server on a Mac without Docker (Docker on a Mac gives a container no GPU): the same Lampa, plugins and helper,
# with the smart stream encoded by VideoToolbox. Runs until Ctrl+C or until its Terminal window closes.
# Everything it downloads (node, ffmpeg, curl-impersonate, TorrServer, Lampa; each pinned by its sha256) and what it
# keeps (torrents, Turbo's approval) is in dist/mac; the settings are server/.env, as with Docker.
set -eu
cd "$(dirname "$0")/.."
ROOT=$PWD
DIR=$ROOT/dist/mac
BIN=$DIR/bin
PORT=8790
TPORT=18790 # not TorrServer's own 8090: the owner may run another one there
export PATH="$BIN:/usr/bin:/bin:/usr/sbin:/sbin:$PATH" # macOS's own sed and tar; ffmpeg and ffprobe for the helper and TorrServer's /ffp

[ "$(uname -s)" = Darwin ] || { echo "Это сервер для Mac. На Linux: server/start.sh"; exit 1; }
if curl -s -o /dev/null --max-time 2 "http://127.0.0.1:$PORT/"; then
  echo "Порт $PORT уже занят: сервер Lampa уже запущен (в другом окне или в Docker)."
  echo "Остановить тот, что в Docker: cd \"$ROOT/server\" && docker compose down"
  exit 1
fi

if curl -s -o /dev/null --max-time 2 "http://127.0.0.1:$TPORT/"; then echo "Порт $TPORT занят другой программой: он нужен серверу."; exit 1; fi

# hw.optional.arm64, not uname -m: a Terminal under Rosetta says x86_64 on Apple silicon
ARCH=x64
[ "$(sysctl -n hw.optional.arm64 2>/dev/null || true)" = 1 ] && ARCH=arm64
mkdir -p "$DIR/data/torrserver"
DL=$DIR/dl LAMPA=$DIR/lampa
. tools/mac-files.sh

log=$DIR/server.log
: > "$log"
rm -rf "$DIR/smart" # what an earlier run left: the smart stream's segments
# a helper that was killed leaves its paused ffmpeg behind
sweep() { pkill -9 -f "$(printf %s "$DIR/smart/" | sed 's/[][\.*^$+?(){}|]/\\&/g')" 2>/dev/null || true; }
stop() {
  trap - EXIT INT TERM HUP
  for p in "${node:-}" "${torr:-}" "${awake:-}"; do [ -z "$p" ] || kill "$p" 2>/dev/null || true; done
  sleep 1
  [ -z "${torr:-}" ] || kill -9 "$torr" 2>/dev/null || true # it can take long to leave its peers
  sweep
}
trap stop EXIT
trap 'echo; echo "Сервер остановлен."; exit 0' INT TERM HUP
# only this Mac reaches TorrServer (127.0.0.1), through the helper's /ts
torrents() { "$BIN/TorrServer" -i 127.0.0.1 -p $TPORT -d "$DIR/data/torrserver" >> "$log" 2>&1 & torr=$!; }
torrents
serve() {
  PORT=$PORT LAMPA_DIR=$DIR/lampa CURL_IMPERSONATE=$BIN/curl-impersonate TORRSERVER=http://127.0.0.1:$TPORT SMART_DIR=$DIR/smart \
    TURBO_STATE=$DIR/data/turbo.json ALLOHA_STATE=$DIR/data/alloha_token \
    "$BIN/node" "--env-file-if-exists=$ROOT/server/.env" "$ROOT/server/alloha.mjs" >> "$log" 2>&1 &
  node=$!
}
serve
caffeinate -s -w $$ &
awake=$! # a Mac on mains power does not fall asleep under a film on the TV

i=0
until curl -s -o /dev/null "http://127.0.0.1:$PORT/"; do
  i=$((i + 1))
  if [ "$i" -gt 30 ] || ! kill -0 "$node" 2>/dev/null; then echo "Сервер не запустился. Подробности: $log"; tail -5 "$log"; exit 1; fi
  sleep 1
done
ip=$(ipconfig getifaddr "$(route -n get default 2>/dev/null | awk '/interface:/{print $2}')" 2>/dev/null || ipconfig getifaddr en0 2>/dev/null || echo "<адрес этого Mac>")
echo
echo "Готово! Сервер работает, пока открыто это окно. Остановить: Ctrl+C."
echo "  Lampa в браузере (телефон, компьютер, телевизор в той же сети):  http://$ip:$PORT"
echo "  Media Station X на телевизоре, Start Parameter:                   $ip:$PORT"
echo "  Журнал: $log"

# what crashed is started again, as Docker does
while :; do
  sleep 2
  if ! kill -0 "$node" 2>/dev/null; then echo "Сервер упал, запускаю снова (журнал: $log)"; sweep; serve; fi
  if ! kill -0 "$torr" 2>/dev/null; then echo "TorrServer упал, запускаю снова (журнал: $log)"; torrents; fi
done
