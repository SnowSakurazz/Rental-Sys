import Foundation
import SQLite3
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

// Snapshot the latest available prior release once, leaving the original database readable by that build.
func developmentStore(_ dir: URL) throws -> Store {
    let prior=dir.appendingPathComponent("unit-dev3.sqlite")
    let fallback = FileManager.default.fileExists(atPath:prior.path) ? prior : dir.appendingPathComponent("unit.sqlite")
    let review = dir.appendingPathComponent("unit-review.sqlite")
    let old = FileManager.default.fileExists(atPath: review.path) ? review : fallback
    let dest = dir.appendingPathComponent("unit-finance.sqlite")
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


func runLegacyTests()throws {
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
    throw StoreError.invalid
}
}
