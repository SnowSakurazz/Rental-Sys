#!/bin/bash
set -eu
tmp=$(mktemp -d "$PWD/build/test.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
export UNIT_TEST_DIR="$tmp"
cp -R build/UNIT.app "$tmp/Check.app"
python3 - "$tmp" <<'PY'
import sys
from pathlib import Path
tmp=Path(sys.argv[1])
plist=tmp/'Check.app/Contents/Info.plist'
plist.write_text(plist.read_text().replace('local.unit.rental.dev','local.unit.testV020'))
s=Path('desktop/main.swift').read_text().replace('FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support/UNIT-Dev")','URL(fileURLWithPath: "'+str(tmp)+'" )').replace('window.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps:true)','web.frame=NSRect(x:0,y:0,width:1280,height:820); DispatchQueue.main.asyncAfter(deadline:.now()+20){exit(3)}').replace('if let payload=obj','if let result=obj["result"] as? String { try! result.write(to:backups.appendingPathComponent("QA.txt"),atomically:true,encoding:.utf8); exit(0) }; if let payload=obj')
assert str(tmp) in s and 'store=try developmentStore(dir)' in s
s=s.replace('store=try developmentStore(dir)','store=try Store(dir.appendingPathComponent("fixture.sqlite").path)').replace('let config=WKWebViewConfiguration()', 'let config=WKWebViewConfiguration();config.websiteDataStore = .nonPersistent()')
(tmp/'main.swift').write_text(s)
PY
cat tests/ui.js >> "$tmp/Check.app/Contents/Resources/io.js"
swiftc -swift-version 5 -module-cache-path "$PWD/build/modules" "$tmp/main.swift" -o "$tmp/Check.app/Contents/MacOS/UNIT"
codesign --force --sign - "$tmp/Check.app"
for i in 1 2; do
 open -n -g -W "$tmp/Check.app"
 cat "$tmp/FinanceBackups/QA.txt"
 grep -qx 'PASS' "$tmp/FinanceBackups/QA.txt"
 mv "$tmp/FinanceBackups/QA.txt" "$tmp/pass$i.txt"
done
