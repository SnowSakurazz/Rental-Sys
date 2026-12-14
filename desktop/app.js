const $=x=>document.getElementById(x),icons=['M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z','M3 10l9-7 9 7v11H3zM9 21v-8h6v8','M15 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 21v-2a6 6 0 0 1 6-5h4a6 6 0 0 1 6 5v2','M5 2h10l4 4v16H5zM9 10h6M9 14h6M9 18h3','M3 5h18v14H3zM3 9h18M7 15h4','M3 7h17l-4-4M21 17H4l4 4','M12 2v20M3 6h18M6 6l-4 9h8L6 6M18 6l-4 9h8L18 6M7 22h10','M20 15a9 9 0 0 1-11-11 9 9 0 1 0 11 11','M3 4v6h6M3 10a9 9 0 1 1 2 8','M2 4h20v16H2zM9 4v16'],icon=i=>'<svg viewBox="0 0 24 24"><path d="'+icons[i]+'"/></svg>'
const names=['工作台','房源管理','租客档案','租赁合同','收租管理','资金流水','定金记录']
const types=['home','home','person','lease','pay','pay','book']
const labels={home:'新增房源',person:'新增租客',lease:'登记签约',book:'收取定金',pay:'登记收款'}
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const money=n=>'¥'+(n/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})
const today=()=>iso(new Date(Date.now()+28800000))
const call=x=>window.webkit.messageHandlers.unit.postMessage(x)
let events=[],db,page=0,rows=[],busy=false
const states=names.map(()=>({q:'',city:'',selected:'',tab:0,scroll:0}))
const st=()=>states[page]
function apply(data){const list=data.map(x=>JSON.parse(x));db=replay(list);events=list;$('status').textContent='● 本地已保存'}
function go(n){
 st().scroll=$('list').scrollTop;page=n;$('q').value=st().q;render();$('list').scrollTop=st().scroll
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)$('list').animate([{opacity:.35,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:165})
}
function filter(key,v){st()[key]=v;st().selected='';render();$('list').scrollTop=0}
function button(t,action,cls='box'){return '<button type="button" class="'+cls+'" onclick="'+action+'">'+t+'</button>'}
const add=(type,cls='box',key='')=>button('＋ '+labels[type],"edit('"+type+"','"+key+"')",cls)
const line=(a,b)=>'<div class=line><span>'+a+'</span><b>'+esc(b)+'</b></div>'
const option=(a,b)=>'<option value="'+esc(a)+'">'+esc(b)+'</option>'
const active=l=>l.start<=today()&&l.end>=today()
function lead(l){return !l.next?'已收齐':l.next.due<today()?'已逾期':l.next.due===today()?'今日到期':l.next.due<=plus(today(),7)?'即将到期':'未到期'}
function render(){
 const {homes,people,leases,cash,bookings}=db,d=today(),month=d.slice(0,7)
 const pending=leases.filter(l=>l.next&&l.next.due<=plus(d,7))
 $('date').textContent=d
 $('nav').innerHTML=names.map((name,i)=>(i===0?'<small>日常</small>':i===1?'<small>租赁</small>':i===4?'<small>财务</small>':'')+button(icon(i)+'<span>'+name+'</span><b>'+(i===4?pending.length:'')+'</b>','go('+i+')',page===i?'on':'')).join('')
 $('crumb').textContent=names[page];$('title').innerHTML=names[page]+'<i>✳</i>'
 const next=!homes.length?'home':!people.length?'person':!leases.length?'lease':'pay'
 let type=page===0?next:types[page]
 if((type==='book'||type==='lease')&&(!homes.length||!people.length)||type==='pay'&&!leases.length)type=next
 $('actions').innerHTML=(homes.length&&people.length&&page===0?add('book')+(leases.length?add('lease'):''):'')+add(type,'primary')
 $('stats').innerHTML=[['在租 / 全部房源',leases.filter(active).length+' / '+homes.length],['本月实收租金',money(total(cash.filter(x=>x.day.startsWith(month)).map(x=>x.rent||0)))],['截至今日未收租金',money(total(leases.flatMap(l=>l.bills.filter(b=>b.due<=d).map(b=>b.left))))],['持有押金 · 不含定金',money(total(leases.map(l=>l.held)))]].map(([k,v])=>'<button disabled>'+k+'<strong>'+v+'</strong></button>').join('')
 $('city').innerHTML=option('','全部城市')+[...new Set(homes.map(h=>h.city))].map(c=>option(c,c)).join('')
 $('city').value=st().city;$('city').hidden=page===2
 let tabs=[['待收及近 7 天','全部合同'],['全部','在租','空置'],['全部租客'],['全部','履行中','未起租'],['全部','逾期','已收齐'],['全部','租金','押金','定金'],['全部','待转入','已转入']][page]
 $('tabs').innerHTML=tabs.map((t,i)=>button(t,"filter('tab',"+i+")",st().tab===i?'on':'')).join('')
 let k=st().tab
 const columns=[['房源','租客','下次应收日','该期待收','状态'],['房源','城市','类型','当前租客','状态'],['租客','联系方式','宠物','合同数'],['房源','租客','起租','到期','总租金'],['房源','租客','下次应收日','该期待收','状态'],['收付日期','房源','租客','分类','实收金额'],['收款日期','房源','租客','定金','状态']][page]
 const schedule=l=>[l.home.name,l.person.name,l.next?.due||'—',money(l.next?.left||0),lead(l)]
 const list=[k?leases:pending,homes,people,leases,leases,cash,bookings][page]
 rows=[]
 for(const r of list){
   let cells
   if(page===1){
     const a=leases.find(l=>l.unit===r.id&&active(l))
     if(k===1&&!a||k===2&&a)continue
     cells=[r.name,r.city,r.kind,a?.person.name||'—',a?'在租':leases.some(l=>l.unit===r.id&&l.start>d)?'已预租':'空置']
   }else if(page===2)cells=[r.name,r.contact,r.pet||'—',leases.filter(l=>l.who===r.id).length]
   else if(page===3){
    if(k===1&&!active(r)||k===2&&r.start<=d)continue
    cells=[r.home.name,r.person.name,r.start,r.end,money(total(r.bills.map(b=>b.amount)))]
   }else if(page===5){
    if(k&&!r.category.includes(tabs[k]))continue
    cells=[r.day,r.home.name,r.person.name,r.category,money(r.amount)]
   }else if(page===6){
    if(k===1&&r.used||k===2&&!r.used)continue
    cells=[r.day,r.home.name,r.person.name,money(r.amount),r.used?'已转入':'待转入']
   }else{
    if(page===4&&(k===1&&lead(r)!=='已逾期'||k===2&&r.next))continue
    cells=schedule(r)
   }
   if(st().city&&(r.home?.city||r.city)!==st().city||!cells.join(' ').toLowerCase().includes(st().q.trim().toLowerCase()))continue
   rows.push({r,cells})
 }
 if(page===0||page===4)rows.sort((a,b)=>(a.r.next?.due||'z').localeCompare(b.r.next?.due||'z'))
 const scroll=$('list').scrollTop
 $('list').innerHTML='<table><thead><tr>'+columns.map(c=>'<th>'+c+'</th>').join('')+'<th></th></tr></thead><tbody>'+rows.map(({r,cells},i)=>'<tr onclick="selectRow('+i+')">'+cells.map(c=>'<td class="'+(c==='已逾期'?'warn':String(c).startsWith('¥')?'num':'')+'">'+esc(c)+'</td>').join('')+'<td>'+((page===0||page===4)&&(r.next||r.deposit>r.held)?button('收款 ↗',"event.stopPropagation();edit('pay','"+r.id+"')",'act'):button('详情 ›','selectRow('+i+')','act'))+'</td></tr>').join('')+'</tbody></table>'+(!rows.length?'<div class=empty><h2>'+(!homes.length?'建立第一套房源':page===0&&!k&&leases.length?'暂无匹配的近期应收':'暂无匹配记录')+'</h2><p>'+(!homes.length?'从房源、租客到首笔收款，所有记录保存在这台 Mac 上。':'')+'</p>'+(st().q||st().city||k?button('清除筛选','clearAll()'):add(type,'primary'))+'</div>':'')
 $('list').scrollTop=scroll;$('count').textContent='共 '+rows.length+' 条记录';pane()
}
function clearAll(){Object.assign(st(),{q:'',city:'',tab:0,selected:''});$('q').value='';render()}
function selectRow(i){st().selected=rows[i]?.r.id||'';pane();$('pane').scrollTop=0}
function pane(){
 const i=rows.findIndex(x=>x.r.id===st().selected),el=$('pane')
 document.querySelectorAll('tbody tr').forEach((row,n)=>row.classList.toggle('selected',i===n))
 $('workspace').classList.toggle('split',i>=0)
 if(i<0){el.innerHTML='';return}
 const {r}=rows[i]
 let h='<div class="flex between"><small>UNIT / 详情</small>'+button('关闭 ×','selectRow(-1)','')+'</div><h2>'+esc(r.home?.name||r.name)+'</h2>'
 if(r.type==='lease'){
   h+=line('租客',r.person.name)+line('租期',r.start+' 至 '+r.end)+line('已收租金',money(r.rent))+line('持有 / 应收押金',money(r.held)+' / '+money(r.deposit))
   if(r.book)h+=line('其中定金转入',money(db.bookings.find(b=>b.id===r.book).amount))
   if(r.next||r.deposit>r.held)h+=add('pay','primary',r.id)
   h+='<h3>应收日 / 已收与应收</h3>'+r.bills.map(b=>line(b.due,money(b.paid)+' / '+money(b.amount))).join('')
 }else if(r.home){
   h+=line('租客',r.person.name)+line('收款日',r.day)+line('实收',money(r.amount))+line('方式',r.method)
   if(r.rent)h+=line('租金',money(r.rent))
   if(r.security)h+=line('押金',money(r.security))
   if(r.type==='book')h+=r.used?line('状态','已转押金'):add('lease','primary',r.id)
 }else{
   h+=r.type==='home'?line('城市',r.city)+line('类型',r.kind):line('联系方式',r.contact)+line('宠物',r.pet||'—')
   if(!db.people.length)h+=add('person','primary');else if(!db.homes.length)h+=add('home','primary');else h+=add('lease','primary',r.id)+add('book','box',r.id)
   h+='<h3>相关合同</h3>'+db.leases.filter(l=>l.unit===r.id||l.who===r.id).map(l=>button(esc(l.home.name+' · '+l.person.name)+' ↗',"openLease('"+l.id+"')",'box')).join('')
   h+='<h3>收款流水</h3>'+db.cash.filter(t=>t.home.id===r.id||t.person.id===r.id).map(t=>line(t.day+' '+t.category,money(t.amount))).join('')
 }
 el.innerHTML=h
}
function openLease(id){go(3);clearAll();selectRow(rows.findIndex(x=>x.r.id===id))}
function uuid(){
 return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{
 const v=crypto.getRandomValues(new Uint8Array(1))[0]%16;return (c==='x'?v:(v&3)|8).toString(16)})
}
function edit(type,key=''){
 const day=today(),m=$('modal'),id=uuid()
 const input=(title,n,value='',kind='text',extra='required')=>'<label>'+title+'<input name="'+n+'" type="'+kind+'" value="'+value+'" maxlength="100" '+extra+'></label>'
 const amount=(t,n,v='0')=>input(t,n,v,'number','min="0" step="0.01" required')
 const options=(t,n,a)=>'<label>'+t+'<select name="'+n+'">'+a.map(x=>Array.isArray(x)?option(...x):option(x,x)).join('')+'</select></label>'
 const pair=(a,b)=>'<div class=pair>'+a+b+'</div>'
 let h=''
 if(type==='home')h=input('房源名称','name')+pair(input('城市','city'),options('类型','kind',['住宅','商铺','商住公寓','写字楼','其他']))
 if(type==='person')h=input('姓名 / 企业名称','name')+input('电话或微信','contact')+pair(input('猫（只）','cats','0','number','required min=0 step=1'),input('狗（只）','dogs','0','number','required min=0 step=1'))
 if(type==='book'||type==='lease')h=pair(options('房源','unit',db.homes.map(x=>[x.id,x.city+' · '+x.name])),options('租客','who',db.people.map(x=>[x.id,x.name])))
 if(type==='book')h+=amount('定金（元）','amount','')
 if(type==='lease')h+=pair(input('起租日期','start',day,'date'),input('到期日期（含）','end',plus(month(day,12),-1),'date'))+pair(options('付款方式','cycle',[[3,'季付'],[1,'月付'],[6,'半年付'],[12,'年付'],[0,'整期固定总价']]),amount('<span id=price>月租金（元）</span>','amount',''))+amount('合同押金总额（元）','deposit')+options('已有定金转押金','book',[])
 if(type==='pay')h+=options('合同','lease',db.leases.filter(l=>l.next||l.deposit>l.held).map(l=>[l.id,l.home.name+' · '+l.person.name+' / '+l.start]))+pair(amount('本次租金','rent'),amount('补收押金','security'))
 if(['pay','lease','book'].includes(type))h+=input(type==='lease'?'签约日':'实际收款日','day',day,'date','required max="'+day+'"')
 if(type==='book'||type==='pay')h+=options('收款方式','method',['微信','支付宝','银行转账','现金','其他'])
 m.innerHTML='<form id=form><div class="flex between"><h2>'+labels[type]+'</h2>'+button('关闭 ×',"$('modal').close()",'')+'</div>'+h+'<div id=preview></div><p id=err role=alert></p><button id=save class=primary>确认保存 ↗</button></form>'
 const f=$('form'),el=n=>f.elements.namedItem(n),book=db.bookings.find(b=>b.id===key)
 if(el('unit')){
   if(book){el('unit').value=book.unit;el('who').value=book.who}
   if(db.people.some(p=>p.id===key))el('who').value=key
   if(db.homes.some(p=>p.id===key))el('unit').value=key
 }
 function syncBook(){
   let a=db.bookings.filter(b=>!b.used&&b.unit===el('unit').value&&b.who===el('who').value)
   el('book').innerHTML=option('','不转入')+a.map(b=>option(b.id,b.day+'　'+money(b.amount))).join('')
   if(book&&a.includes(book))el('book').value=key
 }
 function payDefaults(){
   const l=db.leases.find(l=>l.id===el('lease').value)
   el('rent').value=(l.next?.left||0)/100;el('security').value=(l.deposit-l.held)/100
 }
 if(type==='lease')syncBook()
 let manualEnd=false
 if(type==='pay'){
   if(!el('lease').value){toast('当前没有未收租金或押金');return}
   if(key)el('lease').value=key
   payDefaults()
 }
 function read(){
   const e={id,v:1,type}
   for(let [n,v] of new FormData(f))e[n]=['rent','amount','deposit','security'].includes(n)?fen(v):v.trim()
   if(type==='person')e.pet=[+e.cats?'猫 × '+e.cats:'',+e.dogs?'狗 × '+e.dogs:''].filter(Boolean).join('，')
   return e
 }
 function preview(){
   $('preview').innerHTML='';$('err').textContent=''
   try{
     if(type==='lease')$('price').textContent=el('cycle').value==='0'?'整期总价（元）':'月租金（元）'
     const e=read()
     if(type==='lease'){
       const bills=plan(e),held=db.bookings.find(b=>b.id===e.book)?.amount||0
       $('preview').innerHTML=line('首期含待补押金',money(bills[0].amount+e.deposit-held))+line('合计租金',money(total(bills.map(b=>b.amount))))+'<p>按起租日出账，末期不足整月按该租赁月实际天数折算。</p>'+bills.map(b=>line(b.due,money(b.amount))).join('')
     }
     if(type==='pay')$('preview').innerHTML=line('实际收款',money(e.security+e.rent))+'<p>租金按账期从早到晚抵扣。</p>'
   }catch{}
 }
 f.oninput=e=>{
   if(e.target.name==='end')manualEnd=true
   if(e.target.name==='start'&&e.target.value&&!manualEnd)el('end').value=plus(month(e.target.value,12),-1)
   if(type==='lease'&&['unit','who'].includes(e.target.name))syncBook();if(e.target.name==='lease')payDefaults();preview()}
 preview();m.showModal()
 f.onsubmit=async ev=>{
   ev.preventDefault();if(busy)return
   busy=true;$('save').disabled=true
   try{
    const e=read();replay([...events,e])
    const data=await call({save:JSON.stringify(e),revision:events.length})
    apply(data);m.close()
    const n={home:1,person:2,book:6,lease:3,pay:5}[type]
    if(type==='pay'){render()}else{go(n);clearAll();selectRow(rows.findIndex(x=>x.r.id===id))}
    toast(labels[type]+' · 已保存')
   }catch(error){$('err').textContent=error.message||String(error)}
   finally{busy=false;$('save').disabled=false}
 }
}
let timer
function toast(s){$('toast').textContent=s;clearTimeout(timer);timer=setTimeout(()=>$('toast').textContent='',2200)}
$('q').oninput=e=>filter('q',e.target.value);$('city').onchange=e=>filter('city',e.target.value)
document.onkeydown=e=>{
 if($('modal').open||e.metaKey||e.ctrlKey)return
 if(e.key==='Escape'){selectRow(-1);document.activeElement.blur();return}
 if(['INPUT','SELECT'].includes(e.target.tagName))return
 if(e.key==='/'){e.preventDefault();$('q').focus()}
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault();let i=rows.findIndex(x=>x.r.id===st().selected)
   selectRow(Math.max(0,Math.min(rows.length-1,i+(e.key==='ArrowDown'?1:-1))))
   document.querySelector('tr.selected')?.scrollIntoView({block:'nearest'})
 }
}
async function start(){
 try{apply(await call({}));go(0)}
 catch(e){$('status').textContent='无法加载';$('list').textContent='请通过 UNIT.app 打开。'+String(e)}
}
start()
