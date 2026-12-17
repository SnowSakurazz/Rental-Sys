const utf=s=>new TextEncoder().encode(s)
function base64(bytes){
 const parts=[]
 for(let i=0;i<bytes.length;i+=12288)parts.push(btoa(String.fromCharCode(...bytes.subarray(i,i+12288))))
 return parts.join('')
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
function excel(){
 if(page===5)return cashDesk.action('export')
 download('UNIT-'+(outbox()?'待付款':names[page])+'-'+today()+'.xlsx',workbook(exportCells(currentCols,rows,page===5))).catch(e=>toast(String(e)))}
async function digest(s){
 if(nativeApp)return call({hash:s})
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',utf(s))),b=>b.toString(16).padStart(2,'0')).join('')
}
async function unpack(text){
 const {data,checksum}=JSON.parse(text)
 check(data?.format==='UNIT-1'&&data.count===data.records?.length&&Array.isArray(data.records)&&await digest(JSON.stringify(data))===checksum,'文件校验失败，未更改数据')
 for(const e of data.records){
   check(/^[0-9a-f-]{36}$/i.test(e.id)&&typeof e.id==='string','记录编号不正确')
   for(const [k,v] of Object.entries(e)){
     if(['unit','who','target','lease','book','utilityLease','fileId'].includes(k)&&v)check(/^[0-9a-f-]{36}$/i.test(v),'引用编号不正确')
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
 if(!f||typeof f.content!=='string')return false
 return (/\.pdf$/i.test(f.name)&&f.content.startsWith('JVBER'))||(/\.jpe?g$/i.test(f.name)&&f.content.startsWith('/9j/'))||(/\.png$/i.test(f.name)&&f.content.startsWith('iVBOR'))
}
async function saveAttachment(i){
 const f=db.files[i].blob?await attachmentData(db.files[i]):db.files[i]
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
 if(db.cash.some(x=>x.id===key))return ['收付凭证']
 return {person:['证件','其他资料'],home:['房产证','房屋照片','户型图','其他资料'],lease:['合同','入住照片','退租照片','其他资料']}[record(key).type]
}
function attach(key){
 popup('添加资料','<label>类别<select id=ft>'+fileKinds(key).map(c=>option(c,c)).join('')+'</select></label><label class="docPicker"><span>附件</span><span class="docField"><span class="pickAction">选择文件</span><span id="pickedName" aria-live="polite">未选择文件</span><input id="pick" type="file" aria-label="选择附件" accept=".pdf,.jpg,.jpeg,.png"></span></label><p>仅 PDF、JPG、PNG。单个文件上限 '+(nativeApp?'8 MB':'1 MB，浏览器存储空间有限')+'。请勿使用真实敏感资料。</p>'+button('保存附件',"upload('"+key+"')",'primary'))
 $('pick').onchange=()=>{
   const name=$('pick').files[0]?.name||''
   const label=$('pickedName')
   label.textContent=name||'未选择文件'
   label.title=name
   label.classList.toggle('chosen',!!name)
   $('err').textContent=''
 }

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
function settings(){if($('modal').open)$('modal').close();go(9)}
let recoveryNote='请设置加密备份目录或导出备份'
async function commitRecord(e){
 e.recordedAt=new Date().toISOString()
 return vaultSave([e])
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




// Report worksheets are real Excel tables. Keep monetary values in fen until serialization.
function reportWorkbook(r){
 const dates=[r.filters.from,r.filters.until]
 const sums=x=>[x.incoming,x.outgoing,x.net]
 const sheets=[
 ['月度收支',['月份','流入','流出','净现金流','租金净收','筛选开始','筛选结束'],'tmmmmdd',r.series.map(x=>[x.key,...sums(x),x.rent,...dates])],
 ['房源对比',['城市','房源','流入','流出','净现金流','租金净收','应收租金','租期覆盖率','当前押金','剩余定金','待付佣金','余额日期'],'ttmmmmmpmmmd',r.properties.map(x=>[x.h.city,x.h.name,...sums(x),x.rent,x.due,x.coverage,x.held,x.booked,x.commission,r.now])],
 ['收付分类',['分类','流入','流出','净现金流'],'tmmm',r.categories.map(x=>[x.key,...sums(x)])],
 ['流水明细',['收付日期','城市','房源','合同编号','交易对象','分类','流入','流出','净额','方式','来源','备注','交易编号'],'dtttttmmmtttt',r.flows.map(x=>[x.day,x.home.city,x.home.name,r.numbers.get(x.lease)||'',x.person?.name||x.vendor||'',x.category,Math.max(0,x.amount),Math.max(0,-x.amount),x.amount,x.method||'',x.origin,x.note||'',x.id])],
 ['未来待收',['应收日','城市','房源','合同编号','租客','待收租金','统计日'],'dttttmd',r.future.map(x=>[x.day,x.l.home.city,x.l.home.name,x.l.number,x.l.person.name,x.left,r.now])]
 ]
 if(r.forecast){
   sheets.splice(0,4)
   sheets.push(['截至今日未收',sheets[0][1],'dttttmd',r.late.map(x=>[x.day,x.l.home.city,x.l.home.name,x.l.number,x.l.person.name,x.left,r.now])])
 }else if(r.previous){
   const prev=r.previous
   sheets.push(['期间对比',['期间','开始日期','结束日期','流入','流出','净现金流','租金净收'],'tddmmmm',[['本期',r],['对比期',prev]].map(([name,x])=>[name,x.filters.from,x.filters.until,...sums(x.t),x.t.rent])])
 }
 return tableWorkbook(sheets)
}
// Quote all CSV fields. Neutralize formulas only for text, keeping signed amounts numeric.
function cashCSV([,headers,types,rows]){
 const quote=v=>'"'+String(v).replaceAll('"','""')+'"'
 const cell=(v,k)=>types[k]==='m'?(v/100).toFixed(2):types[k]==='t'&&/^[\s\u0000-\u001f]*[=+@-]/.test(String(v))?"'"+v:v
 return utf('\uFEFF'+[headers,...rows.map(row=>row.map(cell))].map(row=>row.map(quote).join(',')).join('\r\n'))
}
function tableWorkbook(sheets){
 const base='http://schemas.openxmlformats.org/',ns=base+'spreadsheetml/2006/main',rel=base+'officeDocument/2006/relationships'
 const links=items=>'<Relationships xmlns="'+base+'package/2006/relationships">'+items.map(([type,path],i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/'+type+'" Target="'+path+'"/>').join('')+'</Relationships>'
 const files={'_rels/.rels':links([['officeDocument','xl/workbook.xml']])}
 const parts=[['workbook.xml','sheet.main'],['styles.xml','styles']]
 const xml=v=>esc(String(v)).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'')
 files['xl/workbook.xml']='<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets>'+sheets.map(([name],i)=>'<sheet name="'+name+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>'
 files['xl/_rels/workbook.xml.rels']=links([...sheets.map((_,i)=>['worksheet','worksheets/sheet'+(i+1)+'.xml']),['styles','styles.xml']])
 files['xl/styles.xml']='<styleSheet xmlns="'+ns+'"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/></numFmts><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4">'+[0,4,164,10].map(n=>'<xf numFmtId="'+n+'" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>').join('')+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'
 sheets.forEach(([name,cols,types,rows],i)=>{
   const n=i+1,table='tables/table'+n+'.xml',sheet='worksheets/sheet'+n+'.xml'
   const ref='A1:'+String.fromCharCode(64+cols.length)+Math.max(2,rows.length+1)
   const body=[cols,...rows].map((row,j)=>'<row r="'+(j+1)+'">'+row.map((v,k)=>{
     const cell='<c r="'+String.fromCharCode(65+k)+(j+1)+'"',type=j?types[k]:'t'
     if(type==='t'||type==='d'&&!v)return cell+' t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>'
     const num=type==='d'?Date.parse(v)/86400000+25569:type==='m'?v/100:v
     check(Number.isFinite(num),'请核对报表日期和金额')
     return cell+' s="'+({m:1,d:2,p:3,n:0})[type]+'"><v>'+num+'</v></c>'
   }).join('')+'</row>').join('')
   parts.push([sheet,'worksheet'],[table,'table'])
   files['xl/'+sheet]='<worksheet xmlns="'+ns+'" xmlns:r="'+rel+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+cols.map((label,k)=>'<col min="'+(k+1)+'" max="'+(k+1)+'" width="'+(label==='交易编号'?40:label==='备注'?32:types[k]==='t'?22:17)+'" customWidth="1"/>').join('')+'</cols><sheetData>'+body+'</sheetData><tableParts count="1"><tablePart r:id="rId1"/></tableParts></worksheet>'
   files['xl/worksheets/_rels/sheet'+n+'.xml.rels']=links([['table','../'+table]])
   files['xl/'+table]='<table xmlns="'+ns+'" id="'+n+'" name="UnitData'+n+'" displayName="UnitData'+n+'" ref="'+ref+'" totalsRowShown="0"><autoFilter ref="'+ref+'"/><tableColumns count="'+cols.length+'">'+cols.map((c,k)=>'<tableColumn id="'+(k+1)+'" name="'+xml(c)+'"/>').join('')+'</tableColumns><tableStyleInfo name="TableStyleMedium2" showRowStripes="1"/></table>'
 })
 files['[Content_Types].xml']='<Types xmlns="'+base+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+parts.map(([path,type])=>'<Override PartName="/xl/'+path+'" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.'+type+'+xml"/>').join('')+'</Types>'
 return zip(files)
}

// UNIT boot
vaultGate()
