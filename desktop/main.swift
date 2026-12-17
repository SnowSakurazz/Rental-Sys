import Cocoa
import WebKit
import CryptoKit

enum StoreError: Error { case io, stale, invalid }
struct RecentLedger {
    let directory: URL
    var location: URL {directory.appendingPathComponent("recent-ledger.json")}
    var saved: [String:String]? {
        guard let bytes=try? Data(contentsOf:location) else {return nil}
        return try? JSONDecoder().decode([String:String].self,from:bytes)
    }

    func remember(_ url: URL, first: String) throws {
        guard first.range(of: "^00000000-[a-f0-9]{64}[.]u4$",options:.regularExpression) != nil,
              FileManager.default.fileExists(atPath:url.appendingPathComponent(first).path) else { throw StoreError.invalid }
        try FileManager.default.createDirectory(at:directory,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
        let bytes=try JSONEncoder().encode(["path":url.path,"first":first])
        try bytes.write(to:location,options:.atomic)
        try FileManager.default.setAttributes([.posixPermissions:0o600],ofItemAtPath:location.path)
    }
    func resolve() throws -> URL {
        guard let item=saved,let path=item["path"],path.hasPrefix("/"),let first=item["first"],
              first.range(of:"^00000000-[a-f0-9]{64}[.]u4$",options:.regularExpression) != nil else {throw StoreError.invalid}
        let url=URL(fileURLWithPath:path,isDirectory:true)
        guard url.resolvingSymlinksInPath().path==path,
              FileManager.default.isReadableFile(atPath:url.appendingPathComponent(first).path) else {throw StoreError.invalid}
        return url
    }
}

final class App: NSObject, NSApplicationDelegate, WKScriptMessageHandlerWithReply, WKNavigationDelegate, WKUIDelegate {
    var window:NSWindow!
    weak var workspace:WKWebView?
    @objc func quickEntry(){workspace?.evaluateJavaScript("quickEntry()")}
    @objc func lockBook(){workspace?.evaluateJavaScript("if(vault) vaultLock()")}
    var roots=[Int:URL]()
    func webView(_ webView:WKWebView,runOpenPanelWith parameters:WKOpenPanelParameters,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping ([URL]?)->Void){
        let panel=NSOpenPanel()
        panel.allowsMultipleSelection=false
        panel.beginSheetModal(for:window){ result in completionHandler(result == .OK ? panel.urls : nil) }
    }
    func applicationDidFinishLaunching(_ notification: Notification) {
        do {
            let config=WKWebViewConfiguration()
            config.websiteDataStore = .nonPersistent()
            config.userContentController.addScriptMessageHandler(self,contentWorld:.page,name:"unit")
            let web=WKWebView(frame:.zero,configuration:config)
            workspace=web;web.navigationDelegate=self;web.uiDelegate=self
            let frame=NSScreen.main?.visibleFrame ?? NSRect(x:0,y:0,width:1280,height:800)
            window=NSWindow(contentRect:NSRect(x:0,y:0,width:min(1360,frame.width-50),height:min(880,frame.height-70)),styleMask:[.titled,.closable,.resizable,.miniaturizable],backing:.buffered,defer:false)
            window.title="UNIT   /   租务管理     ·     V1.3.0"
            window.minSize=NSSize(width:900,height:590)
            window.isReleasedWhenClosed=false
            window.contentView=web
            let bar=NSMenu()
            for (name,items) in [("UNIT",[("退出 UNIT","terminate:","q")]),("编辑",[("撤销","undo:","z"),("剪切","cut:","x"),("拷贝","copy:","c"),("粘贴","paste:","v"),("全选","selectAll:","a")])] {
                let root=NSMenuItem()
                bar.addItem(root)
                let menu=NSMenu(title:name)
                root.submenu=menu
                for (title,action,key) in items { menu.addItem(withTitle:title,action:NSSelectorFromString(action),keyEquivalent:key) }
            }
            let file=NSMenuItem()
            bar.insertItem(file,at:1)
            let menu=NSMenu(title:"账本")
            file.submenu=menu
            menu.addItem(withTitle:"快捷记账",action:#selector(quickEntry),keyEquivalent:"n").target=self
            menu.addItem(withTitle:"退出登录",action:#selector(lockBook),keyEquivalent:"l").target=self
            NSApp.mainMenu=bar
            guard let url=Bundle.main.url(forResource:"index",withExtension:"html") else {throw StoreError.io}
            web.loadFileURL(url,allowingReadAccessTo:url.deletingLastPathComponent())
            window.center(); window.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps:true)
        } catch { NSAlert(error:error).runModal(); NSApp.terminate(nil) }
    }
    func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping (WKNavigationActionPolicy)->Void) {
        if action.targetFrame?.isMainFrame == false && action.request.url?.scheme == "blob" {decisionHandler(.allow);return}
        decisionHandler(action.request.url==Bundle.main.url(forResource:"index",withExtension:"html") ? .allow : .cancel)
    }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,replyHandler:@escaping (Any?,String?)->Void) {
        guard message.frameInfo.isMainFrame,message.webView?.url==Bundle.main.url(forResource:"index",withExtension:"html"),let obj=message.body as? [String:Any] else {replyHandler(nil,"请求无效");return}
        do {
            if let text=obj["hash"] as? String {
                replyHandler(SHA256.hash(data:Data(text.utf8)).map{ String(format:"%02x",$0) }.joined(),nil);return
            }
            if let op=obj["vault"] as? String {
                let slot=(obj["detached"] as? Bool)==true ? 3 : (obj["backup"] as? Bool)==true ? 1 : ((obj["stage"] as? Bool)==true ? 2 : 0)
                let support=try FileManager.default.url(for:.applicationSupportDirectory,in:.userDomainMask,appropriateFor:nil,create:false)
                let recent=RecentLedger(directory:support.appendingPathComponent("UNIT-Dev",isDirectory:true))
                let session=LocalSession(directory:recent.directory,service:"local.unit.rental.session.v1")
                if op=="logout" {try session.clear();replyHandler(true,nil);return}
                if op=="login" || op=="session" {
                    guard slot==0,let first=obj["name"] as? String,recent.saved?["first"]==first,
                          let path=try? recent.resolve(),op=="session" || roots[0]?.path==path.path else {throw StoreError.invalid}
                    let binding=first+"|"+path.path
                    if op=="session" {replyHandler((try? session.read(binding)) ?? "",nil);return}
                    guard let secret=obj["data"] as? String else {throw StoreError.invalid}
                    try session.save(secret,for:binding)
                    guard try session.read(binding)==secret else {throw StoreError.io}
                    replyHandler(true,nil);return
                }
                if slot==1 {
                    let pref=recent.directory.appendingPathComponent("backup-location.json")
                    let saved=(try? Data(contentsOf:pref)).flatMap{try? JSONDecoder().decode([String:String].self,from:$0)}
                    if op=="recent"{replyHandler(saved?["first"] ?? "",nil);return}
                    if op=="resume" {
                        guard let path=saved?["path"],FileManager.default.isWritableFile(atPath:path) else {replyHandler(false,nil);return}
                        let url=URL(fileURLWithPath:path,isDirectory:true)
                        guard url.resolvingSymlinksInPath().path==path else {throw StoreError.invalid}
                        roots[1]=url;replyHandler(true,nil);return
                    }
                    if op=="remember",let first=obj["name"] as? String,let folder=roots[3] ?? roots[1] {
                        try JSONEncoder().encode(["first":first,"path":folder.path]).write(to:pref,options:.atomic)
                        roots[1]=folder;roots[3]=nil
                        replyHandler(true,nil);return
                    }
                }else {
                    if op=="recent" { replyHandler(recent.saved?["first"] ?? "",nil);return }
                    if op=="resume" {
                        guard let url=try? recent.resolve() else {replyHandler(false,nil);return}
                        roots[0]=url
                        replyHandler(true,nil);return
                    }
                    if op=="remember",let root=roots[slot],let first=obj["name"] as? String {
                        try recent.remember(root,first:first)
                        replyHandler(true,nil);return
                    }
                }
                if op=="sibling",slot==2,let source=roots[0] {
                    let folder=source.deletingLastPathComponent().appendingPathComponent("UNIT-"+String(UUID().uuidString.prefix(12)),isDirectory:true)
                    do{
                        try FileManager.default.createDirectory(at:folder,withIntermediateDirectories:false,attributes:[.posixPermissions:0o700])
                        roots[2]=folder
                        replyHandler(folder.lastPathComponent,nil)
                    }catch{replyHandler("",nil)}
                    return
                }
                if op=="choose" {
                    let panel=NSOpenPanel()
                    panel.canChooseDirectories=true;panel.canChooseFiles=false;panel.canCreateDirectories=true
                    panel.prompt=(slot==1 || slot==3) ? "选择备份目录" : "选择账本目录"
                    panel.beginSheetModal(for:window){ result in
                        if result == .OK,let url=panel.url {
                            self.roots[slot]=url.resolvingSymlinksInPath()
                            replyHandler(true,nil)
                        }else{replyHandler(false,nil)}
                    }
                    return
                }
                guard let root=roots[slot] else {throw StoreError.invalid}
                let disk=DiskLedger(root:root,local:recent.directory)
                if slot != 1,let first=obj["name"] as? String {
                    if op=="witness",let head=obj["data"] as? String {
                        try disk.exclusive{try disk.witness(first,head,save:true)}
                        replyHandler(true,nil);return
                    }
                    if op=="cache" {
                        let file=try disk.mark(first,"snapshot")
                        if let body=obj["data"] as? String,!body.isEmpty {
                            try Data(body.utf8).write(to:file,options:.atomic);replyHandler(true,nil)
                        }else{replyHandler((try? String(contentsOf:file,encoding:.utf8)) ?? "",nil)}
                        return
                    }
                }
                if op=="list" {replyHandler(try FileManager.default.contentsOfDirectory(atPath:root.path),nil);return}
                guard let name=obj["name"] as? String,name.range(of:(slot==1 || slot==3) ? "^(UNIT-[a-f0-9-]+[.]unit4|[a-f0-9]{64}[.]u4a)$" : "^([0-9]{8}-[0-9a-f]{64}[.]u4|[a-f0-9]{64}[.]u4a)$",options:.regularExpression) != nil else {throw StoreError.invalid}
                let path=root.appendingPathComponent(name)
                guard path.resolvingSymlinksInPath().path==path.path else {throw StoreError.invalid}
                if op=="remove",slot==1,name.range(of:"^UNIT-[a-f0-9]{12}-[0-9]{4}-[0-9]{2}-[0-9]{2}[.]unit4$",options:.regularExpression) != nil {
                    try FileManager.default.removeItem(at:path);replyHandler(true,nil);return
                }
                if op=="retire",slot==0,let fresh=roots[2],fresh != root,
                   let list=obj["data"] as? [String],list.count>0 {
                    let current=try FileManager.default.contentsOfDirectory(atPath:root.path).filter{$0.hasSuffix(".u4") || $0.hasSuffix(".u4a")}
                    guard Set(list)==Set(current),current.contains(name),current.allSatisfy({$0.range(of:"^([0-9]{8}-[0-9a-f]{64}[.]u4|[a-f0-9]{64}[.]u4a)$",options:.regularExpression) != nil}) else {throw StoreError.invalid}
                    let alert=NSAlert()
                    alert.messageText="永久清除旧加密账本？"
                    alert.informativeText="删除 "+root.path+" 内的 "+String(current.count)+" 个加密账本文件。备份仍会保留。"
                    alert.addButton(withTitle:"取消");alert.addButton(withTitle:"永久清除")
                    guard alert.runModal() == .alertSecondButtonReturn else {replyHandler(false,nil);return}
                    for n in current.sorted(){try FileManager.default.removeItem(at:root.appendingPathComponent(n))}
                    replyHandler(true,nil);return
                }
                if op=="read" {replyHandler(try String(contentsOf:path,encoding:.utf8),nil);return}
                if op=="write",let content=obj["data"] as? String {
                    if (slot==1 || slot==3) && name.hasSuffix(".unit4") {
                        try Data(content.utf8).write(to:path,options:.atomic)
                    }else{try disk.publish(Data(content.utf8),to:path,expected:obj["prior"] as? String)}
                    replyHandler(true,nil);return
                }
                throw StoreError.invalid
            }
            if let name=obj["export"] as? String,let bytes=obj["data"] as? String,let data=Data(base64Encoded:bytes) {
                let panel=NSSavePanel()
                panel.nameFieldStringValue=(name as NSString).lastPathComponent
                panel.beginSheetModal(for:window){ result in
                    guard result == .OK, let path=panel.url else {replyHandler(false,nil);return}
                    do{try data.write(to:path,options:.atomic);replyHandler(true,nil)}catch{replyHandler(nil,"写入失败")}
                }
                return
            }
            throw StoreError.invalid
        } catch StoreError.stale {replyHandler(nil,"数据已更新，请重新打开 UNIT 后再试。")}
        catch {replyHandler(nil,"读写失败。请重启核对流水后再试。")}
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool {true}
}
#if LEGACY_TEST
try runLegacyTests()
#else
    let app=NSApplication.shared
    let delegate=App()
    app.delegate=delegate
    app.setActivationPolicy(.regular)
    app.run()
#endif
