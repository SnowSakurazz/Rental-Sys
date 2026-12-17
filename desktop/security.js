function canonicalRecords(records){
 return JSON.stringify(records,(_,value)=>value && typeof value==='object' && !Array.isArray(value)
   ? Object.fromEntries(Object.keys(value).sort().map(k=>[k,value[k]])) : value)
}
// Explicit recovery, maintenance and one-way migration of encrypted workspaces.
function chooseNewSecret(){
 return new Promise((resolve,reject)=>{
  const d=document.createElement('dialog')
  d.innerHTML='<form><h2>恢复至新账本</h2><label>新口令<input type=password minlength=12 required></label><label>确认口令<input type=password required></label><p role=alert></p><button class=primary>继续</button></form>'
  document.body.append(d)
  d.oncancel=()=>{d.remove();reject(Error('已取消恢复'))}
  d.querySelector('form').onsubmit=e=>{
    e.preventDefault()
    const [a,b]=d.querySelectorAll('input')
    if(a.value!==b.value){d.querySelector('p').textContent='口令不一致';return}
    d.remove();resolve(a.value)
  }
  d.showModal()
 })
}
function showRecovery(code,after){
 if(typeof document.createElement!=='function')return
 const d=document.createElement('dialog')
 d.className='rescueSheet'
 d.innerHTML='<h2>保存恢复码</h2><p>仅显示一次。请存到独立的密码管理器，勿与账本放在一起。</p><textarea readonly rows=3></textarea><label class=checkLine><input type=checkbox>我已单独保存恢复码</label><button disabled class=primary>继续</button>'
 d.querySelector('textarea').value=code
 const b=d.querySelector('button')
 d.querySelector('input').onchange=e=>b.disabled=!e.target.checked
 d.oncancel=e=>e.preventDefault()
 b.onclick=()=>{d.close();d.remove();after?.()}
 document.body.append(d);d.showModal()
}
function exportBackup(){vaultSnapshot(true).catch(e=>toast(String(e)))}
function verifyRecovery(){
 popup('验证恢复码','<form id=verifyCode><label>当前账本恢复码<input type=password required autocomplete=off id=testCode></label><button class=primary>验证</button><p role=status id=codeResult></p></form>')
 $('verifyCode').onsubmit=async e=>{
   e.preventDefault()
   const field=$('testCode'),message=$('codeResult'),code=field.value.trim()
   field.value=''
   try{
     const key=await vUnlock(vault,code,'recovery')
     const proof=await vSeal(vault.key,'verify',true)
     await vRead(key,'verify',proof)
     message.textContent='恢复码与当前账本匹配'
   }catch{message.textContent='恢复码不匹配，请检查是否对应当前账本'}
 }
}
function securityButtons(){
 return (vault.keys?button('验证恢复码','verifyRecovery()'):'')+button(vault.keys?'修改口令 / 重新生成恢复码':'升级旧账本',"rewriteDesk('rotate')")+
 button('压缩快照',"rewriteDesk('compact')")+button('匿名化租客',"rewriteDesk('erase')",'box warn')
}
function rewriteDesk(kind){
 const erase=kind==='erase',compact=kind==='compact'
 const eligible=events.filter(e=>e.type==='person'&&!e.redacted&&(!record(e.id)||record(e.id).archived)&&
   !db.leases.some(x=>x.who===e.id&&!x.settled&&!x.cancelled)&&!db.bookings.some(b=>b.who===e.id&&!b.used))
 if(erase&&!eligible.length)return toast('仅能处理无未结业务的已归档或已删除租客')
 const title=erase?'匿名化租客':compact?'压缩快照':vault.keys?'修改口令与恢复码':'升级账本'
 popup(title,'<p>'+(nativeApp?'将在原目录旁新建账本，若无法创建则选择空目录。':'请选择独立空目录。')+'校验后切换。新账本使用新的恢复码。旧备份仍需原凭据。</p>'+
 (erase?'<label>已结束业务的租客<select id=eraseTarget>'+eligible.map(e=>option(e.id,record(e.id)?.name||e.name)).join('')+'</select></label><p class=warn>将清除该租客档案、关联租约与收付附件及相关备注。金额、合同编号保留。其他自由文本及旧备份须另行检查。</p>':'')+
 '<form id=rebuild>'+
 '<label>新账本口令（至少 12 位）<input id=nextSecret type=password autocomplete=new-password minlength=12 required></label><label>确认口令<input id=againSecret type=password autocomplete=new-password required></label><button class=primary>生成并验证新账本</button></form>')
 $('rebuild').onsubmit=async e=>{
   e.preventDefault()
   if(vBusy||busy)return
   const p=$('nextSecret').value
   const previous=vault
   const id=erase?$('eraseTarget').value:null
   vBusy=true
   try{
     check(p.length>=12&&p===$('againSecret').value,'请核对新口令')
     if(backupTask)await backupTask
     if(id)check(eligible.some(x=>x.id===id),'请先结清业务')
     const io=await vFolder(false,null,true)
     check(!(await io.list()).some(n=>!n.startsWith('.')),'请选择独立空目录')
     const verified=await vLoad(previous.io,null,'password',{key:previous.key,full:true})
     check(verified.chain.join()===previous.chain.join(),'账本已变化，请重新打开')
     const records=id?Ledger.anonymize(verified.records,id):verified.records
     const next=vValidate(records)
     check(financialSignature(next)===financialSignature(db),'收付或合同核对失败，已停止')
     const {v:fresh,recovery}=await vVerifiedCopy(verified,records,io,p)
     check(vChain(await previous.io.list()).join()===previous.chain.join(),'原账本发生变化，请保留两份目录并核对')
     if(nativeApp)await call({vault:'logout'})
     await io.remember(fresh.chain[0])
     $('modal').close()
     showRecovery(recovery,()=>retireDesk(previous,fresh))
   }catch(err){if($('err'))$('err').textContent=String(err)}
   finally{vBusy=false}
 }
}
function financialSignature(d){
 return JSON.stringify([d.cash.map(r=>[r.id,r.day,r.amount,r.category]),d.leases.map(l=>[l.id,l.rent,l.held,l.balance,l.credit,l.utilities,l.agentPaid,l.rules,l.readings,l.dues,l.pendingClose,l.close?.utilityItems,l.transfer]),d.bookings.map(b=>[b.id,b.balance])])
}
function retireDesk(old,fresh){
 const d=document.createElement('dialog')
 d.innerHTML='<h2>已验证新账本</h2><p>'+(fresh.io.created?'新目录 '+esc(fresh.io.created)+'。':'')+'下次解锁将打开新目录。请重新设置自动备份。</p><p>保留旧账本会保留原口令和原资料。永久清除只处理原目录中的加密账本文件，不处理旧版明文、历史备份或同步盘历史。</p><button class=primary>保留旧账本并退出登录</button><details><summary>永久清除旧加密账本</summary><label>输入「清除旧账本」确认<input></label><button class="box warn">删除旧加密文件</button></details><p role=alert></p>'
 const [keep,remove]=d.querySelectorAll('button')
 keep.onclick=vaultLock;d.oncancel=e=>e.preventDefault()
 remove.onclick=async()=>{
   if(d.querySelector('input').value!=='清除旧账本'||vBusy)return
   vBusy=true
   try{
     const names=(await old.io.list()).filter(n=>/\.u4a?$/.test(n))
     check(vChain(names).join()===old.chain.join()&&vChain(await fresh.io.list()).join()===fresh.chain.join(),'目录已变化，保留旧文件')
     const managed=await vManagedFiles(old)
     check(names.length===managed.size&&names.every(n=>managed.has(n)),'存在无法识别的附件，已停止')
     if(nativeApp){
       if(!await call({vault:'retire',name:old.chain[0],data:names}))return

     }else for(const n of names.sort())await old.io.remove(n)
     d.remove();vaultLock()
   }catch(e){d.querySelector('[role=alert]').textContent='未能完成清理，请核对新旧目录。'+String(e)}
   finally{vBusy=false}
 }
 document.body.append(d);d.showModal()
}
async function vManagedFiles(v){
 const names=new Set(v.chain)
 let prior='root'
 for(const n of v.chain){
   const text=await v.io.read(n)
   check(await vHash(text)===n.slice(9,73),'原账本已变化')
   const batch=await vUnzip(await vRead(v.key,prior,JSON.parse(text).data))
   for(const e of batch){
     const file=(e.pdf12||e).blob
     if(file&&/^[a-f0-9]{64}\.u4a$/.test(file))names.add(file)
   }
   prior=n
 }
 return names
}
