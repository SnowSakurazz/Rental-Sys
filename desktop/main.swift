import Cocoa
import WebKit
import SQLite3
import UserNotifications
import CryptoKit

enum StoreError: Error { case io, stale, invalid }
final class Store {
    var db: OpaquePointer?
    init(_ file: String) throws {
        guard sqlite3_open(file,&db) == SQLITE_OK else { throw StoreError.io }
        sqlite3_busy_timeout(db,3000)
        try exec("CREATE TABLE IF NOT EXISTS events(revision INTEGER PRIMARY KEY, request TEXT UNIQUE NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload)), created TEXT DEFAULT CURRENT_TIMESTAMP)")
    }
    deinit { sqlite3_close(db) }
    func exec(_ sql:String) throws {
        guard sqlite3_exec(db,sql,nil,nil,nil) == SQLITE_OK else { throw StoreError.io }
    }
    func read() throws -> [String] {
        var stmt:OpaquePointer?
        guard sqlite3_prepare_v2(db,"SELECT payload FROM events ORDER BY revision",-1,&stmt,nil)==SQLITE_OK else {throw StoreError.io}
        defer { sqlite3_finalize(stmt) }
        var rows:[String]=[]
        while true {
            let r=sqlite3_step(stmt)
            if r==SQLITE_DONE {return rows}
            guard r==SQLITE_ROW, let text=sqlite3_column_text(stmt,0) else {throw StoreError.io}
            rows.append(String(cString:text))
        }
    }
    func replace(_ records:[String], revision:Int, expected:[String]? = nil) throws {
        try exec("BEGIN IMMEDIATE")
        do {
            let current=try read()
            guard current.count==revision, expected == nil || expected == current else {throw StoreError.stale}
            try exec("DELETE FROM events")
            var stmt:OpaquePointer?
            guard sqlite3_prepare_v2(db,"INSERT INTO events(request,payload) VALUES(?,?)",-1,&stmt,nil)==SQLITE_OK else {throw StoreError.io}
            defer {sqlite3_finalize(stmt)}
            for row in records {
                guard let obj=try JSONSerialization.jsonObject(with:Data(row.utf8)) as? [String:Any],let id=obj["id"] as? String, UUID(uuidString:id) != nil else {throw StoreError.invalid}
                sqlite3_reset(stmt)
                let copy=unsafeBitCast(-1,to:sqlite3_destructor_type.self)
                sqlite3_bind_text(stmt,1,id,-1,copy)
                sqlite3_bind_text(stmt,2,row,-1,copy)
                guard sqlite3_step(stmt)==SQLITE_DONE else {throw StoreError.invalid}
            }
            try exec("COMMIT")
        }catch{ try? exec("ROLLBACK"); throw error }
    }
    func append(_ payload:String, at rev:Int, expected:[String]? = nil) throws {
        guard let obj=try JSONSerialization.jsonObject(with:Data(payload.utf8)) as? [String:Any],
              let id=obj["id"] as? String, UUID(uuidString:id) != nil else {throw StoreError.invalid}
        try exec("BEGIN IMMEDIATE")
        do {
            let current=try read()
            if current.count != rev || (expected != nil && expected != current) {
                if rev>=0 && rev<current.count && current[rev]==payload && (expected == nil || expected == Array(current.prefix(rev))) {try exec("COMMIT");return}
                throw StoreError.stale
            }
            var stmt:OpaquePointer?
            guard sqlite3_prepare_v2(db,"INSERT INTO events(request,payload) VALUES(?,?)",-1,&stmt,nil)==SQLITE_OK else {throw StoreError.io}
            defer { sqlite3_finalize(stmt) }
            let copy=unsafeBitCast(-1,to:sqlite3_destructor_type.self)
            sqlite3_bind_text(stmt,1,id,-1,copy)
            sqlite3_bind_text(stmt,2,payload,-1,copy)
            guard sqlite3_step(stmt)==SQLITE_DONE else {throw StoreError.io}
            try exec("COMMIT")
        } catch { try? exec("ROLLBACK"); throw error }
    }
}

// Snapshot dev.2 once, leaving the original database readable by that build.
func developmentStore(_ dir: URL) throws -> Store {
    let prior=dir.appendingPathComponent("unit-dev3.sqlite")
    let old = FileManager.default.fileExists(atPath:prior.path) ? prior : dir.appendingPathComponent("unit.sqlite")
    let dest = dir.appendingPathComponent("unit-review.sqlite")
    let fm = FileManager.default
    if !fm.fileExists(atPath: dest.path) && fm.fileExists(atPath: old.path) {
        let tmp = dir.appendingPathComponent(UUID().uuidString + ".sqlite")
        defer { try? fm.removeItem(at:tmp) }
        var source: OpaquePointer?
        defer { sqlite3_close(source) }
        guard sqlite3_open_v2(old.path,&source,SQLITE_OPEN_READONLY,nil)==SQLITE_OK else { throw StoreError.io }
        do {
            let target = try Store(tmp.path)
            guard let task = sqlite3_backup_init(target.db,"main",source,"main") else { throw StoreError.io }
            let result = sqlite3_backup_step(task,-1)
            let finished = sqlite3_backup_finish(task)
            guard result==SQLITE_DONE && finished==SQLITE_OK else { throw StoreError.io }
            _ = try target.read()
        }
        try fm.moveItem(at:tmp,to:dest)
    }
    return try Store(dest.path)
}

final class App: NSObject, NSApplicationDelegate, WKScriptMessageHandlerWithReply, WKNavigationDelegate, WKUIDelegate {
    var window:NSWindow!
    var store:Store!
    var backups:URL!
    func webView(_ webView:WKWebView,runOpenPanelWith parameters:WKOpenPanelParameters,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping ([URL]?)->Void){
        let panel=NSOpenPanel()
        panel.allowsMultipleSelection=false
        panel.beginSheetModal(for:window){ result in completionHandler(result == .OK ? panel.urls : nil) }
    }
    func applicationDidFinishLaunching(_ notification: Notification) {
        do {
            let dir=FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support/UNIT-Dev")
            try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
            store=try developmentStore(dir)
            backups=dir.appendingPathComponent("Backups")
            try FileManager.default.createDirectory(at:backups,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
            let config=WKWebViewConfiguration()
            config.userContentController.addScriptMessageHandler(self,contentWorld:.page,name:"unit")
            let web=WKWebView(frame:.zero,configuration:config)
            web.navigationDelegate=self;web.uiDelegate=self
            let frame=NSScreen.main?.visibleFrame ?? NSRect(x:0,y:0,width:1280,height:800)
            window=NSWindow(contentRect:NSRect(x:0,y:0,width:min(1360,frame.width-50),height:min(880,frame.height-70)),styleMask:[.titled,.closable,.resizable,.miniaturizable],backing:.buffered,defer:false)
            window.title="UNIT   /   租务管理     ·     V0.2.9"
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
            NSApp.mainMenu=bar
            guard let url=Bundle.main.url(forResource:"index",withExtension:"html") else {throw StoreError.io}
            web.loadFileURL(url,allowingReadAccessTo:url.deletingLastPathComponent())
            window.center(); window.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps:true)
        } catch { NSAlert(error:error).runModal(); NSApp.terminate(nil) }
    }
    func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping (WKNavigationActionPolicy)->Void) {
        decisionHandler(action.request.url==Bundle.main.url(forResource:"index",withExtension:"html") ? .allow : .cancel)
    }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,replyHandler:@escaping (Any?,String?)->Void) {
        guard message.frameInfo.isMainFrame,let obj=message.body as? [String:Any] else {replyHandler(nil,"请求无效");return}
        do {
            if let text=obj["hash"] as? String {
                replyHandler(SHA256.hash(data:Data(text.utf8)).map{ String(format:"%02x",$0) }.joined(),nil);return
            }
            if let text=obj["notify"] as? String {
                let center=UNUserNotificationCenter.current()
                center.requestAuthorization(options:[.alert,.sound]) { allowed,_ in
                    guard allowed else { DispatchQueue.main.async{replyHandler(false,nil)};return }
                    let content=UNMutableNotificationContent()
                    content.title="UNIT · 租务提醒";content.body=text
                    center.add(UNNotificationRequest(identifier:"today",content:content,trigger:nil)){ err in
                        DispatchQueue.main.async{replyHandler(err==nil,nil)}
                    }
                }
                return
            }
            if obj["folder"] != nil {NSWorkspace.shared.open(backups);replyHandler(true,nil);return}
            if let name=obj["export"] as? String,let bytes=obj["data"] as? String,let data=Data(base64Encoded:bytes) {
                let panel=NSSavePanel()
                panel.nameFieldStringValue=(name as NSString).lastPathComponent
                panel.beginSheetModal(for:window){ result in
                    guard result == .OK, let path=panel.url else {replyHandler(false,nil);return}
                    do{try data.write(to:path,options:.atomic);replyHandler(true,nil)}catch{replyHandler(nil,"写入失败")}
                }
                return
            }
            if let snapshot=obj["snapshot"] as? String {
                let expected=obj["expected"] as? [String]
                guard let rows=expected, try store.read()==rows else {throw StoreError.stale}
                let bytes=Data(snapshot.utf8)
                if let records=obj["replace"] as? [String],let rev=obj["revision"] as? Int {
                    let file=backups.appendingPathComponent("before-"+UUID().uuidString+".unit")
                    try bytes.write(to:file,options:.atomic)
                    guard try Data(contentsOf:file)==bytes else {throw StoreError.io}
                    try store.replace(records,revision:rev,expected:rows)
                    replyHandler(try store.read(),nil);return
                }
                guard let names=obj["slots"] as? [String],names.count==2 else {throw StoreError.invalid}
                for name in names {
                    guard name.range(of:"^(day|week)-[0-9]{4}-[0-9]{2}-[0-9]{2}$",options:.regularExpression) != nil else {throw StoreError.invalid}
                    let file=backups.appendingPathComponent("auto-"+name+".unit")
                    try bytes.write(to:file,options:.atomic)
                    guard try Data(contentsOf:file)==bytes else {throw StoreError.io}
                }
                let files=try FileManager.default.contentsOfDirectory(atPath:backups.path)
                for (kind,n) in [("day",7),("week",4)] {
                    let pattern="^auto-"+kind+"-[0-9]{4}-[0-9]{2}-[0-9]{2}\\.unit$"
                    for old in files.filter({$0.range(of:pattern,options:.regularExpression) != nil}).sorted(by:>).dropFirst(n) {
                        try FileManager.default.removeItem(at:backups.appendingPathComponent(old))
                    }
                }
                replyHandler(true,nil);return
            }
            if let payload=obj["save"] as? String,let rev=obj["revision"] as? Int {try store.append(payload,at:rev,expected:obj["expected"] as? [String])}
            replyHandler(try store.read(),nil)
        } catch StoreError.stale {replyHandler(nil,"数据已更新，请重新打开 UNIT 后再试。")}
        catch {replyHandler(nil,"读写失败。请重启核对流水后再试。")}
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool {true}
}
if CommandLine.arguments.count==3 && CommandLine.arguments[1]=="--check-upgrade" {
    let testDir = URL(fileURLWithPath:CommandLine.arguments[2])
    let db = try developmentStore(testDir)
    print(String(data:try JSONSerialization.data(withJSONObject:db.read()),encoding:.utf8)!)
} else if CommandLine.arguments.count==3 && ["--check","--check-restore"].contains(CommandLine.arguments[1]) {
    let file=CommandLine.arguments[2]
    let db=try Store(file)
    let rows=try db.read()
    if CommandLine.arguments[1]=="--check-restore" {
        let records=try JSONSerialization.jsonObject(with:FileHandle.standardInput.readDataToEndOfFile()) as! [String]
        try db.replace(records,revision:rows.count)
        do {try db.replace(records+records,revision:records.count);fatalError("invalid restore")}catch StoreError.invalid {}
        let checkRows=try db.read()
        precondition(checkRows==records)
        if !records.isEmpty {
            var other=records
            other[0]+=" "
            do {try db.replace([],revision:records.count,expected:other);fatalError("stale restore")}catch StoreError.stale {}
            do {try db.append(records[0],at:records.count,expected:other);fatalError("stale save")}catch StoreError.stale {}
        }
        print("restore OK");exit(0)
    }
    if rows.isEmpty {
        let value=String(data:FileHandle.standardInput.readDataToEndOfFile(),encoding:.utf8)!
        let events=try JSONSerialization.jsonObject(with:Data(value.utf8)) as! [String]
        for (n,e) in events.enumerated() {try db.append(e,at:n);try db.append(e,at:n)}
        do { try db.append(events.last!,at:0);fatalError("stale write") } catch StoreError.stale {}
    }
    print(String(data:try JSONSerialization.data(withJSONObject:db.read()),encoding:.utf8)!)
} else {
    let app=NSApplication.shared
    let delegate=App()
    app.delegate=delegate
    app.setActivationPolicy(.regular)
    app.run()
}
