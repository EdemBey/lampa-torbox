# shellcheck shell=sh
# Sourced from the repository's root by server/mac.sh (the server in a Terminal) and tools/build-mac.sh (the app): downloads the
# Mac's node, ffmpeg, ffprobe, curl-impersonate and TorrServer into $BIN and makes Lampa with the plugins in $LAMPA.
# Set before: ARCH (arm64 or x64), DL (kept downloads), BIN, LAMPA; a node in PATH builds ultra.js. Runs under set -eu.

# file url sha256: downloaded once; a changed pin downloads again
get() {
  [ -f "$DL/$1" ] && echo "$3  $DL/$1" | shasum -a 256 -c --status && return 0
  echo "Скачиваю $1"
  curl -fL --progress-bar "$2" -o "$DL/$1.part"
  echo "$3  $DL/$1.part" | shasum -a 256 -c --status || { echo "Файл $1 скачался неверно, запустите снова."; rm -f "$DL/$1.part"; exit 1; }
  mv "$DL/$1.part" "$DL/$1"
}
mkdir -p "$DL" "$BIN"
NODE=https://nodejs.org/dist/v24.24.0/node-v24.24.0-darwin
CURLI=https://github.com/lexiforest/curl-impersonate/releases/download/v2.3.2/curl-impersonate-v2.3.2
TORR=https://github.com/YouROK/TorrServer/releases/download/MatriX.152/TorrServer-darwin
# static, with libx264 and VideoToolbox, GPL without ffmpeg's nonfree parts, so the app may carry it
FF=https://ffmpeg.martin-riedl.de/download/macos
if [ "$ARCH" = arm64 ]; then
  get node.tgz $NODE-arm64.tar.gz a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14
  get curl-impersonate.tgz $CURLI.arm64-macos.tar.gz 638ed43cc93cb5da91f794ff23fce1735fec3dc5c09ee87cc499d802c25d2d35
  get TorrServer ${TORR}-arm64 d1c2454355fb75382252b346782da9d0ae0681d2d570c7aa976fc5bf3a3bdf20
  get ffmpeg.zip $FF/arm64/1795207104_9.1/ffmpeg.zip 1f66e9a690a7f1c9e60b012379f8869c11818d1797f45b21dbb2f2564ba61ae1
  get ffprobe.zip $FF/arm64/1795207104_9.1/ffprobe.zip 6ef2df5f575042923a28537ab37adf936f28bf3e7b85de23a1447ed447ec1dbd
else
  get node.tgz $NODE-x64.tar.gz 584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272
  get curl-impersonate.tgz $CURLI.x86_64-macos.tar.gz 4e9fe855a34d011de88bf216c196f6957624526678b99b4f2135acc9ffa8c156
  get TorrServer ${TORR}-amd64 59ec93b885b99750e8959127bb2df6958b1f0f0832f75acaf686552ffc1601f0
  get ffmpeg.zip $FF/amd64/1795212433_9.1/ffmpeg.zip 35b3d82cccc2c1d644d49d15f5e57eb913a08ef68f798042c90eecec62c51f1e
  get ffprobe.zip $FF/amd64/1795212433_9.1/ffprobe.zip 41ca7b7cba7992e33f1da3f1bf54db8ec103a4d387b1bfac3162062e8b1074ad
fi
get lampa.tgz https://codeload.github.com/yumata/lampa/tar.gz/a299315ae0c738e86c22c4b394dbddd7418cc699 74e8d41f75fd00525dcff8c95a616b9e497952307a26c1bfc79ab2f87a42cbaf

tar xzf "$DL/node.tgz" -C "$BIN" --strip-components=2 '*/bin/node'
tar xzf "$DL/curl-impersonate.tgz" -C "$BIN" curl-impersonate
for f in ffmpeg ffprobe; do unzip -qo "$DL/$f.zip" $f -d "$BIN"; done
cp "$DL/TorrServer" "$BIN/"
chmod 755 "$BIN"/*

# Lampa and the plugin bundle, as the Dockerfile's lampa stage: made anew every time, so an update is picked up
rm -rf "$LAMPA"
mkdir -p "$LAMPA/plugins"
tar xzf "$DL/lampa.tgz" -C "$LAMPA" --strip-components=1
node tools/patch-lampa-subtitles.mjs "$LAMPA/app.min.js"
node tools/build-ultra.mjs >/dev/null
mv ultra.js "$LAMPA/ultra.js"
: > "$LAMPA/personal.lampa"
sed -i '' 's|</head>|<script src="./defaults.js"></script></head>|' "$LAMPA/index.html"
grep -q 'defaults.js' "$LAMPA/index.html"
cp server/lampa-modification.js "$LAMPA/plugins/modification.js"
cp server/lampa-defaults.js "$LAMPA/defaults.js"
