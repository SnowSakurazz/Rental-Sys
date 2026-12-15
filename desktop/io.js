const utf=s=>new TextEncoder().encode(s)
function base64(bytes){
 let text=''
 for(let i=0;i<bytes.length;i+=16000)text+=String.fromCharCode(...bytes.subarray(i,i+16000))
 return btoa(text)
}
async function download(name,data){
 if(nativeApp)return call({export:name,data:base64(data)})
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([data],{type:'application/octet-stream'}))
 link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000)
 return true
}
function zip(files){
 const out=[],dir=[]
 const word=n=>[n&255,(n>>>8)&255]
 const long=n=>[...word(n),...word(n>>>16)]
 for(const [path,data] of Object.entries(files)){
  const a=utf(data),p=utf(path)
  let crc=-1
  for(const v of a){
    crc^=v
    for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)
  }
  const info=[...word(20),0,0,0,0,0,0,33,0,...long(~crc),...long(a.length),...long(a.length),...word(p.length),0,0]
  dir.push(80,75,1,2,20,0,...info,0,0,0,0,0,0,0,0,0,0,...long(out.length),...p)
  out.push(80,75,3,4,...info,...p)
  for(const b of a)out.push(b)
 }
 const n=Object.keys(files).length
 return new Uint8Array(out.concat(dir,[80,75,5,6,0,0,0,0,...word(n),...word(n),...long(dir.length),...long(out.length),0,0]))
}
function workbook(data){
 const schema='http://schemas.openxmlformats.org/',rel=schema+'officeDocument/2006/relationships'
 const relation=(type,target)=>'<Relationships xmlns="'+schema+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+type+'" Target="'+target+'"/></Relationships>'
 const xml=data.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((value,j)=>{
   const ref=String.fromCharCode(65+j)+(i+1)
   if(/^[−]?¥[\d,.]+$/.test(value)&&['实收金额','收付金额','总租金','该期待收','定金余额'].includes(data[0][j]))return '<c r="'+ref+'"><v>'+value.replace('−','-').replace(/[¥,]/g,'')+'</v></c>'
   return '<c r="'+ref+'" t="inlineStr"><is><t>'+esc(value).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'')+'</t></is></c>'
 }).join('')+'</row>').join('')
 const ns=schema+'spreadsheetml/2006/main'
 return zip({
 '[Content_Types].xml':'<Types xmlns="'+schema+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
 '_rels/.rels':relation('officeDocument','xl/workbook.xml'),
 'xl/workbook.xml':'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="UNIT" sheetId="1" r:id="rId1"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':relation('worksheet','worksheets/sheet1.xml'),
 'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+ns+'"><cols><col min="1" max="10" width="24" customWidth="1"/></cols><sheetData>'+xml+'</sheetData></worksheet>'
 })
}
function exportCells(cols,items,ledger){
 if(!ledger)return [cols,...items.map(x=>x.cells)]
 return [[...cols,'方向','状态'],...items.map(({cells,r})=>[...cells,r.direction,r.voidDay?'已撤销':r.day?'已入账':'日期待补'])]
}
function excel(){download('UNIT-'+names[page]+'-'+today()+'.xlsx',workbook(exportCells(currentCols,rows,page===5))).catch(e=>toast(String(e)))}
async function digest(s){
 if(nativeApp)return call({hash:s})
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',utf(s))),b=>b.toString(16).padStart(2,'0')).join('')
}
function device(){
 let value=localStorage.getItem('unit.device')
 if(!value){value=(nativeApp?'Mac-':'Web-')+uuid().slice(0,6);localStorage.setItem('unit.device',value)}
 return value
}
async function pack(records=events,files=db.files.length){
 const data={format:'UNIT-1',device:device(),time:new Date().toISOString(),count:records.length,files,records}
 return JSON.stringify({data,checksum:await digest(JSON.stringify(data))})
}
async function unpack(text){
 const {data,checksum}=JSON.parse(text)
 check(data?.format==='UNIT-1'&&data.count===data.records?.length&&Array.isArray(data.records)&&await digest(JSON.stringify(data))===checksum,'文件校验失败，未更改数据')
 for(const e of data.records){
   check(/^[0-9a-f-]{36}$/i.test(e.id)&&typeof e.id==='string','记录编号不正确')
   for(const [k,v] of Object.entries(e)){
     if(['unit','who','target','lease','book','fileId'].includes(k)&&v)check(/^[0-9a-f-]{36}$/i.test(v),'引用编号不正确')
     if(['start','end','day','due','arrival','openDay','signedOn'].includes(k)&&v)check(/^\d{4}-\d{2}-\d{2}$/.test(v)&&iso(new Date(v))===v,'日期不正确')
     if(['amount','deposit','security','rent','fee','discount',...extraAmounts,'bookHeld'].includes(k))check(Number.isSafeInteger(v)&&v>=0,'金额无效')
   }
   if(e.type==='file')check(safeFile(e),'附件类型异常')
 }
 const test=replay(data.records);inspectBooks(test)
 check(test.files.length===data.files,'附件清单不符')
 return data
}
function safeFile(f){
 return (/\.pdf$/i.test(f.name)&&f.content.startsWith('JVBER'))||(/\.jpe?g$/i.test(f.name)&&f.content.startsWith('/9j/'))||(/\.png$/i.test(f.name)&&f.content.startsWith('iVBOR'))
}
async function saveAttachment(i){
 const f=db.files[i]
 if(safeFile(f))await download(f.name.replace(/[\\/:]/g,'_'),Uint8Array.from(atob(f.content),c=>c.charCodeAt(0)))
}
function chooseFileLease(i){
 const f=db.files[i],source=f.original||f.target
 const list=db.leases.filter(l=>l.unit===source||l.who===source)
 if(!list.length){popup('关联合同','请先登记该档案的租赁合同。文件会保留在原处。');return}
 popup('关联合同','<p>'+esc(f.name)+'</p><label>选择对应租期<select id="leaseChoice">'+option('','保留在原档案')+list.map(l=>option(l.id,l.home.name+' · '+l.person.name+' · '+l.start+' 至 '+(l.plannedEnd||l.end)+(l.cancelled?'（作废）':''))).join('')+'</select></label><p>保存后可从合同、租客和房源查看同一份附件。</p>'+button('保存关联','assignFileLease('+i+')','primary'))
 $('leaseChoice').value=f.target===source?'':f.target
}
async function assignFileLease(i){
 if(busy)return
 busy=true
 try{
   const file=db.files[i],lease=$('leaseChoice').value
   const e={id:uuid(),type:'fileLease',v:1,fileId:file.id,lease}
   replay([...events,e]);apply(await commitRecord(e))
   $('modal').close();render()
   const target=lease||file.original||file.target
   if(st().trail?.at(-1)?.id!==target)follow(target,record(target).type==='home'?0:2)
   toast(lease?'已关联至合同':'已保留在原档案')
 }catch(error){$('err').textContent=String(error)}finally{busy=false}
}
function fileKinds(key){
 return {person:['证件','其他资料'],home:['房产证','房屋照片','户型图','其他资料'],lease:['合同','入住照片','退租照片','其他资料']}[record(key).type]
}
function attach(key){
 popup('添加资料','<label>类别<select id=ft>'+fileKinds(key).map(c=>option(c,c)).join('')+'</select></label><input id=pick type=file accept=".pdf,.jpg,.jpeg,.png"><p>仅 PDF、JPG、PNG。单个文件上限 '+(nativeApp?'8 MB':'1 MB，浏览器存储空间有限')+'。文件随备份保存，未加密。</p>'+button('保存附件',"upload('"+key+"')",'primary'))
 $('pick').onchange=()=>{$('err').textContent=''}

}
async function upload(key){
 if(busy)return
 busy=true
 try{
  const f=$('pick').files[0]
  check(f,'请先选择附件')
  $('err').textContent='正在保存…'
  check(f.size<=(nativeApp?8:1)*1024*1024,'文件过大，当前上限 '+(nativeApp?8:1)+' MB')
  const e={v:1,id:uuid(),type:'file',name:f.name,target:key,category:$('ft').value,content:base64(new Uint8Array(await f.arrayBuffer()))}
  check(fileKinds(key).includes(e.category),'请在对应租赁合同内添加合同附件')
  check(safeFile(e),'文件内容或扩展名不符')
  replay([...events,e]);apply(await commitRecord(e));$('modal').close();render();if(record(key).type==='lease')detailTab(2);toast('已保存附件 · '+f.name)
 }catch(e){$('err').textContent=e.name==='QuotaExceededError'?'浏览器存储已满，附件未保存。请导出备份后使用 Mac 版。':String(e)}finally{busy=false}
}
function settings(){
 popup('设置与数据','<p>内部评审版 · '+esc(device())+'　'+events.length+' 条记录 / '+db.files.length+' 个附件</p>'+'<p id="backupNote">'+esc(recoveryNote)+'</p>'+button('核对账本','healthReport()')+button('出租默认值与提醒',"edit('prefs')")+button('导出完整备份 · .unit','exportPack()','primary')+'<label>恢复 .unit 文件<input id=importFile type=file accept=".unit"></label><p>请只导入自己信任的备份。恢复会替换当前账本，不会合并。</p>'+(nativeApp?button('打开自动备份目录','call({folder:true})')+button('启用或关闭本机提醒','notifications()'):button('查看本地恢复点','recoveryList()'))+'<hr>'+button('设置或移除启动密码','changePass()')+button('立即锁定','lockNow()')+'<p>密码只限制本机界面访问。数据库、附件和备份未加密。</p>')
 $('importFile').onchange=async e=>{try{const f=e.target.files[0];if(f)await reviewRestore(await f.text())}catch(error){$('err').textContent=String(error)}}
}
async function previous(k){
 const s=localStorage.getItem('unit.browser.review1.'+k)
 if(!s){$('err').textContent='还没有此备份';return}
 await download('UNIT-'+k+'.unit',utf(s))
}
async function exportPack(){
 try{await download('UNIT-'+today()+'.unit',utf(await pack()))}catch(e){$('err').textContent=String(e)}
}
async function reviewRestore(s){
 const data=await unpack(s)
 const preview=inspectBooks(replay(data.records))
 const branch=events.some((e,i)=>JSON.stringify(data.records[i])!==JSON.stringify(e))
 popup('核对恢复内容',line('当前记录 → 恢复后',events.length+' → '+data.count)+line('来源',data.device)+line('时间',new Date(data.time).toLocaleString('zh-CN'))+line('记录 / 附件',data.count+' / '+data.files)+'<p class=warn>'+(branch?'当前库有备份中不存在的记录，可能来自旧版或不同分支。':'')+(preview.length?'有 '+preview.length+' 项待核对，恢复后请检查账本。':'')+'恢复前会保留当前副本。确认后将替换本机数据。</p><label>输入「恢复」确认<input id=confirmRestore></label><button class=primary id=restore>确认替换</button>')
 $('restore').onclick=async()=>{
   if($('confirmRestore').value!=='恢复'||busy)return
   busy=true
   try{
     const snapshot=await pack()
     await unpack(snapshot)
     await writeLocked(async ()=>{
       const replace=data.records.map(x=>JSON.stringify(x))
       if(!nativeApp){
         await call({expected:storedRows})
         await webRecovery('before-'+uuid(),snapshot)
       }
       const rows=await call({snapshot,replace,revision:events.length,expected:storedRows})
       apply(rows)
       await saveRecovery(rows)
       return rows
     })
     
     $('modal').close();states.forEach(s=>Object.assign(s,{q:'',city:'',period:'',owner:'',ledgerCategory:'',tab:0,selected:'',trail:[],receipt:'',sort:null}));go(0);toast('已恢复')
   }catch(e){$('err').textContent=String(e)}finally{busy=false}
 }
}
const passKey='unit.review.pass'
async function keyHash(input,salt){
 const k=await crypto.subtle.importKey('raw',utf(input),'PBKDF2',false,['deriveBits'])
 return base64(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:utf(salt),iterations:200000},k,256)))
}
async function validPass(text){
 const saved=localStorage.getItem(passKey)
 if(!saved)return true
 const [salt,hash]=saved.split(':')
 return hash===await keyHash(text,salt)
}
function changePass(){
 popup('本机启动密码','<label>原密码（首次留空）<input type=password id=old></label><label>新密码（至少 6 位，留空移除）<input type=password id=newPass></label><label>重复新密码<input type=password id=twice></label><button class=primary id=change>保存</button>')
 $('change').onclick=async()=>{
  try{
   const value=$('newPass').value,salt=uuid()
   check(await validPass($('old').value),'原密码错误')
   check(value===$('twice').value&&(!value||value.length>=6),'请核对新密码和长度')
   if(value)localStorage.setItem(passKey,salt+':'+await keyHash(value,salt))
   else localStorage.removeItem(passKey)
   settings()
  }catch(e){$('err').textContent=String(e)}
 }
}
function lockNow(){
 if(!localStorage.getItem(passKey)){changePass();return}
 document.body.classList.add('locked')
 popup('UNIT · 已锁定','')
 $('modal').innerHTML='<h2>UNIT · 已锁定</h2><form id=unlock><label>启动密码<input id=pass type=password required></label><button class=primary>解锁</button><p id=err></p></form>'
 $('modal').oncancel=e=>e.preventDefault()
 $('unlock').onsubmit=async e=>{
   e.preventDefault()
   if(!await validPass($('pass').value)){$('err').textContent='密码错误';return}
   $('modal').oncancel=null;$('modal').close();document.body.classList.remove('locked')
   if(!db)await start()
 }
}
async function notifications(){
 try{
  const enabled=localStorage.getItem('unit.alert')==='yes'
  if(!enabled)check(await call({notify:'今日租务待办 '+tasks().length+' 项'}),'未获得权限，总览提醒仍可用')
  localStorage.setItem('unit.alert',enabled?'no':'yes')
  $('err').textContent=enabled?'已关闭':'已开启，每日打开时汇总'
 }catch(e){$('err').textContent=String(e)}
}
async function onReady(){
 if(typeof window==='undefined')return
 try{
   if(events.length)await writeLocked(()=>saveRecovery(storedRows))
   if(nativeApp&&localStorage.getItem('unit.alert')==='yes'&&tasks().length&&localStorage.getItem('lastReminder')!==today()){
    if(await call({notify:'今日租务待办 '+tasks().length+' 项'}))localStorage.setItem('lastReminder',today())
   }
 }catch(e){$('status').textContent='请检查备份及提醒设置'}
}
let recoveryNote='暂无自动备份。请定期导出到另一台设备。'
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
   const req=indexedDB.open('UNIT.Backups.'+location.pathname,1)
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
async function commitRecord(e){
 e.recordedAt=new Date().toISOString();const original=storedRows.slice()
 return writeLocked(async ()=>{
   const result=await call({save:JSON.stringify(e),revision:original.length,expected:original})
   await saveRecovery(result)
   return result
 })
}
async function recoveryList(){
 try{
   const copies=await webRecovery()
   for(const k of ['before','daily']){
     const v=localStorage.getItem('unit.browser.review1.'+k)
     if(v)copies.push([k,v])
   }
   const items=copies.map(([key,text])=>{
     let d;try{d=JSON.parse(text).data}catch{}
     return {key,text,time:d?.time||'',n:d?.count||0}
   }).sort((a,b)=>b.time.localeCompare(a.time))
   popup('本地恢复点','<p>仅限此文件和浏览器。清理浏览器数据会删除恢复点，请另存一份到其他设备。</p>'+ (items.map(({key,time,n},i)=>'<div class="line"><span>'+ (key.startsWith('before')?'替换前':key.startsWith('week')?'每周':'每日')+' · '+esc(new Date(time).toLocaleString('zh-CN'))+' · '+esc(n)+' 条</span><button class="box" id="rec'+i+'">导出</button></div>').join('')||'<p>尚无恢复点</p>')+button('返回设置','settings()'))
   items.forEach(({text},i)=>$('rec'+i).onclick=async()=>{
     try{const d=await unpack(text);await download('UNIT-'+d.time.slice(0,10)+'-'+i+'.unit',utf(text))}
     catch{$('err').textContent='备份校验或导出失败，原账本未变更'}
   })
 }catch(e){$('err').textContent=String(e)}
}
function healthReport(){
 const issues=inspectBooks(db)
 popup('核对账本',line('有效流水（按交易）',db.cash.length)+line('已撤销',db.voids.length)+line('关联附件',db.files.length)+'<p>'+esc(recoveryNote)+'</p><hr>'+(issues.length?issues.map(x=>'<p class=warn>'+esc(x)+'</p>').join(''):'<p>未发现日期缺失、重复收付或分项不平。请另行核对实际到账。</p>')+button('返回设置','settings()'))
}
function confirmSimilar(e,next,f){
 const row=next.cash.find(r=>r.id===e.id)
 const twin=row&&db.cash.find(r=>similarKey(r)&&similarKey(r)===similarKey(row))
 if(!twin)return true
 const sig=JSON.stringify({...e,id:'',recordedAt:''})
 if(f.duplicate===sig){f.duplicate=null;return true}
 f.duplicate=sig
 $('err').textContent='可能重复 · '+twin.home.name+' 在 '+twin.day+' 已登记'+twin.category+' '+money(twin.amount)+'。若确为另一笔，请再点一次确认。'
 f.addEventListener('input',()=>{f.duplicate=null},{once:true})
 return false
}

if(localStorage.getItem(passKey))lockNow();else start()

