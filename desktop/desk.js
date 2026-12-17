function showAgent(id){
 go(8)
 const i=db.leases.filter(l=>l.agent&&!l.cancelled).findIndex(l=>l.id===id)
 const row=$('list').querySelectorAll('tbody tr')[i]
 if(row){row.tabIndex=-1;row.focus();row.scrollIntoView({block:'center'})}
}
function jumpTo(id){
 const x=record(id)
 if(!x)return toast('记录已变更')
 const n=({home:1,person:2,lease:3,book:6})[x.type]||5
 const tab=x.archived?(n===1?3:1):x.cancelled&&n===3?5:x.voidDay?5:0
 Object.assign(states[n],{q:'',owner:'',city:'',period:'',ledgerCategory:'',tab,scroll:0,selected:'',receipt:'',trail:[]})
 if(n===5){cashDesk.reset('');states[5].tab=tab}
 go(n)
 const i=rows.findIndex(y=>y.r.id===id)
 if(i>=0)selectRow(i);else follow(id)
}
async function copyUnit(s){
 try{await navigator.clipboard.writeText(s);toast('已复制')}catch{popup('复制内容','<textarea readonly>'+esc(s)+'</textarea>');$('body').querySelector('textarea').select()}
}
function copyField(id,key){
 return button('复制',"copyValue('"+id+"','"+key+"')",'tinyCopy')
}
function renderDesk(){
 const safe=typeof vaultGate==='function'
 const action=(label,fn)=>button(label,fn,'box')
 const section=(title,text,controls)=>'<section><h2>'+title+'</h2><div><p>'+esc(text)+'</p><div class="flex">'+controls+'</div></div></section>'
 $('list').innerHTML='<div class="deskPrefs">'+
 section('账本与安全',safe?(nativeApp?'默认在这台 Mac 保持登录。共用电脑时请退出登录。':'重新打开浏览器需输入口令。')+'换机前请等待同步完成。':'虚构演示 · 请勿输入真实身份信息。',safe?action('检查账本与附件','vaultCheck()')+action('退出登录','vaultLock()'):'')+
 (safe?section('密钥与维护',vault.keys?'已启用恢复码，仅生成时显示。请单独保管。':'此账本仍用旧口令格式。升级后可启用恢复码。',securityButtons()):'')+
 section('备份与恢复',safe?recoveryNote+'。自动备份目录按账本记忆，保留最近 7 个备份日及近 5 周代表副本。请整目录保留，含 .u4a 附件。':'加密版支持账本备份。',safe?action('导出加密备份','exportBackup()')+action('选择备份目录','vaultAuto()'):'')+
 section('资料与历史',events.length+' 条操作 · '+db.files.length+' 个附件。导出 Excel、图片和下载附件是明文，请妥善保存。',action('核对账本','healthReport()')+action('操作历史','historyDesk()')+action('从 Excel 粘贴','importDesk()'))+
 section('录入偏好','继承上次收付方式，可在表单中修改。',action('出租与租期设置',"edit('prefs')")+action('还原列表布局','resetLayout()'))+
 section('快捷键','⌘ N 记账 · ⌘ / Ctrl K 查找 · ⌘ / Ctrl S 保存表单 · Esc 返回上一层','')+'</div>'
}
function historyTime(value){return Ledger.numberTime(value)}
function historyDesk(){
 popup('操作历史',grid(['日期','操作','对象'],events.slice().reverse().map(e=>{
   const x=record(e.id)||record(e.target)||record(e.lease)||record(e.unit)
   return [e.recordedAt?historyTime(e.recordedAt):e.day||'—',labels[e.type]||({file:'附件',fileLease:'附件关联'})[e.type]||e.type,x?()=>button(esc(x.name||x.home?.name||x.number||'查看'),"closeModal();jumpTo('"+x.id+"')",'act'):'—']
 })),true)
}
function importDesk(){
 popup('从 Excel 粘贴','<label>导入内容<select id=importKind>'+option('home','房源')+option('person','租客')+'</select></label><p id=importFormat></p><textarea id=pasted rows=7 placeholder="复制表格数据行，不含表头"></textarea>'+button('预览','previewImport()','primary')+'<div id=importPreview></div>',true)
 $('importKind').onchange=()=>{
   $('importFormat').textContent=$('importKind').value==='home'?'房源名称　城市　类型（住宅 / 商铺 / 车库）　产权人　地址':'姓名　手机号码'
   $('importPreview').innerHTML='';$('pasted').value=''
 }
 $('pasted').oninput=()=>{$('importPreview').innerHTML=''}
 $('importKind').onchange()
}
function parseImport(type,text){
 const lines=text.replace(/\r/g,'').split('\n').filter(l=>l.trim())
 check(lines.length&&lines.length<=100,'请一次粘贴 1 至 100 行')
 const names=new Set(db.people.map(p=>p.name))
 const batch=lines.map((s,i)=>{
   const cols=s.split('\t').map(v=>v.trim()),[name,b,kind,owner,address]=cols
   check(name&&cols.every(x=>x.length<=100)&&!['姓名','房源名称'].includes(name),'第 '+(i+1)+' 行名称无效或包含表头')
   const common={type,name,id:uuid(),v:1,day:today(),recordedAt:new Date().toISOString()}
   if(type==='home'){
     check(cols.length<=5&&b&&['住宅','商铺','车库'].includes(kind||'住宅'),'第 '+(i+1)+' 行城市或房源类型无效')
     return {...common,city:b,kind:kind||'住宅',owner:owner||'',address:address||'',paused:'no'}
   }
   check(cols.length<=2&&!names.has(name),'第 '+(i+1)+' 行有重名租客或多余列')
   names.add(name)
   return {...common,identity:'个人',contact:b||'',country:'中国',documentType:'身份证'}
 })
 replay(events.concat(batch))
 return batch
}
function previewImport(){
 const target=$('importPreview');target.innerHTML=''
 try{
   const batch=parseImport($('importKind').value,$('pasted').value)
   target.innerHTML=grid(['名称','城市 / 手机','类型','产权人','地址'],batch.map(x=>[x.name,x.city||x.contact,x.kind||x.identity,x.owner||'',x.address||'']))+
    '<button id=commitBatch class=primary>确认新增 '+batch.length+' 条</button>'
   $('commitBatch').onclick=async()=>{
     if(busy)return
     busy=true
     try{
       if(typeof vaultGate==='function')apply(await vaultSave(batch))
       else if(typeof sampleStore!=='undefined')apply(await call({replace:storedRows.concat(batch.map(x=>JSON.stringify(x))),revision:storedRows.length,expected:storedRows}))
       else throw Error('请在加密版中导入')
       $('modal').close();go(batch[0].type==='home'?1:2);clearAll()
     }catch(e){$('err').textContent=String(e)}finally{busy=false}
   }
 }catch(e){$('err').textContent=String(e)}
}
async function filePreview(i){
 const original=db.files[i],f=original.blob?await attachmentData(original):original
 if(!f||db.files[i]!==original)return
 if(!safeFile(f))return toast('无法识别附件')
 const pdf=/\.pdf$/i.test(f.name)
 const mime=pdf?'application/pdf':/\.png$/i.test(f.name)?'image/png':'image/jpeg'
 const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(f.content),c=>c.charCodeAt(0))],{type:mime}))
 popup(esc(f.name),(pdf?'<iframe title="PDF 预览" src="'+url+'"></iframe>':'<img alt="附件预览" src="'+url+'">')+button('下载明文副本','saveAttachment('+i+')','box'),true)
 $('modal').addEventListener('close',()=>URL.revokeObjectURL(url),{once:true})
}
function proofFiles(id){
 const files=db.files.map((f,i)=>f.target===id?button(esc(f.name)+' ↗','filePreview('+i+')','relation'):'').join('')
 return files
}
function proofPicker(id){
 popup('交易凭证','<p>粘贴截图或选择 JPG、PNG、PDF 文件。</p><input type=file id=pick accept=".jpg,.jpeg,.png,.pdf"><input type=hidden id=ft value="收付凭证">'+button('保存凭证',"upload('"+id+"')",'primary'))
 $('modal').onpaste=e=>{
   const file=e.clipboardData.files[0]
   if(!file||!$('pick'))return
   const transfer=new DataTransfer();transfer.items.add(file);$('pick').files=transfer.files;e.preventDefault()
 }
 $('modal').addEventListener('close',()=>{$('modal').onpaste=null},{once:true})
}
function serviceList(h){
 const list=db.cash.filter(x=>x.unit===h.id&&x.type==='expense'&&x.category==='维修维护')
 return '<h2>维修记录</h2>'+(list.length?list.map(x=>button('<span>'+x.day+' · '+esc(x.repair||x.note||x.vendor||'维修维护')+'</span><b>'+money(-x.amount)+' ›</b>',"follow('"+x.id+"')",'serviceRow')).join(''):'<p>暂无维修记录</p>')+button('＋ 记维修支出',"edit('expense','"+h.id+"');repairDefaults()",'box')
}
function repairDefaults(){
 const el=$('form').elements.namedItem('category')
 el.value='维修维护';el.dispatchEvent(new Event('input',{bubbles:true}))
}
function smartFields(f,type){
 if(!f.querySelector)return
 const field=k=>f.elements.namedItem(k)
 const prev=db.cash.find(x=>x.type===type&&x.method)
 if(prev&&field('method')?.options&&[...field('method').options].some(o=>o.value===prev.method))field('method').value=prev.method
 for(const [key,items] of Object.entries({city:db.homes,owner:db.homes,vendor:db.cash,agent:db.leases})){
   const input=field(key)
   if(!input||input.tagName!=='INPUT')continue
   const list=document.createElement('datalist')
   list.id='known-'+key
   list.innerHTML=[...new Set(items.map(x=>x[key]).filter(Boolean))].map(s=>option(s,s)).join('')
   input.setAttribute('list',list.id);f.append(list)
   if(key==='agent')input.addEventListener('change',()=>{
     const prior=items.find(x=>x.agent===input.value)
     if(prior&&field('agentContact')&&!field('agentContact').value)field('agentContact').value=prior.agentContact||''
   })
 }
 if(type==='expense'&&field('category')&&field('vendor')){
   const group=document.createElement('fieldset')
   group.innerHTML='<label>维修项目<input name="repair" maxlength="80"></label><label>维修联系电话<input name="repairPhone" maxlength="40"></label>'
   $('urExtra').after(group)
   const refresh=()=>group.hidden=group.disabled=field('category').value!=='维修维护'
   field('category').addEventListener('input',refresh);refresh()
 }
}
function documentData(r){
 if(r.type==='lease'&&r.closed&&!r.cancelled&&!r.pendingClose){
   const l=replay(events.slice(0,events.findIndex(e=>e.id===r.close.id))).leases.find(x=>x.id===r.id)
   const c=r.close
   return {title:'退租结算单',amount:Math.abs(r.balance),caption:r.balance>0?(r.settled?'已退租客':'应退租客'):r.balance<0?(r.settled?'租客已补':'租客应补'):'已结清',
     fields:[['房源',r.home.name],['租客',r.person.name],['合同编号',r.number],['退租日',r.end],['实收租金',money(l.rent)],['最终应计租金',money(r.finalDue)],...(c.extension?[['延期租金',money(c.extension)]]:[]),['押金及留抵',money(l.held+l.credit)],...(l.sentDeposit?[['已结转押金',money(l.sentDeposit)]]:[]),['表内预付退还',money(c.returnMeter||0)],['杂费及损坏',money(l.utilities+(c.utility||0)+(c.damage||0))],...utilityLines(c),['结算状态',r.settled?'已结清':'待收付']]}
 }
 const title=r.amount>0?'收款收据':r.type==='refund'&&r.source==='held'?'押金退还确认单':'退款确认单'
 return {title,caption:r.amount>0?'本次实收':'本次实退',amount:Math.abs(r.amount),fields:[['房源',r.home.name],['交易对象',r.person?.name||r.vendor||'—'],['收付日期',r.day],['方式',r.method||'—'],...cashRows([r]).map(x=>[x.category,money(Math.abs(x.amount))]),['流水参考',r.id.slice(0,12)]]}
}
function issueDoc(id){
 const d=documentData(record(id))
 popup(d.title,'<canvas id=rentCard></canvas><div class="flex">'+button('复制文字','copyDoc()','box')+button('保存 PNG','saveNotice()','primary')+'</div>')
 documentText=[d.title,...d.fields.map(x=>x.join('　')),d.caption+' '+money(d.amount)].join('\n')
 const c=$('rentCard');c.width=980;c.height=470+d.fields.length*90
 const ctx=c.getContext('2d')
 ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height)
 ctx.fillStyle='#ffda16';ctx.fillRect(0,0,240,100)
 function label(s,x,y,size,bold=true){
   ctx.fillStyle='#101113';ctx.textAlign=x>500?'right':'left'
   ctx.font=(bold?'bold ':'')+size+'px "MiSans","PingFang SC","Microsoft YaHei",sans-serif'
   ctx.fillText(s,x,y,x>500?570:880)
 }
 label('UNIT',46,70,55);label(d.title,920,74,44)
 ctx.fillRect(0,100,980,4);label(d.caption,52,186,36);label(money(d.amount),48,300,98)
 d.fields.forEach(([key,v],i)=>{let y=355+i*90;ctx.fillStyle='#10bde1';ctx.fillRect(52,y,870,2);label(key,52,y+60,31,false);label(v,920,y+60,34)})
 label('UNIT   /   '+today(),52,c.height-40,24)
}
let documentText=''
const viewPrefs={}
try{Object.assign(viewPrefs,JSON.parse(localStorage.getItem('unit.columns.v4')||'{}'))}catch{}
function layoutKey(){return outbox()?'out':String(page)}
function resetLayout(){for(const k of Object.keys(viewPrefs))delete viewPrefs[k];saveColumns();toast('已还原列表布局')}
function layoutMenu(){
 const p=viewPrefs[layoutKey()]||={}
 popup('显示列',currentCols.map((x,i)=>i?'<label class="checkLine"><input type=checkbox '+(p[i]?.hide?'':'checked')+' data-change="changeCol('+i+',this.checked)">'+esc(x)+'</label>':'').join('')+button('还原本页',"resetPageCols()"))
}
function changeCol(i,visible){
 const p=viewPrefs[layoutKey()];p[i]={...p[i],hide:!visible};saveColumns();render()
}
function layoutList(){
 const table=$('list').querySelector?.('table')
 if(!table?.tHead)return
 const prefs=viewPrefs[layoutKey()]||={}
 for(const [i,th] of [...table.tHead.rows[0].cells].entries()){
   if(i>=currentCols.length)break
   const p=prefs[i]||={}
   if(p.hide){th.hidden=true;table.querySelectorAll('tr.dataRow').forEach(tr=>tr.cells[i].hidden=true);continue}
   const size=n=>{th.style.width=th.style.minWidth=n+'px';p.width=n}
   if(p.width)size(p.width)
   const grip=document.createElement('span');grip.className='colGrip'
   grip.onpointerdown=e=>{
     e.preventDefault();e.stopPropagation()
     const start=e.clientX,w=th.offsetWidth;grip.setPointerCapture(e.pointerId)
     grip.onpointermove=x=>size(Math.max(85,Math.min(640,w+x.clientX-start)))
     grip.onlostpointercapture=()=>{grip.onpointermove=null;saveColumns()}
   }
   th.append(grip)
 }
}

// Keep the live form (including validation and conditional fields) only until lock or reload.
let pausedForm=null
function pauseEditor(exit){
 if(!editingPage||busy||pausedForm)return
 pausedForm={el:$('form'),state:editingPage,revision:events.length,bills:draftBills}
 pausedForm.el.remove()
 $('resumeForm').hidden=false
 $('discard').close()
 exit()
}
function resumeEditor(){
 if(!pausedForm||editingPage||busy)return
 const d=pausedForm
 if(d.revision!==events.length){
   popup('账本已变更','<p>为避免覆盖新记录，草稿已暂停。可以复制填写内容后重新录入。</p><textarea readonly></textarea>'+button('清除草稿',"clearPaused()",'box warn'))
   $('body').querySelector('textarea').value=[...new FormData(d.el)].map(([k,v])=>k+'　'+(typeof v==='string'?v:v.name)).join('\n')
   return
 }
 go(d.state.page)
 editingPage=d.state;draftBills=d.bills
 $('editor').append(d.el)
 pausedForm=null;$('resumeForm').hidden=true
}
function saveColumns(){
 try{localStorage.setItem('unit.columns.v4',JSON.stringify(viewPrefs))}catch{}
}
