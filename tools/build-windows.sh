#!/bin/sh
# Builds the portable Windows x64 server (dist/lampa-server-windows.zip): the same Lampa, plugins and helper as
# server/Dockerfile, with node.exe, ffmpeg, curl-impersonate and TorrServer inside, so nothing has to be installed.
# Runs on Linux (CI: .github/workflows/windows.yml). Every download is pinned by its sha256, as in the Dockerfile.
set -eu
cd "$(dirname "$0")/.."
OUT=dist/lampa-server
DL=dist/download
rm -rf "$OUT" dist/lampa-server-windows.zip
mkdir -p "$OUT/app" "$OUT/bin" "$DL"

get() { # url sha256 file
  [ -f "$DL/$3" ] && echo "$2  $DL/$3" | shasum -a 256 -c --status || curl -fsSL "$1" -o "$DL/$3"
  echo "$2  $DL/$3" | shasum -a 256 -c --status || { echo "checksum mismatch: $1" >&2; exit 1; }
}
get https://nodejs.org/dist/v24.24.0/node-v24.24.0-win-x64.zip 97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc node.zip
# gyan.dev's essentials build: static, libx264 included. 8.0: AMF's -forced_idr is not in 7.1, and NVENC in 8.1 wants driver 610,
# too new for a GTX 1070's (8.0 wants 570)
get https://github.com/GyanD/codexffmpeg/releases/download/8.0.1/ffmpeg-8.0.1-essentials_build.zip e2aaeaa0fdbc397d4794828086424d4aaa2102cef1fb6874f6ffd29c0b88b673 ffmpeg.zip
get https://github.com/lexiforest/curl-impersonate/releases/download/v2.3.2/curl-impersonate-v2.3.2.x86_64-win32.tar.gz 94affc91c64991552403d427cf0e6656ee74f85dcbe58c0ba389f540819f40db curl.tgz
get https://github.com/YouROK/TorrServer/releases/download/MatriX.152/TorrServer-windows-amd64.exe aaedd084184a25356f2c2b8aaaff411a3106f63919c8ff3203dd4b52a12b3d74 TorrServer.exe
get https://codeload.github.com/yumata/lampa/tar.gz/a299315ae0c738e86c22c4b394dbddd7418cc699 74e8d41f75fd00525dcff8c95a616b9e497952307a26c1bfc79ab2f87a42cbaf lampa.tgz

unzip -q -j "$DL/node.zip" '*/node.exe' -d "$OUT/bin"
unzip -q -p "$DL/node.zip" '*/LICENSE' > "$OUT/bin/LICENSE-node.txt"
unzip -q -j "$DL/ffmpeg.zip" '*/bin/ffmpeg.exe' '*/bin/ffprobe.exe' -d "$OUT/bin"
unzip -q -p "$DL/ffmpeg.zip" '*/LICENSE' > "$OUT/bin/LICENSE-ffmpeg.txt"
tar xzf "$DL/curl.tgz" -C "$OUT/bin" ./curl-impersonate.exe
tar xzf "$DL/curl.tgz" -O LICENSE > "$OUT/bin/LICENSE-curl-impersonate.txt"
cp "$DL/TorrServer.exe" "$OUT/bin/"
echo 'TorrServer MatriX.152: GPL-3.0, source https://github.com/YouROK/TorrServer' > "$OUT/bin/LICENSE-TorrServer.txt"

# Lampa and the plugin bundle, as the Dockerfile's lampa stage
mkdir -p "$OUT/lampa/plugins"
tar xzf "$DL/lampa.tgz" -C "$OUT/lampa" --strip-components=1
rm -f "$OUT/lampa/Dockerfile" "$OUT/lampa/.dockerignore"
node tools/build-ultra.mjs
mv ultra.js "$OUT/lampa/ultra.js"
: > "$OUT/lampa/personal.lampa"
sed 's|</head>|<script src="./defaults.js"></script></head>|' "$OUT/lampa/index.html" > "$OUT/index.tmp" # no -i: GNU and BSD differ
mv "$OUT/index.tmp" "$OUT/lampa/index.html"
grep -q 'defaults.js' "$OUT/lampa/index.html"
cp server/lampa-modification.js "$OUT/lampa/plugins/modification.js"
cp server/lampa-defaults.js "$OUT/lampa/defaults.js"

# the helper: the same files the Dockerfile copies
cp server/alloha.mjs server/alloha-sign.mjs server/body.mjs server/turbo.mjs server/rezka.mjs server/torbox.mjs \
  server/static.mjs server/torrserver.mjs server/smart.mjs server/yani.mjs server/warp-check.mjs "$OUT/app/"
# LampaServer.exe (server/windows/LampaServer.cs, the tray program that starts all this) is compiled on Windows:
# .github/workflows/windows.yml adds it to this folder before the zip and the installer are made
cp server/windows/lampa.ico "$OUT/"

(cd dist && zip -qr -9 lampa-server-windows.zip lampa-server)
ls -l dist/lampa-server-windows.zip
