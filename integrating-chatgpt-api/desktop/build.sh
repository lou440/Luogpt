#!/usr/bin/env bash
# Builds the desktop apps from this folder. Run from anywhere:  bash desktop/build.sh
# Needs Node.js. The Windows installer step needs makensis (Debian/Ubuntu: apt-get install nsis).
set -euo pipefail
cd "$(dirname "$0")/.."

npx @electron/packager desktop luoai --platform=win32 --arch=x64 --out=dist --icon=desktop/icon.ico --electron-version=33.2.0 --overwrite
npx @electron/packager desktop luoai --platform=darwin --arch=arm64 --out=dist --electron-version=33.2.0 --overwrite
npx @electron/packager desktop luoai --platform=darwin --arch=x64 --out=dist --electron-version=33.2.0 --overwrite

(cd desktop && makensis -DOutFile=../dist/luoai-setup-win-x64.exe installer.nsi)

cd dist
zip -q -r -y luoai-mac-arm64.zip "luoai-darwin-arm64/luoai.app"
zip -q -r -y luoai-mac-x64.zip "luoai-darwin-x64/luoai.app"
echo "Built:"
ls -la luoai-setup-win-x64.exe luoai-mac-arm64.zip luoai-mac-x64.zip
