// The display, selection and export share payment-part keys. Details still use transaction IDs.
const cashDesk=(()=>{
 const fields={date:'收付日期',home:'房源',party:'交易对象',category:'分类',origin:'来源',net:'金额',city:'城市',owner:'产权人',kind:'房源类型',method:'收付方式',month:'月份',quarter:'季度',contract:'合同编号',ref:'流水编号',status:'入账状态',direction:'方向',incoming:'流入',outgoing:'流出'}
 const optional=['home','party','category','origin','city','owner','method','contract','ref']
 const dimensions=['month','quarter','home','city','owner','party','category','method']
 const amounts=['incoming','outgoing','net']
 const filters=['city','owner','kind','method']
 const directions=['全部收支','流入','流出','期初','支出','已撤销','退款']
 let buckets=[],numbers,homes
 const state=()=>states[5].funds||={group:'',cols:['home','party','category'],extra:{},opened:new Set(),checked:new Set(),chart:false}
 const canCount=r=>!r.voidDay&&!!r.day
 const moneyCols=()=>state().group?amounts:['net']
 const textCols=()=>['date',...state().cols.filter(k=>k!==state().group)]
 const cmd=(name,i)=>"funds('"+name+"'"+(i==null?'':','+i)+")"
 const btn=(title,name,i,cls='box')=>button(title,cmd(name,i),cls)
 const pick=(key,label,items,value)=>'<select data-rf="cash" aria-label="'+label+'" data-change="'+cmd(key)+'">'+items.map(([id,title])=>'<option value="'+esc(id)+'"'+(String(id)===String(value)?' selected':'')+'>'+esc(title)+'</option>').join('')+'</select>'
 function ranges(){
  const d=today(),first=d.slice(0,7)+'-01'
  return {'本月':[first,plus(month(first,1),-1)],'上月':[month(first,-1),plus(first,-1)],'本季度':[month(first,-((+d.slice(5,7)-1)%3)),d],'近半年':[month(first,-5),d],'今年':[d.slice(0,4)+'-01-01',d],'':['','']}
 }
 function range(){
  const k=st().period
  return k==='自定义'?state().dates:ranges()[k]||[k+'-01',plus(month(k+'-01',1),-1)]
 }
 const sum=a=>totals(a.map(x=>x.r))
 function make(r){
  const h=r.home,date=r.day||'',party=r.person?.name||r.vendor||'—'
  return {r,key:r.partKey||r.id,cells:[date||'日期待补',h.name,party,r.category,r.origin,money(r.amount)],
   date,home:h.name,party,category:r.category,origin:r.origin,city:h.city,owner:h.owner||'未填写',kind:h.kind||'未填写',method:r.method||'未记录',
   month:date.slice(0,7)||'日期待补',quarter:date?date.slice(0,4)+' 年第 '+Math.ceil(+date.slice(5,7)/3)+' 季度':'日期待补',
   contract:numbers.get(r.lease||r.utilityLease)||'',ref:r.id,direction:r.direction,status:r.voidDay?'已撤销':r.day?'已入账':'日期待补',incoming:Math.max(0,r.amount),outgoing:Math.max(0,-r.amount),net:r.amount}
 }
 function build(){
  const s=st(),f=state(),[a,b]=range(),q=s.q.trim().toLowerCase()
  numbers=new Map(db.leases.map(l=>[l.id,l.number]))
  homes=new Map(db.homes.map(h=>[h.id,h.name]))
  const data=cashRows(s.tab===5?db.voids:db.cash)
  const cats=[...new Set([...ledgerGroups,...data.map(r=>r.category),s.ledgerCategory].filter(Boolean))]
  const periods=Object.keys(ranges()).map(k=>[k,k||'全部日期'])
  if(s.period==='自定义')periods.push(['自定义',a+' 至 '+b])
  periods.push(['edit',s.period==='自定义'?'修改起止日期':'自定义日期'])
  $('tabs').innerHTML=pick('period','日期范围',periods,s.period)+pick('home','房源',[['','全部房源'],...homes],f.home||'')+
   pick('category','流水分类',[['','全部分类'],...cats.map(x=>[x,x])],s.ledgerCategory||'')+pick('direction','收支方向',directions.map((x,i)=>[i,x]),s.tab)+btn('更多筛选 ＋','more')+
   Object.entries(f.extra).map(([k,v],i)=>btn(esc(Array.isArray(v)?v.join('、'):(k==='min'?'至少 ':'至多 ')+money(v))+' ×','remove',i,'cfChip')).join('')
  const cmp=(a,b)=>typeof a==='number'?a-b:String(a).localeCompare(String(b),'zh-CN')
  rows=data.filter(r=>(!a||r.day>=a&&r.day<=b)&&(!f.home||f.home===r.home.id)&&ledgerMatch(r,s.tab,s.ledgerCategory)).map(make).filter(x=>
   (!s.city||x.city===s.city)&&(!s.owner||x.owner===s.owner)&&filters.every(k=>!f.extra[k]||f.extra[k].includes(x[k]))&&
   Math.abs(x.net)>=(f.extra.min??0)&&Math.abs(x.net)<=(f.extra.max??Infinity)&&
   (!q||[...x.cells,x.city,x.owner,x.method,x.contract,x.ref,x.r.note].join(' ').toLowerCase().includes(q)))
  rows.sort((x,y)=>(f.sort?f.dir*cmp(x[f.sort],y[f.sort]):0)||y.date.localeCompare(x.date))
  const map=new Map(),valid=new Set()
  for(const x of rows){
   if(canCount(x.r))valid.add(x.key)
   const k=f.group==='home'?x.r.home.id:f.group==='party'&&x.r.person?'person:'+x.r.person.id:x[f.group]||''
   if(!map.has(k))map.set(k,{key:k,title:x[f.group]||'全部',items:[]})
   map.get(k).items.push(x)
  }
  for(const id of f.checked)if(!valid.has(id))f.checked.delete(id)
  buckets=[...map.values()].map(g=>({...g,...sum(g.items)}))
  if(f.group){
   buckets.sort((x,y)=>amounts.includes(f.sort)?f.dir*(x[f.sort]-y[f.sort]):['month','quarter'].includes(f.group)?cmp(y.title,x.title):y.net-x.net)
   rows=buckets.flatMap(g=>g.items)
  }
  rows.forEach((x,i)=>x.index=i)
 }
 function box(kind,i,label){
  return '<input type="checkbox" aria-label="'+esc(label)+'" data-cf="'+kind+'" data-n="'+i+'" data-change="'+cmd(kind,i)+'">'
 }
 const amt=(n,signed=false)=>'<td class="num'+(n<0?' warn':'')+'">'+(signed&&n>0?'+':'')+money(n)+'</td>'
 const sums=t=>moneyCols().map(k=>amt(t[k])).join('')
 function detail(x){
  const i=x.index,action='toggleRecord('+i+')'
  const cells=textCols().map(k=>k==='date'?'<td class="dateCell"><button class="recordName" aria-expanded="false" aria-controls="pane" data-unit="'+action+'"><span class="rowPlus" aria-hidden="true"></span><span>'+esc(x.date||'日期待补')+'</span></button></td>':'<td title="'+esc(x[k])+'">'+esc(x[k])+'</td>').join('')
  return '<tr class="dataRow" data-index="'+i+'" data-unit="'+action+'"><td data-unit="'+cmd('noop')+'">'+(canCount(x.r)?box('one',i,'选择 '+x.home+' '+x.category):'')+'</td>'+cells+
   (state().group?amt(x.incoming)+amt(x.outgoing)+amt(x.net):amt(x.net,true))+'</tr>'
 }
 function groupRow(g,i){
  const f=state(),open=f.opened.has(g.key)
  return '<tr class="cfGroup"><td>'+(g.items.some(x=>canCount(x.r))?box('batch',i,'选择整组 '+g.title):'')+'</td><td colspan="'+textCols().length+'"><button aria-expanded="'+open+'" data-unit="'+cmd('fold',i)+'">'+(open?'−':'＋')+'　'+esc(g.title)+'</button><small>'+g.items.length+' 项 · 小计</small></td>'+sums(g)+'</tr>'+(open?g.items.map(detail).join(''):'')
 }
 const selected=()=>rows.filter(x=>state().checked.has(x.key))
 function update(){
  const f=state(),a=selected(),n=textCols().length+1
  const selectedTotal=sum(a)
  const line=(label,count,t,selected)=>'<tr class="'+(selected?'cfPicked':'')+'"><td colspan="'+n+'">'+label+'　'+count+' 项'+(selected?btn('清除选择','clear',null,'quiet')+(!f.group?'<span>流入 '+money(t.incoming)+'　流出 '+money(t.outgoing)+'　净额</span>':''):'')+'</td>'+sums(t)+'</tr>'
  if($('cfFoot'))$('cfFoot').innerHTML=(a.length?line('已选小计',a.length,selectedTotal,true):'')+line('筛选合计',rows.length,sum(rows),false)
  document.querySelectorAll('#list [data-cf]').forEach(b=>{
   const i=+b.dataset.n,k=b.dataset.cf
   if(k==='one'){b.checked=f.checked.has(rows[i].key);b.closest('tr').classList.toggle('cfMarked',b.checked);return}
   const items=(k==='batch'?buckets[i].items:rows).filter(x=>canCount(x.r))
   const count=items.filter(x=>f.checked.has(x.key)).length
   b.checked=count>0&&count===items.length;b.indeterminate=count>0&&!b.checked
  })
 }
 function draw(){
  const s=st(),f=state(),scroll=$('list').scrollTop
  document.querySelectorAll('#tools .filterTrigger').forEach(b=>b.remove())
  $('tools').hidden=$('tabs').hidden=false
  $('owner').hidden=$('city').hidden=$('period').hidden=true
  $('summary').hidden=false;$('summary').innerHTML=btn('重置','reset',null,'quiet')
  $('q').placeholder='搜索房源、交易对象、编号'
  build()
  const t=sum(rows),hasCash=rows.some(x=>canCount(x.r))
  $('actions').innerHTML=btn('期间对比','compare',null,'quiet')+(rows.length?btn(glyph('download')+'导出','export',null,'quiet exportBtn'):'')+
   (homes.size?button('＋ 登记支出','entryPicker(false)')+button('＋ 登记收入','entryPicker(true)','primary'):'')
  $('stats').innerHTML=s.tab===5?'<span>撤销记录不计入流水</span>':[['现金流入',t.incoming],['现金流出',t.outgoing],['净现金流',t.net],['租金净收',t.rent]].map(([k,v])=>'<div>'+k+'<strong>'+money(v)+'</strong></div>').join('')
  const note=rows.some(x=>!x.date)?'　未填日期的期初款不计入合计':''
  $('count').textContent=new Set(rows.map(x=>x.r.id)).size+' 笔 · '+rows.length+' 项'+note
  const all=buckets.every(g=>f.opened.has(g.key))
  const bar='<div class="cfBar"><strong>流水明细</strong><small>'+rows.length+' 项</small><span class="sp"></span>'+
   pick('group','分组方式',[['',f.group?'不分组':'分组'],...dimensions.map(k=>[k,'按'+fields[k]])],f.group)+
   (f.group&&rows.length?btn(all?'全部收起':'全部展开','expand'):'')+btn('显示列','columns')+(f.group&&hasCash?btn('净额图 '+(f.chart?'−':'＋'),'chart'):'')+'</div>'
  const peak=buckets.reduce((m,g)=>Math.max(m,Math.abs(g.net)),1)
  const chart=f.chart&&f.group&&hasCash?'<div class="cfPlot">'+buckets.map((g,i)=>btn('<span>'+esc(g.title)+'</span><i><b style="'+(g.net<0?'right:50%;background:#c56349':'left:50%')+';width:'+50*Math.abs(g.net)/peak+'%"></b></i><strong>'+money(g.net)+'</strong>','point',i,'cfPoint')).join('')+'</div>':''
  const cols=[...textCols(),...moneyCols()]
  currentCols=cols.map(k=>fields[k])
  const head=cols.map((k,i)=>{
   const dir=f.sort===k?f.dir:!f.sort&&!f.group&&k==='date'?-1:0
   return '<th class="'+(amounts.includes(k)?'amountHead':'')+'" aria-sort="'+(dir===1?'ascending':dir===-1?'descending':'none')+'">'+btn((f.group&&k==='net'?'净额':fields[k])+'<span class="sortMark">'+(dir===1?'↑':dir===-1?'↓':'↕')+'</span>','sort',i,'sortButton')+'</th>'
  }).join('')
  $('list').innerHTML=bar+chart+'<table class="cfTable noActions"><thead><tr><th>'+(hasCash?box('all',0,'全选筛选结果'):'')+'</th>'+head+'</tr></thead><tbody>'+
   (f.group?buckets.map(groupRow).join(''):rows.map(detail).join(''))+'</tbody>'+(hasCash?'<tfoot id="cfFoot"></tfoot>':'')+'</table>'+(!rows.length?'<div class="empty">暂无匹配流水　'+btn('查看全部日期','any')+'</div>':'')
  update();pane();$('list').scrollTop=scroll
 }
 function reset(period='本月'){
  Object.assign(states[5],{tab:0,owner:'',city:'',ledgerCategory:'',period,q:'',sort:null,selected:'',trail:[],receipt:'',scroll:0,funds:null})
 }
 function change(){
  const f=state()
  f.checked.clear();f.opened.clear()
  Object.assign(st(),{selected:'',trail:[],receipt:''})
 }
 function reveal(i){
  const f=state()
  if(!f.group||!rows[i])return
  const g=buckets.find(g=>g.items.includes(rows[i]))
  if(g&&!f.opened.has(g.key)){f.opened.add(g.key);render()}
 }
 const checks=(k,items,chosen)=>items.map(([v,title])=>'<label><input type="checkbox" name="'+k+'" value="'+esc(v)+'" '+(chosen?.includes(v)?'checked':'')+'>'+esc(title)+'</label>').join('')
 const read=k=>[...$('modal').querySelectorAll('input[name="'+k+'"]:checked')].map(b=>b.value)
 function dialog(title,html,op,label='应用'){
  popup(title,'<div class="cfForm">'+html+'</div>'+btn(label,op,null,'primary'))
 }
 function sheets(items,full,mode,subset){
  const f=state(),s=st(),[a,b]=range()
  const keys=full?['date',...optional,'direction','status',...amounts]:[...new Set(['date',...(f.group?[f.group]:[]),...f.cols,...moneyCols()])]
  if(!full&&items.some(x=>!canCount(x.r)))keys.push('status')
  const data=['流水明细',keys.map(k=>k==='net'&&keys.includes('incoming')?'净额':fields[k]),keys.map(k=>amounts.includes(k)?'m':k==='date'?'d':'t').join(''),items.map(x=>keys.map(k=>x[k]))]
  const chosen=new Set(items)
  const grouped=buckets.map(g=>({title:g.title,items:g.items.filter(x=>chosen.has(x))})).filter(g=>g.items.length)
  const summary=['分组小计',[fields[f.group]||'范围','分项数','流入','流出','净额','租金净收'],'tnmmmm',grouped.map(g=>{
   const t=sum(g.items);return [g.title,g.items.length,t.incoming,t.outgoing,t.net,t.rent]
  })]
  const t=sum(items)
  const info=['筛选与合计',['项目','值'],'tt',[['导出日',today()],['范围',subset?'已选分项':'筛选结果'],['日期',a?a+' 至 '+b:'全部日期'],['房源',homes.get(f.home)||'全部'],['分类',s.ledgerCategory||'全部'],['收支',directions[s.tab]],['搜索',s.q],['分组',fields[f.group]||'不分组'],...Object.entries(f.extra).map(([k,v])=>[fields[k]||(k==='min'?'最低金额':'最高金额'),Array.isArray(v)?v.join('、'):money(v)]),...amounts.map(k=>[k==='net'?'净额':fields[k],money(t[k])]),['口径','已撤销及无日期的期初款不计入合计']]]
  return mode==='detail'?[data]:mode==='summary'?[summary]:[data,summary,info]
 }
 function exportFile(){
  const subset=$('cfScope').value==='picked',csv=$('cfFmt').value==='csv'
  const items=subset?selected():rows
  const tables=sheets(items,$('cfFull').checked,$('cfMode').value,subset)
  const [a,b]=range()
  const filename='UNIT-资金流水-'+(subset?'已选-':'')+(a?a+'至'+b:'全部日期')+(csv?'.csv':'.xlsx')
  const bytes=csv?cashCSV(tables[0]):tableWorkbook(tables)
  closeModal();download(filename,bytes).catch(e=>toast(String(e)))
 }
 function action(op,i,el){
  if(page!==5||op==='noop')return
  const s=st(),f=state(),v=el?.value
  if(['one','batch','all','clear'].includes(op)){
   if(op==='clear')f.checked.clear()
   else for(const x of op==='one'?[rows[i]]:op==='batch'?buckets[i].items:rows)if(canCount(x.r)){
    if(el.checked)f.checked.add(x.key);else f.checked.delete(x.key)
   }
   update();return
  }
  if(op==='compare')return openReports()
  if(op==='export'){
   const opts=(id,label,items)=>'<label>'+label+'<select id="'+id+'">'+items.map(([k,v])=>option(k,v)).join('')+'</select></label>'
   dialog('导出资金流水',opts('cfScope','范围',[['filter','筛选结果 · '+rows.length+' 项'],...(f.checked.size?[['picked','已选小计 · '+f.checked.size+' 项']]:[])])+opts('cfFmt','格式',[['xlsx','Excel 工作簿'],['csv','CSV']])+opts('cfMode','内容',[['both','明细、汇总及筛选'],['detail','仅明细'],['summary','仅分组小计']])+'<label><input type="checkbox" id="cfFull">明细包含全部可选列</label><p>默认导出显示列和分组字段。导出文件为明文，请妥善保管。</p>','save','导出')
   $('cfFmt').onchange=()=>{const csv=$('cfFmt').value==='csv';$('cfMode').options[0].disabled=csv;if(csv&&$('cfMode').value==='both')$('cfMode').value='detail'}
   return
  }
  if(op==='save')return exportFile()
  if(op==='columns')return dialog('显示列',checks('cols',optional.map(k=>[k,fields[k]]),f.cols)+'<p>日期与金额固定显示，分组字段显示在小计行。</p>','applyCols')
  if(op==='more'){
   const methods=[...new Set([...db.cash,...db.voids].map(r=>r.method||'未记录'))]
   return dialog('更多筛选',filters.map(k=>{
    const list=k==='method'?methods:[...new Set(db.homes.map(h=>h[k]||'未填写'))]
    return '<div><b>'+fields[k]+'</b>'+checks(k,list.map(v=>[v,v]),f.extra[k])+'</div>'
   }).join('')+'<div><b>单项金额（元，不分正负）</b>'+['min','max'].map(k=>'<input type="number" min="0" step=".01" id="cf'+k+'" placeholder="'+(k==='min'?'最低金额':'最高金额')+'" value="'+(f.extra[k]==null?'':f.extra[k]/100)+'">').join(' 至 ')+'</div>','applyMore')
  }
  if(op==='period'&&v==='edit'){
   el.value=s.period
   const [a,b]=range()
   return dialog('自定义日期','<input type="date" id="cfFrom" aria-label="开始日期" value="'+esc(a||today())+'"> 至 <input type="date" id="cfTo" aria-label="结束日期" value="'+esc(b||today())+'">','dates')
  }
  if(op==='applyMore'){
   const next={}
   for(const k of filters){const values=read(k);if(values.length)next[k]=values}
   for(const k of ['min','max']){
    const input=$('cf'+k)
    if(!input.checkValidity())return $('err').textContent='请输入有效金额'
    if(input.value)try{next[k]=fen(input.value)}catch{return $('err').textContent='请核对金额，最多两位小数'}
   }
   if(next.min>next.max)return $('err').textContent='最高金额不能小于最低金额'
   f.extra=next;closeModal()
  }else if(op==='dates'){
   const a=$('cfFrom').value,b=$('cfTo').value
   if(!a||!b||a>b||a.length!==10||b.length!==10||a<'1900-01-01')return $('err').textContent='请核对起止日期'
   f.dates=[a,b];s.period='自定义';closeModal()
  }else if(op==='remove')delete f.extra[Object.keys(f.extra)[i]]
  else if(op==='period')s.period=v
  else if(op==='home')f.home=v
  else if(op==='direction')s.tab=+v
  else if(op==='category')s.ledgerCategory=v
  else if(op==='reset'||op==='any'){reset(op==='any'?'':'本月');$('q').value=''}
  else{
   if(op==='applyCols'){f.cols=read('cols');closeModal()}
   if(op==='group'){f.group=v;f.opened.clear();f.chart=false}
   if(op==='chart')f.chart=!f.chart
   if(op==='expand')f.opened=buckets.every(g=>f.opened.has(g.key))?new Set():new Set(buckets.map(g=>g.key))
   if(op==='fold'||op==='point'){
    const key=buckets[i].key
    if(op==='fold'&&f.opened.has(key))f.opened.delete(key);else f.opened.add(key)
   }
   const cols=[...textCols(),...moneyCols()]
   if(op==='sort'){
    const k=cols[i],initial=k==='date'||amounts.includes(k)?-1:1
    if(!f.sort&&k==='date'&&!f.group){f.sort=k;f.dir=1}
    else if(f.sort!==k){f.sort=k;f.dir=initial}
    else if(f.dir===initial)f.dir=-initial
    else f.sort=''
   }
   if(!cols.includes(f.sort))f.sort=''
   if(['group','fold','expand','point'].includes(op))Object.assign(s,{selected:'',trail:[],receipt:''})
   render()
   if(op==='point')$('list').querySelectorAll('.cfGroup')[i]?.scrollIntoView({block:'center'})
   if(op==='sort'||op==='group')$('list').scrollTop=0
   if(op==='sort'||op==='fold')document.querySelector('[data-unit="'+cmd(op,i)+'"]')?.focus?.({preventScroll:true})
   return
  }
  change();render();$('list').scrollTop=0
 }
 return {reset,change,reveal,draw,action,sheets}
})()
