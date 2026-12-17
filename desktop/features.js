let currentCols=[]
const profileFields=['building','unitNo','floor','owner','address','area','layout','manager','note','paused','defaultRent','defaultCycle','country','documentType','documentNo','wechat','identity','otherPet']
const extraAmounts=['extension','openRent','openHeld','openUtility','bookRent','raise','surplus','utilPaid','damage','utility','earned','returnMeter']
const nativeApp=typeof window!=='undefined'&&!!window.webkit?.messageHandlers?.unit
$('owner').onchange=e=>filter('owner',e.target.value)
function compare(a,b){
 const parse=s=>Number(String(s).replace(/[¥,]/g,'').replace('−','-'))
 return Number.isFinite(parse(a))&&Number.isFinite(parse(b))?parse(a)-parse(b):String(a).localeCompare(String(b),'zh-CN')
}
function sortBy(n){const s=st();s.dir=s.sort===n?-s.dir:1;s.sort=n;render();$('list').querySelectorAll?.('.sortButton')[n]?.focus({preventScroll:true})}
function moreFields({type,formType,key,lease:l,day,amount,input,options,pair}){
 const text=(t,k,val='')=>input(t,k,esc(val),'text','')
 const count=(t,k,v)=>input(t,k,v,'number','min="0" max="365" required')
 const when=(t,v=day)=>input(t,'day',v,'date','required max="'+day+'"')
 const method=options('支付方式','method',['微信','支付宝','银行转账','现金','其他'])
 const pref=db.prefs
 const cycles=[['3','季付'],['1','月付'],['6','半年付'],['12','年付'],['0','一次付清']]
 if(type==='prefs')return options('默认付款周期','defaultCycle',cycles.slice().sort((a,b)=>Number(b[0]===pref.defaultCycle)-Number(a[0]===pref.defaultCycle)))+pair(count('提前收租天数','advance',pref.advance||0),count('收租提醒提前天数','remind',pref.remind||7))+pair(count('到期提醒提前天数','expire',pref.expire||30),count('入住提醒提前天数','arrival',pref.arrival||3))+'<p>租期与收租默认值用于新合同。已有合同以签约时设置为准。</p>'
 if(type==='book')return input('预计入住日（可选）','arrival','','date','')
 if(type==='pay')return '<div id="shares"></div>'+amount('多收留抵','surplus')+text('备注','note')
 if(type==='cancelBook'){
  const b=db.bookings.find(b=>b.id===key)
  return line('未分配余额',money(b.balance))+amount('实际退款 · 其余按约定保留','amount',b.balance/100)+input('结算原因','reason')+when('结算日')+method
 }
 if(type==='cancelLease')return '<p>仅作废未发生收付、未分配定金的误建合同。已收款请先处理关联款项。</p>'+input('原因','reason')
 if(type==='credit')return line('可用留抵',money(l.credit))+amount('抵扣租金','amount',Math.min(l.credit,remaining(l))/100)
 if(type==='refund')return options('退款来源','source',[['credit','留抵 '+money(l.credit)],['rent','已收租金 '+money(l.rent)],['held','押金 '+money(l.held)]])+amount('实退金额','amount','')+when('退款日')+input('原因','reason')+method
 if(type==='depart')return line('合同到期日',l.end)+(l.sentDeposit?line('已结转押金',money(l.sentDeposit)):'')+when('实际退租日（含）',day<l.end?day:l.end)+text('退租说明（选填）','note')+'<p id="departHint"></p>'
 if(type==='close'){
   const end=day<l.end?day:l.end
   return (l.sentDeposit?line('已转入续约合同的押金',money(l.sentDeposit)):'')+when('实际退租日（含）',end)+amount('最终应计租金 · 可修改按账期天数估算值','earned',earned(l,end)/100)+amount('延期租金（元，选填）','extension')+line('已收租金',money(l.rent))+line('待收杂费（已计入）',money(l.utilities))+pair(amount('额外欠费','utility'),amount('损坏等扣款','damage'))+amount('另退表内余额 · 已计入下方预付的请勿重复填写','returnMeter')+utilitySwitch(l)+text('结算说明','note')+'<p>实际退款或补收后，再登记收付。</p>'
 }
 if(type==='settle')return line(l.balance>0?'确认已退还':'确认已补收',money(Math.abs(l.balance)))+when('实际收付日')+method
 return ''
}
function renewalMonths(lease){
 if(!lease)return 12
 const n=(+lease.end.slice(0,4)-lease.start.slice(0,4))*12+Number(lease.end.slice(5,7))-Number(lease.start.slice(5,7))
 return [n,n+1].find(k=>k>0&&termEnd(lease.start,k)===lease.end)||0
}
function leaseDefaults(el,renewal){
 const h=db.homes.find(x=>x.id===el('unit').value)
 el('cycle').value=renewal?.cycle||h.defaultCycle||db.prefs.defaultCycle||'3'
 el('amount').value=renewal?renewal.amount/100:h.defaultRent||''
 if(renewal){
   const start=plus(renewal.end,1)
   const months=renewalMonths(renewal)
   el('start').value=start
   el('end').value=months?termEnd(start,months):plus(start,Math.round((Date.parse(renewal.end)-Date.parse(renewal.start))/86400000))
   el('basis').value=renewal.basis||'auto';el('deposit').value=renewal.deposit/100
   for(const k of ['advance','remind','note'])if(renewal[k])el(k).value=renewal[k]

 }
}
function extendEvent(e,key,day,el){
 if(['close','settle','credit','charge','refund','cancelLease'].includes(e.type))e.lease=key
 if(e.type==='cancelBook')e.target=key
 if(e.type==='book'&&e.arrival)check(e.arrival>=e.day,'预计入住不能早于收定金日')
 if(e.type==='lease'){
   if(e.basis==='auto')e.basis=+e.cycle?'month':'fixed'
   check(e.basis!=='fixed'||!e.raise,'整期固定总价不能递增')

   check(e.book||(!e.bookRent&&!e.bookHeld),'请选择要分配的定金')
   e.overrides=Object.create(null)
   if(!e.target)e.bookRent=0
   const b=db.bookings.find(x=>x.id===e.book)
   if(b&&!e.target){
     const capacity=total(plan(e).map((x,i)=>e.overrides?.[i]?.amount??(x.amount-(i?0:e.discount))))-e.openRent
     e.bookHeld=Math.max(0,Math.min(b.balance,e.deposit-e.openHeld-(e.transfer?.amount||0)))
     e.bookRent=Math.max(0,Math.min(capacity,b.balance-e.bookHeld))
   }
 }
 return e
}
let draftBills=[]
function previewLease(e){
 const bills=plan(e)
 const original=bills.map(x=>x.amount)
 bills[0].amount-=e.discount||0
 draftBills=bills.map((b,i)=>({...b,...e.overrides[i]}))
 if(e.target){
   const l=replay([...events,{...e,type:'amend'}]).leases.find(l=>l.id===e.target)
   draftBills=l.bills
   $('estimate').textContent='剩余租金 '+money(remaining(l))
   return ''
 }
 const b=db.bookings.find(x=>x.id===e.book)
 const held=b?(e.bookHeld??Math.min(b.balance-e.bookRent,e.deposit-e.openHeld)):0
 const paid=e.openRent+e.bookRent
 const first=Math.max(0,draftBills[0].amount-paid)+e.deposit-e.openHeld-held-(e.transfer?.amount||0)
 $('estimate').textContent='首期及待补押金　'+money(first)
 return (e.transfer?line('押金结转',money(e.transfer.amount)):'')+(b?line('定金抵扣','押金 '+money(held)+' · 租金 '+money(e.bookRent)+' · 余 '+money(b.balance-held-e.bookRent)):'')+(e.agent?line('中介佣金',money(commission(e))):'')+line('首期及待补押金',money(first))+line('合计租金',money(total(draftBills.map(x=>x.amount))))+
   '<div class=planScroll><table class="rentTable draftTable"><thead><tr><th>期次</th><th>租金覆盖日期</th><th>应收日</th><th>原租金</th><th>调整后应收</th></tr></thead><tbody>'+
   draftBills.map((b,i)=>'<tr><td>'+(i+1)+'</td><td>'+b.from+' 至 '+b.end+'</td><td>'+b.due+'</td><td>'+money(original[i])+'</td><td><b>'+money(b.amount)+'</b></td></tr>').join('')+'</tbody></table></div>'
}
function closePreview(l,e){
 const net=settlement(l,e)
 return (e.extension?line('延期租金',money(e.extension)):'')+line('押金及留抵',money(l.held+l.credit))+line(net>=0?'应退租客':'应向租客补收',money(Math.abs(net)))
}
function moreDetails(r){
 let h=''
 if(r.type==='lease'){
   if(r.note)h+=line('备注',r.note)

 }
 if(r.type==='person'||r.type==='home'){
   for(const [key,label] of Object.entries({owner:'产权人',address:'地址',area:'面积',layout:'户型',manager:'物业联系',note:'备注',identity:'身份',wechat:'微信',country:'国籍',otherPet:'其他宠物'}))if(r[key])h+=line(label,r[key])+(key==='address'?copyField(r.id,key):'')
   if(r.documentNo)h+='<details class="privateId" data-owner="'+esc(r.id)+'"><summary>'+esc(r.documentType)+' · ••••</summary><output></output></details>'
 }
 if(['person','lease'].includes(r.type)){
   h+=attachmentBlock(r)
 }
 if(r.reason&&!r.voidDay)h+=line('说明',r.reason)

 return h
}

function attachmentBlock(r,actions=''){
 const count=db.files.filter(f=>f.target===r.id).length
 const upload=button(glyph('upload')+(r.type==='lease'?'添加合同或照片':'添加资料'),"attach('"+r.id+"')",'box uploadAction')
 const heading='<h3>资料附件 <span>'+count+'</span></h3>'
 let h=r.type==='home'?'<div class="profileActions" role="group" aria-label="房源操作">'+actions+upload+'</div>'+(count?'<div class="blockHead">'+heading+'</div>':'<span class="srOnly">资料附件 0</span>'):'<div class="blockHead">'+heading+upload+'</div>'
 for(const [i,f] of db.files.entries()){
   if(f.target!==r.id)continue
   const old=f.category==='合同'&&r.type!=='lease'
   h+='<div class="attachmentRow">'+button('<span>'+esc((old?'待关联合同':f.category)+' · '+f.name)+'</span>'+'<span>预览 ↗</span>','filePreview('+i+')','relation downloadAction')
   if(old||f.original)h+=button(old?'关联租期':'更正关联','chooseFileLease('+i+')','box')
   h+='</div>'
 }
 return r.type==='home'&&!count?h:'<div class="fileSection">'+h+'</div>'
}
function popup(title,h,wide=false){
 const m=$('modal')
 m.className=wide?'wide':''
 m.innerHTML='<div class="flex between"><h2>'+title+'</h2>'+button('关闭 ×',"closeModal()",'')+'</div><div id=body>'+h+'</div><p id=err class=warn></p>'
 m.scrollTop=0;if(!m.open)m.showModal()
}
function openRecord(id){
 $('modal').close()
 follow(id)
}
function grid(head,lines){
 return '<div class=scroll><table><thead><tr>'+head.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+lines.map(a=>'<tr>'+a.map((x,i)=>'<td'+(i===0&&['姓名','房源','租客'].includes(head[0])?' class="entityName"':'')+'>'+(typeof x==='function'?x():esc(x))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
}
const reportLink=(r,label)=>()=>button(esc(label)+' ›',"openRecord('"+r.id+"')",'act')
function agents(){go(8)}
function renderAgents(){
 const list=db.leases.filter(l=>l.agent&&!l.cancelled)
 $('count').textContent='共 '+list.length+' 条记录'
 $('list').innerHTML=list.length?grid(['姓名','联系方式','房源','总佣金','已付','当前应付'],list.map(l=>[l.agent,l.agentContact||'—',reportLink(l,l.home.name),money(l.commission),money(l.agentPaid),money(payable(l))])):'<div class=empty>暂无中介记录</div>'
}
function forecastDesk(){
 states[7].reportState=null;states[7].forecast=true
 go(7)
}
function openReports(thisMonth=false){
 states[7].forecast=false
 if(states[7].reportState)Object.assign(states[7].reportState,{view:0,pick:-1,sort:-1})
 if(thisMonth)states[7].filters={from:today().slice(0,7)+'-01',until:today()}
 go(7)
}
// Report state stays in the current session. A chart selection narrows only the detail table.
function renderReports(){
 $('list').innerHTML='<div id="analysis" class="reports"></div>'
 const el=$('analysis'),now=today(),first=now.slice(0,7)+'-01'
 const s=st().reportState||={view:st().forecast?1:0,period:'近半年',from:month(first,-5),until:now,area:'',owner:'',house:'',grain:'月',group:'分类',forecastGroup:'房源',chart:'柱状图',compare:'上期',limit:'12',sort:-1,dir:-1,pick:-1,expanded:new Set()}
 if(st().filters?.from){s.expanded.clear();s.sort=-1;Object.assign(s,st().filters,{view:0,period:'自定义',pick:-1});delete st().filters}
 const ranges={'本月':[first,now],'上月':[month(first,-1),plus(first,-1)],'近半年':[month(first,-5),now],'今年':[now.slice(0,4)+'-01-01',now],'近一年':[month(first,-11),now],'去年':[month(now.slice(0,4)+'-01-01',-12),plus(now.slice(0,4)+'-01-01',-1)]}
 const select=(k,label,items)=>'<span class="rselect"><select aria-label="'+label+'" data-rf="'+k+'">'+items.map(v=>{
   const [id,name]=Array.isArray(v)?v:[v,v]
   return '<option value="'+esc(id)+'"'+(s[k]===id?' selected':'')+'>'+esc(name)+'</option>'
 }).join('')+'</select></span>'
 const btn=(cmd,label,cls='',attrs='')=>'<button type="button" class="'+cls+'" data-rb="'+cmd+'" '+attrs+'>'+label+'</button>'
 const unique=k=>[...new Set(db.homes.map(h=>h[k]).filter(Boolean))]
 const cash=reportMoney
 const reset=()=>{s.pick=-1;s.expanded.clear();s.sort=-1}
 let groups=[],points=[],heading=[],all=[],overdue=[],forecast,comparison
 const values=rows=>{if(forecast)return [total(rows.map(x=>x.left)),rows.length]
   const t=totals(rows);return [t.incoming,t.outgoing,t.net,t.rent]}
 const format=(x,i)=>forecast&&i===1?String(x):cash(x)
 function draw(){
  currentReport=null
  forecast=s.view===1
  $('title').textContent=forecast?'应收预测':'收支分析'
  $('actions').innerHTML=button('‹ 返回'+(forecast?'待收款':'资金流水'),'financeView('+(forecast?4:5)+')','quiet')+button(glyph('download')+'导出 Excel','exportReport()','primary')
  const homes=db.homes.filter(h=>(!s.owner||h.owner===s.owner)&&(!s.area||h.city===s.area))
  if(!homes.some(h=>h.id===s.house))s.house=''
  const end=month(now,+s.limit)
  $('actions').querySelector('.primary').title=forecast?'导出预测期计划及截至今日未收明细':'导出筛选期间的完整报表，图表选中项仅筛选下方明细'
  const date=(k,name)=>'<input type="date" aria-label="'+name+'" data-rf="'+k+'" value="'+esc(s[k])+'">'
  el.innerHTML='<div class="rtabs">'+['收支分析','应收预测'].map((v,i)=>btn('view'+i,v,'','aria-pressed="'+(i===s.view)+'"')).join('')+'</div><div class="rf">'+
   (forecast?select('limit','预测区间',['3','6','12'].map(n=>[n,'未来 '+n+' 个月']))+'<span>'+plus(now,1)+' 至 '+end+'</span>':
   select('period','期间',[...Object.keys(ranges),'自定义'])+date('from','开始日期')+'至'+date('until','结束日期'))+
   select('area','城市',[['','全部城市'],...unique('city')])+select('owner','产权人',[['','全部产权人'],...unique('owner')])+select('house','房源',[['','全部房源'],...homes.map(h=>[h.id,h.name])])+
   (forecast?'':select('compare','对比',['上期','去年同期','不对比']))+btn('reset','重置','rlink')+'</div><div id="rcontent"></div>'
  const out=$('rcontent')
  if(!forecast&&(!s.from||!s.until||s.from.length!==10||s.until.length!==10||s.from>s.until||s.from<'1900-01-01'||s.until>'9998-12-31'||(s.from<'9990-01-01'&&s.until>month(s.from,120)))){out.textContent='请选择十年内的有效区间';$('count').textContent='';return}
  const data={...db,homes},filters={from:s.from,until:s.until,area:s.area,house:s.house}
  const r=reportData(data,forecast?{...filters,from:plus(now,1),until:end}:filters,now)
  if(forecast){r.forecast=true;r.future=r.future.filter(x=>x.day<=end)}
  currentReport=r
  const ids=new Set(r.properties.map(x=>x.h.id))
  const late=db.leases.filter(l=>ids.has(l.unit)&&!l.cancelled&&!l.closed).flatMap(l=>l.bills.filter(b=>b.left&&b.due<=now).map(b=>({l,day:b.due,left:b.left})))
  const priorEnd=forecast?now:plus(s.from,-1)
  let a=forecast?now:plus(priorEnd,(Date.parse(s.from)-Date.parse(s.until))/86400000),z=priorEnd
  if(!forecast&&s.period==='上月')a=month(s.from,-1)
  if(!forecast&&s.period==='去年')a=month(s.from,-12)
  if(!forecast&&s.compare==='去年同期'){a=month(s.from,-12);z=month(s.until,-12)}
  comparison=!forecast&&s.compare!=='不对比'?reportData(data,{...filters,from:a,until:z},now):null
  all=forecast?r.future:r.flows
  if(forecast)r.late=late
  if(comparison)r.previous=comparison
  const prev=comparison&&values(comparison.flows)
  const stats=forecast?[total(all.map(x=>x.left)),total(all.filter(x=>x.day<=plus(now,30)).map(x=>x.left)),total(late.filter(x=>x.day===now).map(x=>x.left)),total(late.filter(x=>x.day<now).map(x=>x.left))]:values(all)
  const names=forecast?['计划待收','未来 30 天','今日未收','逾期未收']:['现金流入','现金流出','净现金流','租金净收']
  const delta=(n,p)=>!p?(n?'无同期基数':'持平'):n===p?'持平':(n>p?'↑ ':'↓ ')+(100*Math.abs(n-p)/Math.abs(p)).toFixed(1)+'%'
  const note=forecast?'按合同应收日统计，今日及逾期未收单列，不计入预测。':'按实际收付日统计，现金流含押金和定金。'+(r.missing?r.missing+' 笔期初款缺少日期，未计入。':'')+(comparison?'　对比 '+a+' 至 '+z:'')
  const metrics='<div class="rmetrics">'+stats.map((n,i)=>btn('metric'+i,'<span>'+names[i]+'</span><strong>'+cash(n)+'</strong>'+(prev?'<small>'+delta(n,prev[i])+'　'+cash(prev[i])+'</small>':''))).join('')+'</div>'

  const key=d=>s.grain==='日'?d:s.grain==='周'?plus(d,-((new Date(d).getUTCDay()+6)%7)):s.grain==='季度'?d.slice(0,4)+' Q'+Math.ceil(+d.slice(5,7)/3):s.grain==='年'?d.slice(0,4):d.slice(0,7)
  const buckets=new Map()
  for(let d=r.filters.from;d<=r.filters.until;d=plus(d,1)){
   const k=key(d)
   if(!buckets.has(k))buckets.set(k,{title:k,rows:[],from:d})
   buckets.get(k).until=d
  }
  for(const x of all)buckets.get(key(x.day)).rows.push(x)
  points=[...buckets.values()].map(p=>({...p,v:values(p.rows)}))
  const axis=forecast?'计划收租':'收支趋势'
  const toggle=select('grain','时间颗粒度',['日','周','月','季度','年'])+select('chart','图表',['柱状图','折线图'])
  const legend=forecast?['待收租金']:['流入','流出','净额']
  out.innerHTML=metrics+'<p class="rnote">'+note+'</p><div class="rhead"><h2>'+axis+'</h2><div class="rlegend">'+legend.map(t=>'<span>'+t+'</span>').join('')+'</div>'+toggle+'</div>'+plot()+'<div id="rtable"></div>'
  $('count').textContent=r.properties.length+' 套房源　·　'+all.length+(forecast?' 期计划':' 条收付分项')
  overdue=late
  table()
 }
 function plot(){
  if(!points.length||!all.length)return '<p class="rblank">当前筛选范围内暂无'+(forecast?'待收租金':'收付记录')+'</p>'
  const line=s.chart==='折线图',series=forecast?[0]:[0,1,2],vals=points.flatMap(p=>series.map(j=>p.v[j]))
  const raw=(Math.max(1,...vals)-Math.min(0,...vals))/4
  const base=10**Math.floor(Math.log10(raw)),step=Math.max(1,[1,2,2.5,5,10].find(v=>v*base>=raw)*base)
  const hi=Math.ceil(Math.max(1,...vals)/step),lo=Math.floor(Math.min(0,...vals)/step)
  const y=n=>100*(hi-n/step)/(hi-lo),w=100/points.length
  const grid=Array.from({length:hi-lo+1},(_,i)=>'<div class="rgrid" style="top:'+y((hi-i)*step)+'%"><span>'+cash(Math.round((hi-i)*step))+'</span></div>').join('')
  const lines=series.filter(j=>line||j===2).map(j=>'<polyline vector-effect="non-scaling-stroke" fill="none" stroke="'+['#07864b','#d46e54','#101113'][j]+'" stroke-width="2" points="'+points.map((p,i)=>[(i+.5)*w,y(p.v[j])].join(',')).join(' ')+'"/>').join('')
  return '<div class="rplot"><div class="ry">'+grid+'</div><div class="rscroll"><div class="rseries" style="min-width:'+points.length*75+'px">'+points.map((p,i)=>{
   const title=p.title+'　'+series.map(j=>(forecast?'待收':['流入','流出','净额'][j])+' '+cash(p.v[j])).join('　')
   return btn('point'+i,series.map(j=>line||j===2?'<i class="rdot c'+j+'" style="top:'+y(p.v[j])+'%"></i>':'<i class="rbar c'+j+'" style="bottom:'+(100-y(0))+'%;height:'+(y(0)-y(p.v[j]))+'%"></i>').join('')+'<small>'+esc(p.title)+'</small>','rpoint','title="'+esc(title)+'" aria-label="'+esc(title)+'"')
  }).join('')+'<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'+lines+'</svg></div></div></div>'
 }
 function table(){
  const p=points[s.pick],rows=p?p.rows:all,group=forecast?s.forecastGroup||'房源':s.group
  const property=!forecast&&group==='房源'
  // Recompute contractual dues and coverage for a selected bucket. Held balances remain current.
  const props=property&&p?reportData({...db,homes:currentReport.properties.map(x=>x.h)},{...currentReport.filters,from:p.from,until:p.until},now).properties:currentReport.properties
  el.querySelectorAll('.rpoint').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===s.pick)))
  const map=new Map()
  const add=(id,title,x)=>{if(!map.has(id))map.set(id,{id,title,rows:[]});if(x)map.get(id).rows.push(x)}
  if(property)for(const {h} of props)add(h.id,h.name)
  for(const x of rows){
   const h=forecast?x.l.home:x.home,t=group==='分类'?x.category:group==='房源'?h.name:group==='城市'?h.city:group==='月份'?x.day.slice(0,7):h.owner||'未填写'
   add(group==='房源'?h.id:t,t,x)
  }
  heading=forecast?['待收租金','期数']:['流入','流出','净现金流','租金净收']
  if(property)heading.push('应收租金','租期覆盖率')
  groups=[...map.values()].map(g=>{
   const v=values(g.rows)
   if(property){const h=props.find(x=>x.h.id===g.id);v.push(h.due,h.coverage);g.home=h}
   return {...g,v}
  })
  if(s.sort>=0)groups.sort((a,b)=>s.dir*(s.sort===0?a.title.localeCompare(b.title,'zh'):a.v[s.sort-1]-b.v[s.sort-1]))
  const options=forecast?['房源','城市','产权人','月份']:['分类','房源','城市','产权人','月份']
  const opened=groups.length&&groups.every(g=>s.expanded.has(g.id))
  const peak=Math.max(1,...groups.map(g=>Math.abs(g.v[2]||0)))
  const cells=(v,detail=false)=>v.map((n,i)=>'<td>'+(property&&detail&&i===2?'<span class="netMeter" aria-hidden="true"><i style="'+(n<0?'right:50%;background:#d46e54':'left:50%')+';width:'+50*Math.abs(n)/peak+'%"></i></span>':'')+(property&&i===5?(100*n).toFixed(1)+'%':format(n,i))+'</td>').join('')
  const sum=values(rows)
  if(property)sum.push(total(groups.map(g=>g.v[4])),total(groups.map(g=>g.v[5]))/Math.max(1,groups.length))
  const body=groups.map((g,i)=>{
   const open=s.expanded.has(g.id)
   const balances=property?'<div class="rbalances">当前押金 '+cash(g.home.held)+'　 剩余定金 '+cash(g.home.booked)+'　 待付佣金 '+cash(g.home.commission)+'</div>':''
   return '<tr><td>'+btn('expand'+i,'<b>'+(open?'−':'＋')+'</b>'+esc(g.title),'rgroup','aria-expanded="'+open+'"')+'</td>'+cells(g.v,true)+'</tr>'+
    (open?'<tr><td colspan="'+(heading.length+1)+'" class="rsub">'+balances+(g.rows.length?g.rows.map((x,j)=>btn('detail'+i+'-'+j,'<time>'+x.day+'</time><span>'+esc((forecast?x.l.home:x.home).name)+'</span><span>'+esc(forecast?x.l.number:x.category)+'</span><span>'+esc(forecast?x.l.person.name:x.person?.name||x.vendor||'—')+'</span><strong>'+money(forecast?x.left:x.amount)+'　›</strong>','ritem')).join(''):'暂无收付流水')+'</td></tr>':'')
  }).join('')
  $('rtable').innerHTML='<div class="rhead"><h2>数据明细</h2>'+(p?btn('clear',esc(p.title)+' ×','rchip'):'')+'<span class="sp"></span>'+select(forecast?'forecastGroup':'group','分组方式',options.map(k=>[k,'按'+k]))+(groups.length?btn('all',opened?'全部收起':'全部展开','rlink'):'')+'</div>'+
   (groups.length?'<div class="rwrap"><table><thead><tr>'+[group,...heading].map((t,i)=>'<th>'+btn('sort'+i,t+(s.sort===i?s.dir>0?' ↑':' ↓':property&&s.sort===-1&&i===3?' ↓':''))+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody><tfoot><tr><td>合计</td>'+cells(sum)+'</tr></tfoot></table></div>':'<p class="rblank">暂无明细</p>')
 }
 el.onchange=e=>{
  const k=e.target.dataset.rf
  if(!['period','from','until','owner','area','house','compare','group','forecastGroup','grain','chart','limit'].includes(k))return
  s[k]=e.target.value
  if(k==='period'&&ranges[s.period])[s.from,s.until]=ranges[s.period]
  if(k==='from'||k==='until')s.period='自定义'
  if(k==='group'||k==='forecastGroup'){s.sort=-1;s.expanded.clear();table();return}
  if(k!=='chart'&&k!=='compare')reset()
  draw()
  el.querySelector('[data-rf="'+k+'"]')?.focus?.({preventScroll:true})
 }
 el.onclick=e=>{
  const b=e.target.closest('[data-rb]')
  if(!b)return
  const cmd=b.dataset.rb,n=Number(cmd.match(/\d+/)?.[0])
  if(cmd==='reset'){st().forecast=forecast;delete st().reportState;renderReports();return}
  if(cmd.startsWith('view')){if(s.view===n)return;s.view=n;reset();draw();return}
  if(!currentReport)return
  if(cmd.startsWith('metric')){
   const rows=forecast?[all,all.filter(x=>x.day<=plus(now,30)),overdue.filter(x=>x.day===now),overdue.filter(x=>x.day<now)][n]:all.filter(x=>[x.amount>0,x.amount<0,true,!!x.rent][n])
   popup(esc(b.querySelector('span').textContent),rows.length?grid(['日期','房源',forecast?'合同':'分类','金额'],rows.map(x=>[x.day,reportLink(forecast?x.l:x,(forecast?x.l.home:x.home).name),forecast?x.l.number:x.category,money(forecast?x.left:n===3?x.rent:x.amount)])):'<p>暂无明细</p>',true);return
  }
  if(cmd.startsWith('detail')){const x=groups[n].rows[+cmd.split('-')[1]];follow(forecast?x.l.id:x.id);return}
  if(cmd.startsWith('point')||cmd==='clear'){s.pick=cmd==='clear'||s.pick===n?-1:n;s.expanded.clear()}
  if(cmd.startsWith('expand')){const id=groups[n].id;if(s.expanded.has(id))s.expanded.delete(id);else s.expanded.add(id)}
  if(cmd==='all')s.expanded=groups.every(g=>s.expanded.has(g.id))?new Set():new Set(groups.map(g=>g.id))
  if(cmd.startsWith('sort')){s.dir=s.sort===n?-s.dir:!forecast&&s.group==='房源'&&s.sort===-1&&n===3?1:-1;s.sort=n}
  table()
 }
 draw()
}
function reportData(data,filters,now){
 const {from:a,until:z,area,house}=filters
 const homes=data.homes.filter(h=>(!area||h.city===area)&&(!house||h.id===house))
 const ids=new Set(homes.map(h=>h.id)),leases=data.leases.filter(l=>ids.has(l.unit)&&!l.cancelled)
 const range=x=>x>=a&&x<=z
 const raw=data.cash.filter(c=>ids.has(c.home.id)&&!c.voidDay)
 const flows=cashRows(raw.filter(c=>range(c.day)))
 const missing=raw.filter(c=>!c.day).length
 const series=[]
 for(let m=a.slice(0,7)+'-01';m<=z;m=month(m,1)){
   const key=m.slice(0,7)
   series.push({key,...totals(flows.filter(c=>c.day.startsWith(key)))})
 }
 const categories=[...new Set(flows.map(c=>c.category))].map(key=>({key,...totals(flows.filter(c=>c.category===key))}))
 const properties=homes.map(h=>{
   const ls=leases.filter(l=>l.unit===h.id)
   const days=total(ls.map(l=>Math.max(0,Math.min(Date.parse(l.end),Date.parse(z))-Math.max(Date.parse(l.start),Date.parse(a))+86400000)))
   return {h,...totals(flows.filter(c=>c.home.id===h.id)),due:total(ls.flatMap(l=>l.bills.filter(b=>range(b.due)).map(b=>b.amount))),
     coverage:days/(Date.parse(z)-Date.parse(a)+86400000),held:total(ls.map(l=>l.held)),
     booked:total(data.bookings.filter(b=>b.unit===h.id).map(b=>b.balance)),commission:total(ls.map(l=>payable(l)))}
 }).sort((x,y)=>y.net-x.net)
 const future=leases.filter(l=>!l.closed).flatMap(l=>l.bills.filter(b=>b.left&&b.due>now&&b.due<=month(now,12)).map(b=>({l,day:b.due,left:b.left}))).sort((x,y)=>x.day.localeCompare(y.day))
 return {numbers:new Map(leases.map(l=>[l.id,l.number])),filters,now,flows,series,categories,properties,future,missing,t:totals(flows)}
}
let currentReport=null
const reportMoney=v=>money(v).replace(/\.00$/,'')
function exportReport(){
 if(!currentReport)return toast('请先选择有效区间')
 const {from,until}=currentReport.filters
 download((currentReport.forecast?'UNIT-应收预测-':'UNIT-收支报表-')+from+'至'+until+'.xlsx',reportWorkbook(currentReport)).catch(e=>toast(String(e)))
}