#!/bin/bash
set -eu
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export UNIT_TEST_DIR="$tmp"
cp -R build/UNIT.app "$tmp/Check.app"
python3 - "$tmp" <<'PY'
import sys
from pathlib import Path
tmp=Path(sys.argv[1])
s=Path('desktop/main.swift').read_text().replace('FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support/UNIT-Dev")','URL(fileURLWithPath:ProcessInfo.processInfo.environment["UNIT_TEST_DIR"]!)').replace('window.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps:true)','web.frame=NSRect(x:0,y:0,width:1280,height:820); DispatchQueue.main.asyncAfter(deadline:.now()+20){exit(3)}').replace('if let payload=obj','if let result=obj["result"] as? String { print(result); exit(result=="PASS" ? 0:2) }; if let payload=obj')
(tmp/'main.swift').write_text(s)
PY
cat tests/ui.js >> "$tmp/Check.app/Contents/Resources/app.js"
swiftc -swift-version 5 -module-cache-path "$PWD/build/modules" "$tmp/main.swift" -o "$tmp/Check.app/Contents/MacOS/UNIT"
codesign --force --sign - "$tmp/Check.app"
"$tmp/Check.app/Contents/MacOS/UNIT"
"$tmp/Check.app/Contents/MacOS/UNIT"
