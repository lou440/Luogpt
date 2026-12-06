#!/usr/bin/env bash
# Builds a macOS .dmg. Must be run on a Mac (needs iconutil and hdiutil):
#   bash desktop/build-mac.sh
set -euo pipefail
cd "$(dirname "$0")/.."

npx @electron/packager desktop luoai --platform=darwin --arch=arm64 --out=dist --icon=desktop/icon.png --overwrite
APP="dist/luoai-darwin-arm64/luoai.app"

# Ad-hoc signature so it launches locally. For distribution use:
#   codesign --force --deep --options runtime --sign "Developer ID Application: YOUR NAME" "$APP"
#   xcrun notarytool submit dist/luoai-mac-arm64.dmg --apple-id ... --team-id ... --password ... --wait
codesign --force --deep --sign - "$APP"

STAGE=$(mktemp -d)
cp -R "$APP" "$STAGE/"
ln -s /Applications "$STAGE/Applications"
hdiutil create -volname "luoai" -srcfolder "$STAGE" -ov -format UDZO dist/luoai-mac-arm64.dmg
echo "Built dist/luoai-mac-arm64.dmg"
