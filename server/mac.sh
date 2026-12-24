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

# file url sha256: downloaded once; a changed pin downloads again
get() {
  [ -f "$DIR/dl/$1" ] && echo "$3  $DIR/dl/$1" | shasum -a 256 -c --status && return 0
  echo "Скачиваю $1"
  curl -fL --progress-bar "$2" -o "$DIR/dl/$1.part"
  echo "$3  $DIR/dl/$1.part" | shasum -a 256 -c --status || { echo "Файл $1 скачался неверно, запустите снова."; rm -f "$DIR/dl/$1.part"; exit 1; }
  mv "$DIR/dl/$1.part" "$DIR/dl/$1"
}
mkdir -p "$DIR/dl" "$BIN" "$DIR/data/torrserver"
NODE=https://nodejs.org/dist/v24.24.0/node-v24.24.0-darwin
CURLI=https://github.com/lexiforest/curl-impersonate/releases/download/v2.3.2/curl-impersonate-v2.3.2
TORR=https://github.com/YouROK/TorrServer/releases/download/MatriX.152/TorrServer-darwin
FF=https://github.com/eugeneware/ffmpeg-static/releases/download/b6.1.1 # static, with libx264 and VideoToolbox
# hw.optional.arm64, not uname -m: a Terminal under Rosetta says x86_64 on Apple silicon
if [ "$(sysctl -n hw.optional.arm64 2>/dev/null || true)" = 1 ]; then
  get node.tgz $NODE-arm64.tar.gz a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14
  get curl-impersonate.tgz $CURLI.arm64-macos.tar.gz 638ed43cc93cb5da91f794ff23fce1735fec3dc5c09ee87cc499d802c25d2d35
  get TorrServer ${TORR}-arm64 d1c2454355fb75382252b346782da9d0ae0681d2d570c7aa976fc5bf3a3bdf20
  get ffmpeg.gz $FF/ffmpeg-darwin-arm64.gz 8923876afa8db5585022d7860ec7e589af192f441c56793971276d450ed3bbfa
  get ffprobe.gz $FF/ffprobe-darwin-arm64.gz d986a8ec7b030899fe66a8a288ed809a3543338705a3ce178cfb85869c5d80be
else
  get node.tgz $NODE-x64.tar.gz 584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272
  get curl-impersonate.tgz $CURLI.x86_64-macos.tar.gz 4e9fe855a34d011de88bf216c196f6957624526678b99b4f2135acc9ffa8c156
  get TorrServer ${TORR}-amd64 59ec93b885b99750e8959127bb2df6958b1f0f0832f75acaf686552ffc1601f0
  get ffmpeg.gz $FF/ffmpeg-darwin-x64.gz 929b375c1182d956c51f7ac25e0b2b0411fb01f6f407aa15c9758efeb4242106
  get ffprobe.gz $FF/ffprobe-darwin-x64.gz d4da574d6e2e197bd259b47d69cf262df9e312af24ad960444f6d806d3d4c186
fi
get lampa.tgz https://codeload.github.com/yumata/lampa/tar.gz/a299315ae0c738e86c22c4b394dbddd7418cc699 74e8d41f75fd00525dcff8c95a616b9e497952307a26c1bfc79ab2f87a42cbaf

tar xzf "$DIR/dl/node.tgz" -C "$BIN" --strip-components=2 '*/bin/node'
tar xzf "$DIR/dl/curl-impersonate.tgz" -C "$BIN" curl-impersonate
for f in ffmpeg ffprobe; do gunzip -c "$DIR/dl/$f.gz" > "$BIN/$f"; done
cp "$DIR/dl/TorrServer" "$BIN/"
chmod 755 "$BIN"/*

# Lampa and the plugin bundle, as the Dockerfile's lampa stage: made again at every start, so an update is picked up
rm -rf "$DIR/lampa"
mkdir -p "$DIR/lampa/plugins"
tar xzf "$DIR/dl/lampa.tgz" -C "$DIR/lampa" --strip-components=1
node tools/build-ultra.mjs >/dev/null
mv ultra.js "$DIR/lampa/ultra.js"
: > "$DIR/lampa/personal.lampa"
sed -i '' 's|</head>|<script src="./defaults.js"></script></head>|' "$DIR/lampa/index.html"
grep -q 'defaults.js' "$DIR/lampa/index.html"
cp server/lampa-modification.js "$DIR/lampa/plugins/modification.js"
cp server/lampa-defaults.js "$DIR/lampa/defaults.js"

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
