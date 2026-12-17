#!/bin/bash
set -eu
cd "$(dirname "$0")"
app="build/UNIT.app/Contents"
mkdir -p "$app/MacOS" "$app/Resources"
swiftc -swift-version 5 -target arm64-apple-macosx13.0 -module-cache-path "$PWD/build/modules" desktop/main.swift desktop/LocalStore.swift -o "$app/MacOS/UNIT"
# Remove the discontinued embedded display font from incremental builds.
rm -f "$app/Resources/title.css"
mkdir -p build/UNIT.iconset
swift -module-cache-path "$PWD/build/modules" tools/Icon.swift "$PWD/build/UNIT.iconset"
python3 tools/icon.py "$app/Resources/UNIT.icns"
cp desktop/Info.plist "$app/"
cp desktop/*.html desktop/*.js desktop/*.css "$app/Resources/"
codesign -f -s - build/UNIT.app
codesign --verify --strict build/UNIT.app
