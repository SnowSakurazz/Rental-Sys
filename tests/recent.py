"""Run native directory selection persistence across independent processes, without opening a window."""
import tempfile,subprocess
from pathlib import Path
src=Path('desktop/main.swift').read_text()
with tempfile.TemporaryDirectory() as td:
    test=Path(td)/'test.swift'
    test.write_text('import Foundation\nenum StoreError:Error{case invalid}\n'+src[src.index('struct RecentLedger'):src.index('final class App:')]+'''
let dir=URL(fileURLWithPath:CommandLine.arguments[2],isDirectory:true).resolvingSymlinksInPath()
let recent=RecentLedger(directory:dir.appendingPathComponent("prefs"))
let first="00000000-"+String(repeating:"a",count:64)+".u4"
let path=dir.appendingPathComponent(first)
if CommandLine.arguments[3]=="save" {
    try Data().write(to:path)
    try recent.remember(dir,first:first)
    precondition(recent.saved?.count==2)
} else {

    let found=try recent.resolve()
    precondition(found.path==dir.path)
    try FileManager.default.removeItem(at:path)
    try Data().write(to:dir.appendingPathComponent(first.replacingOccurrences(of:"a",with:"b")))
    precondition((try? recent.resolve())==nil)
    print("PASS: native recent folder survives restart, different root refused")
}
''')
    exe=Path(td)/'recent'
    subprocess.run(['swiftc','-module-cache-path','build/modules',str(test),'-o',str(exe)],check=True)
    for mode in ['save','open']:
        subprocess.run([str(exe),Path(td).name,td,mode],check=True)
