#!/bin/sh
# Builds the Mac app (dist/LampaServer-Mac-AppleSilicon.dmg and dist/LampaServer-Mac-Intel.dmg): server/mac/LampaServer.swift
# with the same Lampa, plugins and helper as server/Dockerfile, and node, ffmpeg, curl-impersonate and TorrServer inside.
# Runs on a Mac with Xcode's command line tools and node (CI: .github/workflows/mac.yml). VERSION is the app's version.
# shortcut: signed ad hoc, so macOS asks once to allow it in Settings; an Apple Developer ID and notarization remove that.
set -eu
cd "$(dirname "$0")/.."

for ARCH in ${ARCHS:-arm64 x64}; do
  if [ $ARCH = arm64 ]; then name=AppleSilicon swift=arm64; else name=Intel swift=x86_64; fi
  OUT=dist/mac-app/$ARCH
  APP="$OUT/LampaX Server.app"
  RES="$APP/Contents/Resources"
  rm -rf "$OUT"
  mkdir -p "$APP/Contents/MacOS" "$RES/app"
  BIN=$RES/bin LAMPA=$RES/lampa DL=dist/mac-app/dl-$ARCH
  . tools/mac-files.sh

  # the helper: the same files the Dockerfile copies
  cp server/alloha.mjs server/alloha-sign.mjs server/body.mjs server/turbo.mjs server/rezka.mjs server/torbox.mjs \
    server/static.mjs server/torrserver.mjs server/smart.mjs server/yani.mjs server/warp-check.mjs "$RES/app/"

  # the licences travel with the binaries
  LIC=$RES/licenses
  mkdir -p "$LIC/curl-impersonate"
  # read from the file, not asked of it: the other processor's one does not run here
  grep -aq -- --enable-nonfree "$BIN/ffmpeg" && { echo "this ffmpeg may not be redistributed" >&2; exit 1; }
  get GPL-3.0.txt https://raw.githubusercontent.com/FFmpeg/FFmpeg/n7.1/COPYING.GPLv3 8ceb4b9ee5adedde47b31e975c1d90c73ad27b6b165a1dcd80c7c545eb65b903
  cp "$DL/GPL-3.0.txt" "$LIC/"
  tar xzOf "$DL/node.tgz" '*/LICENSE' > "$LIC/node.txt"
  tar xzf "$DL/curl-impersonate.tgz" -C "$LIC/curl-impersonate" 'LICENSE*'
  cat > "$LIC/README.txt" <<'T'
ffmpeg, ffprobe 9.1: GPL-3.0 (GPL-3.0.txt), build https://ffmpeg.martin-riedl.de, source https://ffmpeg.org/releases/ffmpeg-9.1.tar.xz
TorrServer MatriX.152: GPL-3.0 (GPL-3.0.txt), source https://github.com/YouROK/TorrServer/tree/MatriX.152
Lampa: GPL-2.0, source https://github.com/yumata/lampa/tree/a299315ae0c738e86c22c4b394dbddd7418cc699
curl-impersonate 2.3.2: curl-impersonate/, source https://github.com/lexiforest/curl-impersonate/tree/v2.3.2
Node.js 24.24.0: node.txt
T

  set="$OUT/lampa.iconset"
  mkdir "$set"
  for s in 16 32 128 256; do
    sips -s format png -z $s $s server/windows/lampa.ico --out "$set/icon_${s}x$s.png" >/dev/null
    [ $s = 16 ] || cp "$set/icon_${s}x$s.png" "$set/icon_$((s / 2))x$((s / 2))@2x.png"
  done
  rm -f "$set/icon_64x64@2x.png"
  iconutil -c icns "$set" -o "$RES/lampa.icns"

  # 13.5: node's own minimum. "local network": TorrServer looks for peers there
  cat > "$APP/Contents/Info.plist" <<T
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleIdentifier</key><string>io.github.edembey.lampax-server</string>
  <key>CFBundleName</key><string>LampaX Server</string>
  <key>CFBundleExecutable</key><string>LampaServer</string>
  <key>CFBundleIconFile</key><string>lampa</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>${VERSION:-0}</string>
  <key>CFBundleVersion</key><string>${VERSION:-0}</string>
  <key>CFBundleDevelopmentRegion</key><string>ru</string>
  <key>LSMinimumSystemVersion</key><string>13.5</string>
  <key>LSUIElement</key><true/>
  <key>LSMultipleInstancesProhibited</key><true/>
  <key>NSLocalNetworkUsageDescription</key><string>Сервер Lampa раздаёт видео устройствам домашней сети, а TorrServer ищет в ней раздающих.</string>
</dict></plist>
T
  swiftc -O -swift-version 5 -target $swift-apple-macos13.5 server/mac/LampaServer.swift -o "$APP/Contents/MacOS/LampaServer"

  # node and ffmpeg keep their makers' signatures; the others get one where they have none
  for f in "$BIN"/*; do codesign -v "$f" 2>/dev/null || codesign -f -s - "$f"; done
  codesign -f -s - "$APP"
  codesign -v --strict "$APP"

  mkdir "$OUT/dmg"
  cp -R "$APP" "$OUT/dmg/"
  ln -s /Applications "$OUT/dmg/Applications"
  rm -f "dist/LampaServer-Mac-$name.dmg"
  # on GitHub's Macs hdiutil now and then fails with the disk still busy: tried again, and its error is shown
  try=1
  until hdiutil create -ov -volname 'LampaX Server' -srcfolder "$OUT/dmg" -format ULMO "dist/LampaServer-Mac-$name.dmg"; do
    [ $try -lt 5 ] || exit 1
    try=$((try + 1))
    sleep 10
  done
done
ls -l dist/*.dmg
