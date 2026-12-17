import Foundation
import Security
import CryptoKit
import Darwin

// Local-only session. The disk ticket is useless without its random Keychain key.
struct LocalSession {
    enum Failure:Error {case keychain(OSStatus)}
    let directory:URL
    let service:String
    var ticket:URL {directory.appendingPathComponent("session-v1.bin")}
    var query:[String:Any] {
        [kSecClass as String:kSecClassGenericPassword,kSecAttrService as String:service,
         kSecAttrAccount as String:"local-session",kSecAttrSynchronizable as String:false]
    }
    func clear() throws {
        if FileManager.default.fileExists(atPath:ticket.path) {try FileManager.default.removeItem(at:ticket)}
        // Once the ticket is gone a leftover wrapping key alone cannot open a vault.
        // A denied keychain must never prevent signing out or upgrading.
        _ = SecItemDelete(query as CFDictionary)
    }
    func save(_ secret:String,for binding:String)throws {
        guard let bytes=Data(base64Encoded:secret),bytes.count==32 else {throw StoreError.invalid}
        try clear()
        let key=SymmetricKey(size:.bits256)
        var item=query
        item[kSecValueData as String]=key.withUnsafeBytes{Data($0)}
        let result=SecItemAdd(item as CFDictionary,nil)
        guard result==errSecSuccess else {throw Failure.keychain(result)}
        let box=try AES.GCM.seal(bytes,using:key,authenticating:Data(binding.utf8))
        guard let data=box.combined else {throw StoreError.io}
        try data.write(to:ticket,options:.atomic)
        try FileManager.default.setAttributes([.posixPermissions:0o600],ofItemAtPath:ticket.path)
    }
    func read(_ binding:String)throws -> String {
        let data=try Data(contentsOf:ticket)
        var q=query
        q[kSecReturnData as String]=true
        var obj:CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary,&obj)==errSecSuccess,
              let key=obj as? Data,key.count==32 else {throw StoreError.io}
        return try AES.GCM.open(AES.GCM.SealedBox(combined:data),using:SymmetricKey(data:key),
                                authenticating:Data(binding.utf8)).base64EncodedString()
    }
}

struct DiskLedger {
    let root:URL
    let local:URL
    static func digest(_ data:Data)->String {SHA256.hash(data:data).map{String(format:"%02x",$0)}.joined()}
    func mark(_ first:String, _ ext:String)throws->URL {
        guard first.range(of:"^00000000-[a-f0-9]{64}[.]u4$",options:.regularExpression) != nil else {throw StoreError.invalid}
        try FileManager.default.createDirectory(at:local,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
        return local.appendingPathComponent(first+"."+ext)
    }
    func names() throws -> [String] {
        try FileManager.default.contentsOfDirectory(atPath:root.path).filter{$0.lowercased().hasSuffix(".u4")}.sorted()
    }
    func witness(_ first:String,_ latest:String,save:Bool)throws {
        let url=try mark(first,"head")
        let chain=try names()
        guard chain.first==first, chain.last==latest else {throw StoreError.stale}
        if FileManager.default.fileExists(atPath:url.path){
            let prior=try String(contentsOf:url,encoding:.utf8)
            guard chain.contains(prior) else {throw StoreError.stale}
        }
        if save {try Data(latest.utf8).write(to:url,options:.atomic)}
    }
    func exclusive<T>(_ work:()throws->T)throws -> T {
        let fd=open(root.path,O_RDONLY|O_DIRECTORY|O_NOFOLLOW)
        guard fd>=0 else {throw StoreError.io}
        defer{close(fd)}
        guard flock(fd,LOCK_EX|LOCK_NB)==0 else {throw StoreError.stale}
        defer{flock(fd,LOCK_UN)}
        return try work()
    }
    func publish(_ data:Data,to url:URL,expected:String?)throws {
        try exclusive{
            let name=url.lastPathComponent
            if name.hasSuffix(".u4"){
                let chain=try names()
                guard let prior=expected,prior==(chain.last ?? "root"),name.hasPrefix(String(format:"%08d-",chain.count)),
                      name==String(format:"%08d-",chain.count)+Self.digest(data)+".u4" else {throw StoreError.stale}
                if let first=chain.first { try witness(first,prior,save:false) }
            }else if name != Self.digest(data)+".u4a" {throw StoreError.invalid}
            let temp=root.appendingPathComponent(".unit-"+UUID().uuidString+".pending")
            let fd=open(temp.path,O_WRONLY|O_CREAT|O_EXCL|O_NOFOLLOW,0o600)
            guard fd>=0 else {throw StoreError.io}
            let h=FileHandle(fileDescriptor:fd,closeOnDealloc:true)
            defer{try? h.close();unlink(temp.path)}
            try h.write(contentsOf:data)
            try h.synchronize()
            guard renamex_np(temp.path,url.path,UInt32(RENAME_EXCL))==0 else {throw StoreError.io}
            let directoryFD=open(root.path,O_RDONLY|O_DIRECTORY|O_NOFOLLOW)
            if directoryFD>=0 { _ = fsync(directoryFD);close(directoryFD) }
            if name.hasSuffix(".u4") {try witness(try names().first ?? name,name,save:true)}
        }
    }
}
