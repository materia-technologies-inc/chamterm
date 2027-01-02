#!/bin/bash
#
# Copyright 2026 - 2027 Materia Technologies, Inc.
#
# SPDX-License-Identifier: MIT
#

# Builds the macOS host and bundles it with the page (../dist, from `pnpm build`) into build/macos/ChamTerm PoC.app,
# then a disk image beside it. Unsigned but for the ad-hoc signature Apple silicon requires.
set -euo pipefail
cd "$(dirname "$0")"
swift build -c release
out=../build/macos
app="$out/ChamTerm PoC.app"
rm -rf "$out"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp "$(swift build -c release --show-bin-path)/ChamTermPoC" "$app/Contents/MacOS/ChamTermPoC"
cp -R ../dist "$app/Contents/Resources/page"
cat > "$app/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleExecutable</key><string>ChamTermPoC</string>
  <key>CFBundleIdentifier</key><string>tech.materia.chamterm.poc</string>
  <key>CFBundleName</key><string>ChamTerm PoC</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>0.0.1</string>
  <key>LSMinimumSystemVersion</key><string>14.0</string>
  <key>NSHighResolutionCapable</key><true/>
</dict>
</plist>
PLIST
codesign --force --sign - "$app"
hdiutil create -volname "ChamTerm PoC" -srcfolder "$app" -ov -format UDZO "$out/ChamTermPoC.dmg" > /dev/null
echo "built $app and $out/ChamTermPoC.dmg"
