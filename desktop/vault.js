// Append-only encrypted log. No mutable shared head: a fork cannot silently replace another writer.
const vRand=n=>crypto.getRandomValues(new Uint8Array(n))
function vBytes(s){
 const raw=atob(s),out=new Uint8Array(raw.length)
 for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i)
 return out
}
const vHash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',utf(s))),x=>x.toString(16).padStart(2,'0')).join('')
const vKey=Ledger.derive
async function vSeal(key,scope,value){
 const iv=vRand(12)
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf('UNIT4/'+scope)},key,utf(JSON.stringify(value)))
 return JSON.stringify([base64(iv),base64(new Uint8Array(data))])
}
async function vRead(key,scope,text){
 try{
   const [iv,cipher]=JSON.parse(text)
   const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:vBytes(iv),additionalData:utf('UNIT4/'+scope)},key,vBytes(cipher))
   return JSON.parse(new TextDecoder().decode(bytes))
 }catch{throw Error('口令不正确或密文校验失败，未加载账本')}
}
function vValidate(records){
 check(Array.isArray(records),'无效记录')
 for(const e of records){
   for(const k of ['id','target','unit','lease','who','book','utilityLease','fileId'])if(e[k]||k==='id')check(typeof e[k]==='string'&&/^[a-f0-9-]{36}$/i.test(e[k]),'记录编号异常')
   for(const k of ['day','start','end','due','arrival','openDay','signedOn'])if(e[k])check(/^\d{4}-\d\d-\d\d$/.test(e[k])&&iso(new Date(e[k]))===e[k],'日期异常')
   if(e.type==='file')check(fileReference(e)||safeFile(e),'附件异常')
 }
 const data=replay(records);inspectBooks(data);return data
}
function vChain(names){
 const chain=names.filter(n=>/\.u4$/i.test(n)).sort()
 chain.forEach((n,i)=>check(n.startsWith(String(i).padStart(8,'0')+'-')&&/^\d{8}-[a-f0-9]{64}\.u4$/.test(n),'检测到版本分叉、缺失或同步未完成。已停止写入，请保留全部文件。'))
 return chain
}
const vMaster=Ledger.master
async function vCreate(io,password,records,source){
 const salt=base64(vRand(16)),raw=base64(vRand(32))
 const recovery='UNIT-'+Array.from(vRand(24),x=>x.toString(16).padStart(2,'0')).join('').match(/.{6}/g).join('-')
 const wrap=async (p,tag)=>vSeal(await vKey(p,salt),tag,raw)
 const keys={password:await wrap(password,'password'),recovery:await wrap(recovery,'recovery')}
 const v={io,salt,keys,key:await vMaster(raw),chain:[],records:[],lazy:!!io.lazy}
 if(io.login)v.session=raw
 v.source=source
 await vAppend(v,records)
 delete v.source
 return {v,recovery}
}
const vUnwrap=(header,password,mode)=>Ledger.unwrap(header,password,mode,vRead)
async function vUnlock(header,password,mode){
 check(header.schema===undefined||header.schema===(header.keys?2:1),'账本格式不兼容，请检查 UNIT 版本')
 if(!header.keys){
   check(mode==='password','旧版账本需要原口令')
   return vKey(password,header.salt)
 }
 return vMaster(await vUnwrap(header,password,mode))
}
async function vZip(records){
 if(records.length<8||typeof CompressionStream==='undefined')return records
 const input=new Blob([JSON.stringify(records)]).stream()
 const bytes=await new Response(input.pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
 return {gzip:base64(new Uint8Array(bytes))}
}
async function vUnzip(batch){
 if(!batch.gzip)return batch
 check(typeof DecompressionStream!=='undefined','请升级浏览器或系统以读取压缩快照')
 const input=new Blob([vBytes(batch.gzip)]).stream()
 return JSON.parse(await new Response(input.pipeThrough(new DecompressionStream('gzip'))).text())
}
const vBlob=e=>e.pdf12?.blob||(e.type==='file'?e.blob:undefined)
async function vFetch(v,id,item){
 const name=item.blob
 check(/^[a-f0-9]{64}[.]u4a$/.test(name),'附件路径异常')
 const text=await v.io.read(name)
 check(await vHash(text)+'.u4a'===name,'附件校验失败')
 const content=await vRead(v.key,'file/'+id,text)
 check(safeFile({...item,content}),'文件类型异常')
 return content
}
async function attachmentData(f){
 if(!f.blob)return f
 try{return {...f,content:await vFetch(vault,f.id,f)}}
 catch{toast('附件缺失或损坏，请从备份核对「'+f.name+'」。账本仍可使用。');return null}
}
async function vAttachments(v,batch,write){
 const result=[]
 for(const entry of batch){
   if(entry.type!=='file'&&!entry.pdf12){result.push(entry);continue}
   const e={...entry}
   const item=e.pdf12?(e.pdf12={...e.pdf12}):e
   if(write){
     if(item.blob){
       check(v.source,'缺少附件来源')
       item.content=await vFetch(v.source,e.id,item)
     }
     const text=await vSeal(v.key,'file/'+e.id,item.content)
     const name=await vHash(text)+'.u4a'
     await v.io.write(name,text)
     check(await v.io.read(name)===text,'附件写入未通过校验')
     item.blob=name;item.encodedLength=item.content.length;delete item.content
   }else if(item.blob&&!v.lazy){
     item.content=await vFetch(v,e.id,item)
     delete item.blob;delete item.encodedLength
   }
   result.push(e)
 }
 return result
}
async function vCache(v){
 if(!v.io.cache||!v.lazy||!v.keys)return
 const length=v.chain.length
 if(length<16||length-(v.cached||0)<16)return
 const head=v.chain[length-1]
 const payload={length,proof:await vHash(v.chain.join(',')),batch:await vZip(v.records)}
 const text=await vSeal(v.key,'snapshot/'+head,payload)
 await v.io.cache(v.chain[0],JSON.stringify({head,text}))
 v.cached=length
}
async function vLoad(io,password,mode='password',options={}){
 const names=await io.list(),chain=vChain(names)
 check(chain.length,'未找到 UNIT 加密账本')
 const v={io,chain,records:[],lazy:!!io.lazy}
 let prev='root'
 for(let i=0;i<chain.length;i++){
   const name=chain[i],text=await io.read(name)
   check(name.slice(9,73)===await vHash(text),'密文损坏，请等待同步完成或从备份恢复')
   const block=JSON.parse(text)
   if(!i){
     v.salt=block.salt;v.keys=block.keys
     check(block.schema===undefined||block.schema===(v.keys?2:1),'账本格式不兼容')
     if(options.key)v.key=options.key
     else if(mode==='local'&&io.login)v.key=await vMaster(password)
     else if(io.login&&mode==='password'){
       v.session=v.keys?await vUnwrap(block,password,mode):await Ledger.sessionBytes(password,v.salt)
       v.key=await vMaster(v.session)
     }else v.key=await vUnlock(block,password,mode)
     if(io.cache&&v.lazy&&v.keys&&!options.full){
       try{
         const cache=JSON.parse(await io.cache(name))
         const payload=await vRead(v.key,'snapshot/'+cache.head,cache.text)
         const n=payload.length
         check(n>0&&chain[n-1]===cache.head&&payload.proof===await vHash(chain.slice(0,n).join(',')),'快照已过期')
         const rows=await vUnzip(payload.batch)
         vValidate(rows)
         v.records=rows;v.cached=n;i=n-1;prev=cache.head;continue
       }catch{/* Cache is disposable. Re-read the authoritative log. */}
     }
   }
   const batch=await vUnzip(await vRead(v.key,prev,block.data))
   check(Array.isArray(batch),'账本损坏')
   for(const e of v.keys?await vAttachments(v,batch,false):batch)v.records.push(e)
   prev=name
 }
 vValidate(v.records)
 if(io.witness)await io.witness(chain[0],chain.at(-1))
 const available=new Set(names)
 v.missing=v.records.filter(e=>vBlob(e)&&!available.has(vBlob(e))).length
 await vCache(v).catch(()=>{})
 return v
}
async function vAppend(v,batch){
 const {io,chain,salt,key}=v
 const records=v.records.concat(batch)
 vValidate(records)
 const indexed=v.keys?await vAttachments(v,batch,true):batch
 const stored=v.keys?await vZip(indexed):batch
 const data=await vSeal(key,chain.at(-1)||'root',stored)
 const text=JSON.stringify(chain.length?{data}:{schema:v.keys?2:1,salt,keys:v.keys,data})
 const name=String(chain.length).padStart(8,'0')+'-'+await vHash(text)+'.u4'
 check(vChain(await io.list()).join()===chain.join(),'另一设备已更新，请重新打开账本后再操作')
 await io.write(name,text,chain.at(-1)||"root")
 check(await io.read(name)===text,'写入未能核实，请重新打开核对')
 const latest=vChain(await io.list())
 check(latest.join()===chain.concat(name).join(),'账本有新版本，请重新打开核对，避免重复录入')
 v.chain=latest;v.records=v.lazy?v.records.concat(indexed):records
 await vCache(v).catch(()=>{})
}
async function vBackup(v,linked=false){
 const records=linked?v.records:await vAttachments({...v,lazy:false},v.records,false)
 const data=await vSeal(v.key,'backup',{time:new Date().toISOString(),linked,records:v.keys?await vZip(records):records})
 return JSON.stringify({format:'UNIT4',schema:v.keys?2:1,salt:v.salt,keys:v.keys,data})
}
async function vBackupContent(file,key){
 check(file.format==='UNIT4','请选择 .unit4 备份')
 const value=await vRead(key,'backup',file.data)
 value.records=await vUnzip(value.records)
 vValidate(value.records)
 check(value.linked||!value.records.some(vBlob),'备份缺少附件内容')
 return value
}
async function vRestore(text,password,mode='password',source){
 const file=JSON.parse(text)
 const key=await vUnlock(file,password,mode)
 const value=await vBackupContent(file,key)
 if(value.linked&&value.records.some(vBlob)){
   check(source,'请选择此备份所在的完整目录')
   source.key=key
   source.io=await source.choose()
   await vAudit(source,value.records)
 }
 return value.records
}
async function vAudit(v,records){
 for(const e of records)if(vBlob(e))await vFetch(v,e.id,e.pdf12||e)
}
async function vVerifiedCopy(old,records,io,password){
 const created=await vCreate(io,password,records,old)
 const fresh=await vLoad(io,password,'password',{full:true})
 const normalized=rows=>rows.map(e=>{
   if(!e.pdf12&&e.type!=='file')return e
   const copy={...e}
   const f=e.pdf12?(copy.pdf12={...e.pdf12}):copy
   delete f.blob;delete f.content;delete f.encodedLength
   return copy
 })
 check(canonicalRecords(normalized(records))===canonicalRecords(normalized(fresh.records)),'新账本回读不一致')
 for(let i=0;i<records.length;i++){
   const e=records[i],f=e.pdf12||e
   if(!e.pdf12&&e.type!=='file')continue
   const next=fresh.records[i].pdf12||fresh.records[i]
   const before=f.blob?await vFetch(old,e.id,f):f.content
   check(before===(next.blob?await vFetch(fresh,e.id,next):next.content),'新账本附件回读不一致')
 }
 return {v:fresh,recovery:created.recovery}
}
// Platform adapter
let vault=null,vBackupIO=null,vBusy=false,backupTask=null,backupPending=false,ending=false
// Only the directory handle and encrypted root filename are persisted.
function browserRecent(value,slot='last'){
 if(typeof indexedDB==='undefined')return Promise.resolve(null)
 return new Promise((resolve,reject)=>{
   const req=indexedDB.open('UNIT.recentLedger.v1',1)
   req.onupgradeneeded=()=>req.result.createObjectStore('locations')
   req.onerror=req.onblocked=()=>reject(Error('无法获取上次的位置'))
   req.onsuccess=()=>{
     const conn=req.result
     try{
       const tx=conn.transaction('locations',value?'readwrite':'readonly'),store=tx.objectStore('locations')
       const op=value?store.put(value,slot):store.get(slot)
       tx.oncomplete=()=>{conn.close();resolve(op.result)}
       tx.onabort=()=>{conn.close();reject(tx.error)}
     }catch(err){conn.close();reject(err)}
   }
 })
}
async function lastLedger(){
 if(!nativeApp)return browserRecent()
 const first=await call({vault:'recent'})
 return first?{first}:null
}
const missingLedger='上次的账本不可用。请检查同步盘是否在线，或选择其他账本。'
async function vFolder(backup=false,recent=null,stage=false,detached=false){
 if(nativeApp){
   const send=(op,name,data,prior)=>call({vault:op,backup,stage,detached,name:name||'',data:data||'',prior:prior||''})
   const created=stage?await send('sibling'):''
   if(recent)check(await send('resume'),missingLedger)
   else if(!created)check(await send('choose'),'未选择目录')
   return {created,lazy:true,login:!stage&&!backup,cache:(n,t)=>send('cache',n,t),witness:(n,t)=>send('witness',n,t),remove:n=>send('remove',n),remember:first=>send('remember',first),list:()=>send('list'),read:n=>send('read',n),write:(n,t,prior)=>send('write',n,t,prior)}
 }
 check(window.showDirectoryPicker,'请用桌面版 Edge 或 Chrome 打开')
 const d=recent?recent.handle:await window.showDirectoryPicker({mode:'readwrite',id:backup?'unit-backup':'unit-vault'})
 if(recent)check(d&&await d.requestPermission({mode:'readwrite'})==='granted',missingLedger)
 return {lazy:true,handle:d,remove:n=>d.removeEntry(n),remember:first=>browserRecent({first,handle:d},backup?'backup-'+first:'last'),async list(){const names=[];for await(const n of d.keys())names.push(n);return names},
 async read(n){return (await (await d.getFileHandle(n)).getFile()).text()},
 async write(n,t){
   const f=await d.getFileHandle(n,{create:true}),w=await f.createWritable()
   try{await w.write(t);await w.close()}catch(e){await w.abort().catch(()=>{});throw e}
 }}
}
async function vaultSave(batch){
 check(vault&&!vBusy,'账本忙，请稍后重试')
 vBusy=true
 try{
   await vAppend(vault,batch)
   if(vBackupIO)queueBackup()
   return vault.records.map(e=>JSON.stringify(e))
 }finally{vBusy=false}
}
function queueBackup(){
 backupPending=true
 if(backupTask)return
 backupTask=(async()=>{
   while(backupPending&&!ending){
     backupPending=false
     try{await vaultSnapshot()}
     catch{recoveryNote='自动备份失败，账本已保存。请检查备份目录';$('status').textContent=recoveryNote}
   }
 })().finally(()=>{backupTask=null})
}
async function exportDirectory(){
 if(vBusy||backupTask)return toast('请等待当前写入结束')
 vBusy=true
 try{
   const folder=await vFolder(true,null,false,true)
   check(!(await folder.list()).some(n=>!n.startsWith('.')),'请选择空目录')
   await vaultSnapshot(false,folder)
   toast('已导出并校验目录备份')
 }catch(e){toast(String(e))}finally{vBusy=false}
}
async function vaultSnapshot(manual=false,dest=vBackupIO){
 const v={...vault}
 if(manual||!dest){
   if(v.records.reduce((size,e)=>size+(vBlob(e)?((e.pdf12||e).encodedLength||11184812):0),0)>96*1024*1024){
     popup('导出加密备份','<p>附件较多，请选择独立目录保存分文件备份。请同时保留清单和附件。</p>'+button('选择导出目录','closeModal();exportDirectory()','primary'))
     return
   }
   const text=await vBackup(v)
   await vBackupContent(JSON.parse(text),v.key)
   return download('UNIT-'+today()+'.unit4',utf(text))
 }
 const current=async()=>check(vChain(await v.io.list()).join()===v.chain.join(),'账本版本已变化，暂停自动备份')
 await current()
 const prefix='UNIT-'+(await vHash('UNIT-1.0/'+v.salt)).slice(0,12)+'-'
 const n=prefix+today()+'.unit4'
 const names=new Set(await dest.list())
 check(![...names].some(name=>name.endsWith('.u4')),'请选择独立的备份目录')
 const linked=v.records.some(vBlob)
 const audit=!names.has(n)||dest.checked!==prefix
 for(const e of v.records){
   const name=vBlob(e)
   if(!name)continue
   if(!names.has(name)){
     const text=await v.io.read(name)
     check(await vHash(text)+'.u4a'===name,'原附件校验失败')
     await dest.write(name,text)
     await vFetch({key:v.key,io:dest},e.id,e.pdf12||e)
   }else if(audit)await vFetch({key:v.key,io:dest},e.id,e.pdf12||e)
 }
 const text=await vBackup(v,linked)
 const verify=async t=>{
   check(t===text,'备份回读失败')
   const value=await vBackupContent(JSON.parse(t),v.key)
   check(JSON.stringify(value.records)===JSON.stringify(v.records),'备份记录不一致')
 }
 await verify(text)
 await current()
 await dest.write(n,text)
 await verify(await dest.read(n))
 dest.checked=prefix
 for(const old of Ledger.rotate(await dest.list(),prefix))if(old!==n)await dest.remove(old)
 recoveryNote='加密备份已验证 · '+today()
}
async function vaultAuto(){
 if(vBusy||backupTask)return toast('备份进行中')
 vBusy=true
 const previous=vBackupIO
 try{
   const chosen=await vFolder(true,null,false,true)
   await vaultSnapshot(false,chosen)
   if(nativeApp){
     await call({vault:'remember',backup:true,name:vault.chain[0]})
     vBackupIO=await vFolder(true,{first:vault.chain[0]})
   }else{await chosen.remember(vault.chain[0]);vBackupIO=chosen}
   toast(recoveryNote);settings()
 }catch(e){vBackupIO=previous;toast(String(e))}finally{vBusy=false}
}
async function vaultCheck(quiet=false){
 try{
   const chain=vChain(await vault.io.list())
   check(chain.join()===vault.chain.join(),'目录有变化，请退出登录后重新打开账本')
   if(!quiet){
     const full=await vLoad(vault.io,null,'password',{full:true,key:vault.key})
     check(canonicalRecords(full.records)===canonicalRecords(vault.records),'记录不一致，请退出登录后重新打开')
     for(const e of full.records)if(vBlob(e)){
       try{await vFetch(full,e.id,e.pdf12||e)}catch{throw Error('附件异常，请从备份核对「'+(e.pdf12||e).name+'」')}
     }
     toast('账本和附件已核对 · '+events.length+' 条操作')
   }
 }catch(e){$('status').textContent='请核对账本版本';toast(String(e))}
}
async function vaultLock(){
 if(vBusy||busy){setTimeout(vaultLock,500);return}
 if(ending)return
 ending=true
 if(nativeApp){
   try{await call({vault:'logout'})}
   catch{ending=false;toast('未能确认退出登录，请检查钥匙串后重试');return}
 }
 document.body.replaceChildren()
 location.reload()
}
async function resumeBackups(){
 const first=vault.chain[0]
 try{
   const prior=nativeApp?await call({vault:'recent',backup:true}):await browserRecent(null,'backup-'+first)
   if(!prior||(nativeApp?prior:prior.first)!==first)return
   if(!nativeApp&&await prior.handle.queryPermission({mode:'readwrite'})!=='granted')throw Error()
   vBackupIO=await vFolder(true,nativeApp?{first}:prior)
   recoveryNote='已连接自动备份目录'
 }catch{vBackupIO=null;recoveryNote='自动备份目录不可用，请重新选择';toast(recoveryNote)}
}
async function vaultGate(){
 document.body.classList.add('locked')
 const m=$('modal')
 m.oncancel=e=>e.preventDefault()
 m.innerHTML='<form id="unlock"><h2>UNIT <span style="color:var(--leaf)">✳</span></h2><label id="vOptions">账本<select id="vMode"><option value="recent" id="vLastOption" hidden>上次使用的账本</option><option value="open">打开加密账本</option><option value="create">新建加密账本</option><option value="restore">恢复加密备份至新目录</option><option value="legacy">导入旧版 .unit 至新目录</option></select></label><input type="file" id="vSource" hidden><label id=vSecret>账本口令<input required type=password autocomplete=off id="vPass"></label><label id="vAgain" hidden>再次输入口令<input type=password autocomplete=off id="vConfirm"></label><label id=vRescueLine class=checkLine><input id=vRescue type=checkbox>使用恢复码</label><p id="vHint"></p><p id="vError" role=alert class=warn></p><button class=primary id="vOpen">选择账本文件夹</button><button type=button id="vOther" class=quiet>其他账本与恢复</button></form>'
 const mode=$('vMode'),src=$('vSource')
 let recent=null,loading=true,submitting=false
 $('vRescue').onchange=()=>{$('vPass').value='';$('vSecret').firstChild.nodeValue=$('vRescue').checked?'恢复码':'账本口令'}
 const other=$('vOther'),open=$('vOpen')
 open.disabled=true;other.hidden=true;$('vOptions').hidden=true
 open.textContent='正在读取账本位置…'
 mode.onchange=()=>{
   const quick=mode.value==='recent'
   $('vRescueLine').hidden=['legacy','create'].includes(mode.value)
   $('vRescue').checked=false
   if($('vSecret').firstChild)$('vSecret').firstChild.nodeValue='账本口令'
   $('vOptions').hidden=quick;other.hidden=!quick
   open.textContent=quick?'解锁':'选择账本文件夹'
   $('vError').textContent=''
   $('vHint').hidden=quick
   $('vConfirm').required=['create','legacy'].includes(mode.value)
   const newKey=['create','legacy'].includes(mode.value)
   src.hidden=!['restore','legacy'].includes(mode.value)
   $('vAgain').hidden=!newKey
   $('vHint').textContent=mode.value==='open'?'请等同步盘完成同步再打开。每次只在一台设备上编辑。':(newKey?'新口令至少 12 位，遗失无法找回。':'输入备份原口令。')+'选择独立空文件夹。旧文件会保留在原处。'
 }
 other.onclick=()=>{mode.value='open';mode.onchange();mode.focus?.()}
 m.onsubmit=e=>e.preventDefault()
 m.showModal()
 try{recent=await lastLedger()
 }catch{}
 $('vLastOption').hidden=!recent
 mode.value=recent?'recent':'open'
 m.onsubmit=null;loading=false;open.disabled=false;mode.onchange();$('vPass').focus?.()
 const enter=async (e,local='')=>{
   e.preventDefault()
   if(loading||submitting)return
   submitting=true;other.disabled=mode.disabled=true
   const kind=mode.value,source=src.files[0]
   const auth=local?'local':$('vRescue').checked?'recovery':'password'
   let p=local||$('vPass').value,code=''
   $('vOpen').disabled=true;$('vError').textContent=''
   try{
     check(crypto.subtle,'当前环境不支持加密')
     if(['create','legacy'].includes(kind))check(p.length>=12&&p===$('vConfirm').value,'请确认口令一致且至少 12 位')
     if(['restore','legacy'].includes(kind))check(source,'请选择备份文件')
     const io=await vFolder(false,kind==='recent'?recent:null)
     if(kind==='recent'||kind==='open'){
       if(kind==='recent')check((await io.list().catch(()=>[])).includes(recent.first),missingLedger)
       vault=await vLoad(io,p,auth)
     }
     else{
       check(!(await io.list()).some(n=>!n.startsWith('.')),'请使用空文件夹')
       const sourceFolder={choose:async()=>{
         toast('请选择 .unit4 所在的备份目录以读取附件')
         return vFolder(true,null,false,true)
       }}
       const records=kind==='create'?[]:kind==='legacy'?(await unpack(await source.text())).records:await vRestore(await source.text(),p,auth,sourceFolder)
       const data=vValidate(records)
       if(kind!=='create'&&!await vApprove(data,records.length))return
       if(auth==='recovery')p=await chooseNewSecret()
       const created=await vVerifiedCopy(sourceFolder,records,io,p)
       vault=created.v;code=created.recovery
     }
     $('vPass').value='';$('vConfirm').value=''
     let remembered=true
     if(kind!=='recent')try{await io.remember(vault.chain[0])}catch{remembered=false}
     let loginFailed=false
     if(nativeApp&&!local){
       try{
         if(remembered&&vault.session)await call({vault:'login',name:vault.chain[0],data:vault.session})
         else await call({vault:'logout'})
       }catch{loginFailed=true}
       finally{delete vault.session}
     }
     const rendered=vault.records.map(x=>JSON.stringify(x))
     m.close();m.innerHTML='';m.oncancel=null;document.body.classList.remove('locked')
     recoveryNote='请设置加密备份目录或导出备份'
     try{apply(rendered);go(0)}catch{document.body.replaceChildren('账本显示失败。请重新打开 UNIT，保留原目录和备份。');return}
     if(!remembered)toast('本次已解锁。无法记住目录，下次请重新选择。')
     await resumeBackups()
     if(vBackupIO&&!vault.missing&&!code)queueBackup()
     if(loginFailed)$('status').textContent='钥匙串不可用 · 下次需口令'
     if(vault.missing)$('status').textContent='缺少 '+vault.missing+' 个附件 · 请核对备份'
     if(code&&typeof showRecovery==='function')showRecovery(code)
     if(auth==='recovery'&&!code)toast('已用恢复码解锁。请在设置中更换口令。')
     window.addEventListener('pageshow',e=>{if(e.persisted)vaultLock()})
     window.addEventListener('focus',()=>{if(!vBusy&&!ending)vaultCheck(true)})
   }catch(err){vault=null;$('vError').textContent=String(err);$('vPass').value='';$('vConfirm').value=''}
   finally{submitting=false;other.disabled=mode.disabled=open.disabled=false}
 }
 $('unlock').onsubmit=enter
 if(nativeApp&&recent){
   loading=true;open.disabled=other.disabled=true
   let key=''
   try{key=await call({vault:'session',name:recent.first})}catch{}
   loading=false;open.disabled=other.disabled=false
   if(key)await enter({preventDefault(){}},key)
 }
}
function vApprove(data,n){
 return new Promise(resolve=>{
   const d=document.createElement('dialog')
   d.innerHTML='<h2>确认导入</h2><p>'+n+' 条操作 · '+data.homes.length+' 套房源 · '+data.leases.length+' 份合同 · '+data.files.length+' 个附件</p><p>将写入新文件夹。原账本保持不变。</p><button>取消</button> <button class=primary>确认</button>'
   document.body.append(d)
   d.oncancel=()=>{d.remove();resolve(false)}
   d.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{d.remove();resolve(!!i)})
   d.showModal()
 })
}
