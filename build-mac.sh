#!/bin/bash
set -eu
cd "$(dirname "$0")"
app="build/UNIT.app/Contents"
mkdir -p "$app/MacOS" "$app/Resources"
swiftc -swift-version 5 -target arm64-apple-macosx13.0 -module-cache-path "$PWD/build/modules" desktop/main.swift -o "$app/MacOS/UNIT"
cp desktop/Info.plist "$app/"
cp desktop/*.html desktop/*.js desktop/*.css "$app/Resources/"
codesign -f -s - build/UNIT.app
codesign --verify --strict build/UNIT.app
