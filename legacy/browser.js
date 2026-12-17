function device(){
 let value=localStorage.getItem('unit.device')
 if(!value){value=(nativeApp?'Mac-':'Web-')+uuid().slice(0,6);localStorage.setItem('unit.device',value)}
 return value
}
async function pack(records=events,files=db.files.length){
 const data={format:'UNIT-1',device:device(),time:new Date().toISOString(),count:records.length,files,records}
 return JSON.stringify({data,checksum:await digest(JSON.stringify(data))})
}
async function keyHash(input,salt){
 const k=await crypto.subtle.importKey('raw',utf(input),'PBKDF2',false,['deriveBits'])
 return base64(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:utf(salt),iterations:200000},k,256)))
}
async function onReady(){
 if(typeof window==='undefined')return
 try{
   if(events.length)await writeLocked(()=>saveRecovery(storedRows))
 }catch(e){$('status').textContent='请检查备份设置'}
}

function writeLocked(fn){
 return !nativeApp&&typeof navigator!=='undefined'&&navigator.locks?navigator.locks.request('unit-ledger-v1',fn):fn()
}
function backupSlots(d){
 return ['day-'+d,'week-'+plus(d,-((new Date(d).getUTCDay()+6)%7))]
}
function pruneKeys(keys){
 return [['day-',7],['week-',4]].flatMap(([p,n])=>keys.filter(k=>k.startsWith(p)).sort().reverse().slice(n))
}
function webRecovery(key,value){
 const demo=typeof sampleStore!=='undefined'
 if(demo){
   if(key)sampleStore.set('s:'+key,value)
   const keys=[...sampleStore.keys()].filter(k=>k.startsWith('s:')).map(k=>k.slice(2))
   for(const k of pruneKeys(keys))sampleStore.delete('s:'+k)
   return keys.filter(k=>sampleStore.has('s:'+k)).map(k=>[k,sampleStore.get('s:'+k)])
 }
 return new Promise((resolve,reject)=>{
   const req=indexedDB.open('UNIT.FinanceBackups.'+location.pathname,1)
   req.onupgradeneeded=()=>req.result.createObjectStore('copies')
   req.onerror=()=>reject(req.error)
   req.onsuccess=()=>{
     const conn=req.result,tx=conn.transaction('copies',key?'readwrite':'readonly'),s=tx.objectStore('copies'),out=[]
     tx.oncomplete=()=>{conn.close();resolve(out)}
     tx.onabort=()=>{conn.close();reject(tx.error||Error('备份校验失败'))}
     if(key){
       s.put(value,key)
       const read=s.get(key)
       read.onsuccess=()=>{if(read.result!==value)tx.abort()}
       const keys=s.getAllKeys()
       keys.onsuccess=()=>pruneKeys(keys.result).forEach(k=>s.delete(k))
     }else{
       const c=s.openCursor()
       c.onsuccess=()=>{const r=c.result;if(r){out.push([r.key,r.value]);r.continue()}}
     }
   }
 })
}
async function saveRecovery(rows){
 if(typeof window==='undefined')return true
 try{
   const records=rows.map(x=>JSON.parse(x))
   const snapshot=await pack(records,replay(records).files.length)
   const checked=await unpack(snapshot),slots=backupSlots(today())
   if(nativeApp)await call({snapshot,slots,expected:rows})
   else {
     await call({expected:rows})
     for(const name of slots)await webRecovery(name,snapshot)
   }
   recoveryNote=(typeof sampleStore!=='undefined'?'演示恢复点 · 刷新清空':'自动备份已校验')+' · '+new Date(checked.time).toLocaleString('zh-CN')+' · '+records.length+' 条。保留最近 7 个有记录的日期及 4 周。'
   return true
 }catch(err){
   recoveryNote=String(err).includes('账本已更新')?'自动备份失败，账本已更新，请刷新后再操作。':'自动备份失败，账本已保存。请导出完整备份并检查空间。'
   $('status').textContent=recoveryNote
   return false
 }
}
async function testCommit(e){
 if(typeof vaultGate==='function'){e.recordedAt=new Date().toISOString();return vaultSave([e])}
 e.recordedAt=new Date().toISOString();const original=storedRows.slice()
 return writeLocked(async ()=>{
   const result=await call({save:JSON.stringify(e),revision:original.length,expected:original})
   await saveRecovery(result)
   return result
 })
}
