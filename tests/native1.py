import tempfile,subprocess,uuid
from pathlib import Path
with tempfile.TemporaryDirectory() as td:
    p=Path(td)
    (p/'main.swift').write_text('''import Foundation
enum StoreError:Error {case invalid,stale,io}
let dir=URL(fileURLWithPath:CommandLine.arguments[1],isDirectory:true).resolvingSymlinksInPath()
let store=DiskLedger(root:dir,local:dir.appendingPathComponent("local"))
let session=LocalSession(directory:dir,service:CommandLine.arguments[2])
let key=Data(repeating:123,count:32).base64EncodedString()
func put(_ i:Int,_ prev:String)throws->String{
 let bytes=Data("synthetic".utf8)
 let n=String(format:"%08d-",i)+DiskLedger.digest(bytes)+".u4"
 try store.publish(bytes,to:dir.appendingPathComponent(n),expected:prev)
 return n
}
do{
 switch CommandLine.arguments[3]{
 case "disk":
  let a=try put(0,"root")
  try Data("partial".utf8).write(to:dir.appendingPathComponent(".unit-interrupted.pending"))
  let list=try store.names()
  precondition(list==[a])
  let b=try put(1,a)
  precondition((try? put(2,a))==nil)
  try FileManager.default.removeItem(at:dir.appendingPathComponent(b))
  precondition((try? store.witness(a,a,save:true))==nil)
  print("PASS atomic append, stale writer, removed tail")
 case "save":try session.save(key,for:"test")
 case "load":
  let res=try session.read("test")
  precondition(res==key && (try? session.read("other"))==nil)
  try session.clear()
 default:precondition((try? session.read("test"))==nil);print("PASS Keychain across processes and logout")
 }
}catch{try? session.clear();print("Unavailable:",error);exit(1)}
''')
    exe=p/'check'
    subprocess.run(['swiftc','-module-cache-path','build/modules','desktop/LocalStore.swift',str(p/'main.swift'),'-o',exe],check=True)
    service='local.unit.synthetic.'+str(uuid.uuid4())
    import sys
    for mode in ['disk']+(['save','load','logout'] if '--keychain' in sys.argv else []):
        subprocess.run([exe,p,service,mode],check=True)
