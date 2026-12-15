let currentCols=[]
const profileFields=['building','unitNo','floor','owner','address','area','layout','manager','note','paused','defaultRent','defaultCycle','country','documentType','documentNo','wechat','identity','otherPet']
const extraAmounts=['openRent','openHeld','openUtility','bookRent','raise','surplus','utilPaid','damage','utility','earned','returnMeter']
const fees=['水费','电费','燃气费','物业费','取暖费','其他','卫生费','管理费']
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
 if(type==='prefs')return options('默认付款周期','defaultCycle',cycles.slice().sort((a,b)=>Number(b[0]===pref.defaultCycle)-Number(a[0]===pref.defaultCycle)))+pair(count('提前收租天数','advance',pref.advance||0),count('收租提醒提前天数','remind',pref.remind||7))+pair(count('到期提醒提前天数','expire',pref.expire||30),count('入住提醒提前天数','arrival',pref.arrival||3))+'<p>租期与收租默认值用于新合同。已有合同以签约时设置为准。</p><h3>计费与缴费默认值</h3>'+billingFields(pref.billing,true)
 if(type==='book')return input('预计入住日（可选）','arrival','','date','')
 if(type==='pay')return pair(amount('代收杂费','utilPaid'),amount('多收留抵','surplus'))+text('备注','note')
 if(type==='cancelBook'){
  const b=db.bookings.find(b=>b.id===key)
  return line('未分配余额',money(b.balance))+amount('实际退款 · 其余按约定保留','amount',b.balance/100)+input('结算原因','reason')+when('结算日')+method
 }
 if(type==='cancelLease')return '<p>仅作废未发生收付、未分配定金的误建合同。已收款请先处理关联款项。</p>'+input('原因','reason')
 if(type==='charge')return options('代收项目','category',chargeItems(l))+chargeFields(l.person,input)+amount('新增应收金额（元）','amount','')+when('登记日')+text('备注','note')
 if(type==='credit')return line('可用留抵',money(l.credit))+amount('抵扣租金','amount',Math.min(l.credit,remaining(l))/100)
 if(type==='refund')return options('退款来源','source',[['credit','留抵 '+money(l.credit)],['rent','已收租金 '+money(l.rent)],['held','押金 '+money(l.held)]])+amount('实退金额','amount','')+when('退款日')+input('原因','reason')+method
 if(type==='close'){
   const end=day<l.end?day:l.end
   return when('实际退租日（含）',end)+amount('最终应计租金 · 可修改按账期天数估算值','earned',earned(l,end)/100)+line('已收租金',money(l.rent))+line('待收杂费（已计入）',money(l.utilities))+pair(amount('额外欠费','utility'),amount('损坏等扣款','damage'))+amount('约定退回表内预充值 · 默认不退','returnMeter')+text('结算说明','note')+'<p>核定后停止后续应收。实际付款或收款时再确认结清。</p>'
 }
 if(type==='settle')return line(l.balance>0?'确认已退还':'确认已补收',money(Math.abs(l.balance)))+when('实际收付日')+method
 return ''
}
function leaseDefaults(el,renewal){
 const h=db.homes.find(x=>x.id===el('unit').value)
 el('cycle').value=renewal?.cycle||h.defaultCycle||db.prefs.defaultCycle||'3'
 el('amount').value=renewal?renewal.amount/100:h.defaultRent||''
 const items=renewal?.billItems??db.people.find(p=>p.id===el('who').value)?.billing?.items??db.prefs.billing?.items??[]
 fees.forEach((v,i)=>el('item'+i).checked=items.includes(v))
 if(renewal){
   const start=plus(renewal.end,1)
   el('start').value=start;el('end').value=termEnd(start,12)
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
     e.bookHeld=Math.max(0,Math.min(b.balance,e.deposit-e.openHeld))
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
   return '<h3>修改后核对</h3>'+line('已收租金',money(l.rent))+line('持有押金',money(l.held))+line('剩余租金',money(remaining(l)))+line('当前应付佣金',money(payable(l)))+
     '<div class=planScroll><table class=rentTable><thead><tr><th>应收日</th><th>租金</th><th>已分配</th><th>待收</th></tr></thead><tbody>'+l.bills.map(b=>'<tr><td>'+b.due+'</td><td>'+money(b.amount)+'</td><td>'+money(b.paid)+'</td><td>'+money(b.left)+'</td></tr>').join('')+'</tbody></table></div>'
 }
 const b=db.bookings.find(x=>x.id===e.book)
 const held=b?(e.bookHeld??Math.min(b.balance-e.bookRent,e.deposit-e.openHeld)):0
 const paid=e.openRent+e.bookRent
 const first=Math.max(0,draftBills[0].amount-paid)+e.deposit-e.openHeld-held
 $('estimate').textContent='首期及待补押金　'+money(first)
 return (b?line('定金抵扣','押金 '+money(held)+' · 租金 '+money(e.bookRent)+' · 余 '+money(b.balance-held-e.bookRent)):'')+(e.agent?line('中介佣金',money(commission(e))):'')+line('首期及待补押金',money(first))+line('合计租金',money(total(draftBills.map(x=>x.amount))))+
   '<div class=planScroll><table class="rentTable draftTable"><thead><tr><th>期次</th><th>租金覆盖日期</th><th>应收日</th><th>原租金</th><th>调整后应收</th></tr></thead><tbody>'+
   draftBills.map((b,i)=>'<tr><td>'+(i+1)+'</td><td>'+b.from+' 至 '+b.end+'</td><td>'+b.due+'</td><td>'+money(original[i])+'</td><td><b>'+money(b.amount)+'</b></td></tr>').join('')+'</tbody></table></div>'
}
function closePreview(l,e){
 const net=settlement(l,e)
 return line('押金及留抵',money(l.held+l.credit))+line(net>=0?'应退租客':'应向租客补收',money(Math.abs(net)))
}
function moreDetails(r){
 let h=''
 if(r.type==='lease'){
   if(r.specialName)h+=line('特殊费用',r.specialName)
   if(r.note)h+=line('备注',r.note)
   h+='<details><summary>杂费约定与记录</summary>'+fees.map((n,i)=>line(n,r.policies?.[i]||'租客自缴')).join('')+r.charges.map(c=>line(esc(c.day+' '+c.category+(c.quantity?' · '+c.quantity+(c.waterBasis==='包月'?' 月':' 吨')+' × '+c.rate:'')),money(c.amount))).join('')+'</details>'
 }
 if(r.type==='person'||r.type==='home'){
   for(const [key,label] of Object.entries({owner:'产权人',address:'地址',area:'面积',layout:'户型',manager:'物业联系',note:'备注',identity:'身份',wechat:'微信',country:'国籍',otherPet:'其他宠物'}))if(r[key])h+=line(label,r[key])
   if(r.documentNo)h+='<details><summary>'+esc(r.documentType)+' · ••••</summary>'+line('证件号',r.documentNo)+'</details>'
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
   h+='<div class="attachmentRow">'+button('<span>'+esc((old?'待关联合同':f.category)+' · '+f.name)+'</span>'+glyph('download')+'<span class="srOnly">下载</span>','saveAttachment('+i+')','relation downloadAction')
   if(old||f.original)h+=button(old?'关联租期':'更正关联','chooseFileLease('+i+')','box')
   h+='</div>'
 }
 return h
}
function popup(title,h,wide=false){
 const m=$('modal')
 m.className=wide?'wide':''
 m.innerHTML='<div class="flex between"><h2>'+title+'</h2>'+button('关闭 ×',"$('modal').close()",'')+'</div><div id=body>'+h+'</div><p id=err class=warn></p>'
 m.scrollTop=0;if(!m.open)m.showModal()
}
function openRecord(id){
 $('modal').close()
 follow(id)
}
function grid(head,lines){
 return '<div class=scroll><table><thead><tr>'+head.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+lines.map(a=>'<tr>'+a.map(x=>'<td>'+(typeof x==='function'?x():esc(x))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
}
const reportLink=(r,label)=>()=>button(esc(label)+' ›',"openRecord('"+r.id+"')",'act')
function agents(){go(8)}
function renderAgents(){
 const list=db.leases.filter(l=>l.agent&&!l.cancelled)
 $('count').textContent='共 '+list.length+' 条记录'
 $('list').innerHTML=list.length?grid(['姓名','联系方式','房源','总佣金','已付','当前应付'],list.map(l=>[l.agent,l.agentContact||'—',reportLink(l,l.home.name),money(l.commission),money(l.agentPaid),money(payable(l))])):'<div class=empty>暂无中介记录</div>'
}
function openReports(thisMonth=false){
 if(thisMonth)states[7].filters={from:today().slice(0,7)+'-01',until:today()}
 go(7)
}
function renderReports(){
 const d=today()
 $('list').innerHTML='<div class="flex alerts"><input id=from type=date value="'+d.slice(0,4)+'-01-01"><input id=until type=date value="'+d+'"><select id=area>'+option('','全部城市')+[...new Set(db.homes.map(h=>h.city))].map(c=>option(c,c)).join('')+'</select><select id=house>'+option('','全部房源')+db.homes.map(h=>option(h.id,h.name)).join('')+'</select></div><div id=analysis></div>'
 for(const [k,label] of Object.entries({from:'起始日期',until:'截止日期',area:'城市',house:'房源'})){
   const x=$(k)
   x.setAttribute?.('aria-label',label)
   if(st().filters?.[k]!=null)x.value=st().filters[k]
   x.onchange=()=>{(st().filters??={})[k]=x.value;report()}
 }
 report()
}
function report(){
 const a=$('from').value,z=$('until').value,el=$('analysis')
 if(!a||!z||a>z||z>month(a,120)){el.textContent='请选择十年内的有效区间';return}
 const homes=db.homes.filter(h=>(!$('area').value||h.city===$('area').value)&&(!$('house').value||h.id===$('house').value))
 const ids=new Set(homes.map(h=>h.id)),ls=db.leases.filter(l=>ids.has(l.unit)&&!l.cancelled),range=x=>x>=a&&x<=z
 const flows=cashRows(db.cash).filter(c=>ids.has(c.home.id)&&range(c.day)),t=totals(flows)
 const breakdown=ledgerGroups.map(category=>{
   const f=flows.filter(x=>x.category===category)
   if(!f.length)return null
   const v=totals(f)
   return [category,money(v.incoming),money(v.outgoing),money(v.net)]
 }).filter(Boolean)
 const series=[]
 for(let i=0;i<=120;i++){
   const m=month(a.slice(0,7)+'-01',i)
   if(m>z)break
   const v=totals(flows.filter(c=>c.day.startsWith(m.slice(0,7))))
   series.push([m.slice(0,7),v])
 }
 const peak=Math.max(1,...series.flatMap(([,x])=>[x.incoming,x.outgoing]))
 const occupancy=arr=>Math.round(1000*total(arr.map(l=>Math.max(0,Math.min(Date.parse(l.end),Date.parse(z))-Math.max(Date.parse(l.start),Date.parse(a))+86400000)))/(Date.parse(z)-Date.parse(a)+86400000))/10+'%'
 const figures=[['流入',t.incoming],['流出',t.outgoing],['净现金流（含押金）',t.net,'netFlow'],['实付中介费',-total(flows.filter(c=>c.type==='expense'&&c.category==='中介费').map(c=>c.amount))],['当前应付佣金',total(ls.map(l=>payable(l)))]]
 el.innerHTML='<div class="reportMetrics">'+figures.map(([label,value,key])=>'<div><span class="'+(key||'')+'">'+label+'</span><strong>'+money(value)+'</strong></div>').join('')+'</div><details><summary>收付分类</summary>'+grid(['分类','流入','流出','净额'],breakdown)+'</details><h3 class="trendHeading">月度收支<span class="flowKey"><span>流入</span><span>流出</span></span></h3><div class=trend>'+series.map(([m,x])=>'<div class=bar><small>'+m+'</small><div><i style="width:'+x.incoming/peak*100+'%"></i><i style="width:'+x.outgoing/peak*100+'%"></i></div><span>入 '+money(x.incoming)+'　出 '+money(x.outgoing)+'</span></div>').join('')+'</div><h3>各房源对比</h3>'+grid(['房源','应收租金','租金净收','流出','净流量','出租率','当前押金','剩余定金'],homes.map(h=>{
  const rentals=ls.filter(l=>h.id===l.unit),f=totals(flows.filter(c=>c.home.id===h.id))
  return [reportLink(h,h.name),money(total(rentals.flatMap(l=>l.bills.filter(b=>range(b.due)).map(b=>b.amount)))),money(f.rent),money(f.outgoing),money(f.net),rentals.length?occupancy(rentals):'无记录',money(total(rentals.map(l=>l.held))),money(total(db.bookings.filter(b=>b.unit===h.id).map(b=>b.balance)))]
 }))+'<p>出租率按已登记租期估算。无日期期初款不计入统计，退租净额单列。</p><h3>未来 12 个月待收</h3>'+grid(['应收日','房源','租客','金额'],ls.filter(l=>!l.closed).flatMap(l=>l.bills.filter(b=>b.due>today()&&b.due<=month(today(),12)&&b.left).map(b=>[b.due,reportLink(l,l.home.name),l.person.name,money(b.left)])).sort((x,y)=>x[0].localeCompare(y[0])))
}


// Fee eligibility belongs to the tenant. Posted amounts remain historical facts.
const basicBilling={waterMode:'按吨',waterRate:'5',waterFlat:'0',feeCycle:'1',feeDay:'0',feeLead:'3'}
function billingFor(){
 const b={...basicBilling}
 for(const src of [db.prefs.billing])
   for(const key in b)if(src?.[key]!=null&&src[key]!=='')b[key]=src[key]
 return b
}
function chargeItems(l){
 const a=l.billItems??allowedFees(l.person)
 return l.specialName?[...a,l.specialName]:a
}
function allowedFees(person){
 const enabled=person?.billing?.items??db.prefs.billing?.items??fees
 return fees.filter(n=>enabled.includes(n))
}
function billingText(){
 const b=billingFor()
 return '水费'+(b.waterMode==='按吨'?'按吨 '+b.waterRate+' 元/吨':b.waterMode==='包月'?'包月 '+b.waterFlat+' 元/月':'手填')+
   ' · '+({'1':'月付','3':'季付','6':'半年付','12':'年付'})[b.feeCycle]+(+b.feeDay?' · '+b.feeDay+' 日缴费 · 提前 '+b.feeLead+' 天提醒':' · 不设缴费日')
}
function billingFields(saved={},global=false){
 const base=global?basicBilling:billingFor()
 const initial=saved.items??(global?fees:allowedFees())
 const select=(label,k,list)=>'<label>'+label+'<select name="'+k+'">'+(global?'':option('','沿用全局'))+
   list.map(([val,title])=>'<option value="'+val+'" '+(val===(saved[k]??(global?base[k]:''))?'selected':'')+'>'+title+'</option>').join('')+'</select></label>'
 const num=(label,k,max,step)=>'<label>'+label+'<input name="'+k+'" type="number" min="0" max="'+max+'" step="'+step+'" placeholder="'+esc(base[k])+'" value="'+esc(saved[k]??(global?base[k]:''))+'"></label>'
 const choices=
 '<fieldset class="feeBox"><legend>收费项目 · 勾选后可录入结算</legend><div class="feeChoices"><label><input type="checkbox" checked disabled>租金（按合同）</label>'+
 fees.map((n,i)=>'<label><input name="item'+i+'" type="checkbox" '+(initial.includes(n)?'checked':'')+'>'+n+'</label>').join('')+'</div></fieldset>'
 if(!global)return choices
 return choices+
 '<div class="feeGrid">'+select('水费计费方式','waterMode',[['按吨','按吨'],['包月','包月'],['手填','手填']])+num('水费单价（元/吨）','waterRate',999999,'.01')+num('包月水费（元/月）','waterFlat',999999,'.01')+
 select('杂费缴费周期','feeCycle',[['1','月付'],['3','季付'],['6','半年付'],['12','年付']])+num('缴费日（0 为不设）','feeDay',31,1)+num('提前提醒（天）','feeLead',31,1)+'</div>'
}
function readBilling(e,el,global){
 const b={}
 if(global)for(const k in basicBilling){
   b[k]=e[k]||(global?basicBilling[k]:'')
   delete e[k]
 }
 b.items=fees.filter((n,i)=>el('item'+i).checked)
 fees.forEach((n,i)=>delete e['item'+i])
 e.billing=b
}
function chargeFields(person,input){
 const b=billingFor()
 return '<p>'+esc(billingText())+'</p><div id="waterCalc">'+
 input(b.waterMode==='包月'?'月数':'用量（吨）','quantity',b.waterMode==='包月'?'1':'','number','min="0" max="999999" step="'+(b.waterMode==='包月'?'1':'.001')+'"')+
 input(b.waterMode==='包月'?'包月金额（元）':'单价（元/吨）','rate',esc(b.waterMode==='包月'?b.waterFlat:b.waterRate),'number','min="0" max="999999" step=".01"')+'</div>'
}
function syncCharge(el,person,changed){
 if(changed&&!['category','quantity','rate'].includes(changed))return
 const box=$('waterCalc')
 const calc=el('category').value==='水费'&&billingFor().waterMode!=='手填'
 box.hidden=!calc
 el('quantity').disabled=el('rate').disabled=!calc
 el('amount').value=calc&&el('quantity').value&&el('rate').value? (Math.round(Math.round(+el('quantity').value*1000)*Math.round(+el('rate').value*100)/1000)/100).toFixed(2):''

}
function feeReminder(l,d){
 const b=billingFor()
 if(!+b.feeDay||!chargeItems(l).length||d>l.end)return ''
 const start=l.start.slice(0,8)+'01'
 const due=i=>{
   const last=plus(month(start,i+1),-1)
   return plus(month(start,i),Math.min(+b.feeDay,+last.slice(-2))-1)
 }
 const interval=Number(b.feeCycle)
 if(![1,3,6,12].includes(interval))return ''
 for(let i=due(0)<l.start?1:0;i<=1200;i+=interval){
   const date=due(i)
   if(date>l.end||date>plus(d,+b.feeLead))return ''
   if(date>=d&&!l.charges.some(c=>c.day>=plus(date,-b.feeLead)&&c.day<=date))return date
 }
 return ''
}
