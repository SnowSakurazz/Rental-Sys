import Cocoa
import WebKit
import SQLite3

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
    func append(_ payload:String, at rev:Int) throws {
        guard let obj=try JSONSerialization.jsonObject(with:Data(payload.utf8)) as? [String:Any],
              let id=obj["id"] as? String, UUID(uuidString:id) != nil else {throw StoreError.invalid}
        try exec("BEGIN IMMEDIATE")
        do {
            let current=try read()
            if current.count != rev {
                if rev>=0 && rev<current.count && current[rev]==payload {try exec("COMMIT");return}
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

final class App: NSObject, NSApplicationDelegate, WKScriptMessageHandlerWithReply, WKNavigationDelegate {
    var window:NSWindow!
    var store:Store!
    func applicationDidFinishLaunching(_ notification: Notification) {
        do {
            let dir=FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support/UNIT-Dev")
            try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
            store=try Store(dir.appendingPathComponent("unit.sqlite").path)
            let config=WKWebViewConfiguration()
            config.userContentController.addScriptMessageHandler(self,contentWorld:.page,name:"unit")
            let web=WKWebView(frame:.zero,configuration:config)
            web.navigationDelegate=self
            let frame=NSScreen.main?.visibleFrame ?? NSRect(x:0,y:0,width:1280,height:800)
            window=NSWindow(contentRect:NSRect(x:0,y:0,width:min(1360,frame.width-50),height:min(880,frame.height-70)),styleMask:[.titled,.closable,.resizable,.miniaturizable],backing:.buffered,defer:false)
            window.title="UNIT   /   租务管理     ·     0.1.0-dev"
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
            if let payload=obj["save"] as? String,let rev=obj["revision"] as? Int {try store.append(payload,at:rev)}
            replyHandler(try store.read(),nil)
        } catch StoreError.stale {replyHandler(nil,"数据已更新，请重新打开 UNIT 后再试。")}
        catch {replyHandler(nil,"读写失败。请重启核对流水后再试。")}
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool {true}
}
if CommandLine.arguments.count==3 && CommandLine.arguments[1]=="--check" {
    let file=CommandLine.arguments[2]
    let db=try Store(file)
    let rows=try db.read()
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
