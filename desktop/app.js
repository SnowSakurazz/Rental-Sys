const $=x=>document.getElementById(x),icons=['M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z','M3 10l9-7 9 7v11H3zM9 21v-8h6v8','M15 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 21v-2a6 6 0 0 1 6-5h4a6 6 0 0 1 6 5v2','M5 2h10l4 4v16H5zM9 10h6M9 14h6M9 18h3','M3 5h18v14H3zM3 9h18M7 15h4','M3 7h17l-4-4M21 17H4l4 4','M12 2v20M3 6h18M6 6l-4 9h8L6 6M18 6l-4 9h8L18 6M7 22h10','M20 15a9 9 0 0 1-11-11 9 9 0 1 0 11 11','M3 4v6h6M3 10a9 9 0 1 1 2 8','M2 4h20v16H2zM9 4v16'],icon=i=>'<svg viewBox="0 0 24 24"><path d="'+icons[i]+'"/></svg>'
const names=['总览','房源管理','租客档案','租赁合同','收租管理','资金流水','定金记录','报表与趋势','中介通讯录']
const types=['home','home','person','lease','pay','pay','book']
const labels={deletePerson:'删除租客',amend:'修改合同',deleteHome:'删除房源',charge:'录入代收费用',credit:'留抵转租金',refund:'登记实际退款',close:'退租结算',settle:'确认实际收付',cancelBook:'结束预订',cancelLease:'作废合同',prefs:'偏好设置',expense:'登记支出',void:'撤销错账',adjust:'调整租金与日期',profile:'编辑资料',archive:'归档 / 恢复',home:'新增房源',person:'新增租客',lease:'登记签约',book:'收取定金',pay:'登记收款'}
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const money=n=>(n<0?'−¥':'¥')+(Math.abs(n)/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})
const today=()=>iso(new Date(Date.now()+28800000))
const call=x=>window.webkit.messageHandlers.unit.postMessage(x)
let storedRows=[],events=[],db,page=0,rows=[],busy=false
const states=names.map(()=>({q:'',city:'',selected:'',tab:0,scroll:0,period:''}))
const st=()=>states[page]
function apply(data){const list=data.map(x=>JSON.parse(x));db=replay(list);events=list;storedRows=data.slice();$('status').textContent=recoveryNote.startsWith('自动备份失败')?recoveryNote:'● 本地已保存'}
function go(n){
 st().scroll=$('list').scrollTop;if(n===0)resetOverview();page=n;$('q').value=st().q;render();$('list').scrollTop=st().scroll
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)$('list').animate([{transform:'translateY(3px)'},{transform:'none'}],{duration:165})
}
function filter(key,v){st()[key]=v;Object.assign(st(),{selected:'',trail:[],receipt:''});render();$('list').scrollTop=0}
function button(t,action,cls='box'){return '<button type="button" class="'+cls+'" onclick="'+action+'">'+t+'</button>'}
const actionPaths={
 upload:'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',
 download:'M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5',
 archive:'M3 4h18v5H3zM5 9v11h14V9m-10 4h6',
 restore:'M4 10a8 8 0 1 1 2 8M4 4v6h6',
 edit:'M4 20l1-5L16 4q1-1 2 0l2 2q1 1 0 2L9 19zM14 6l4 4',
 plus:'M12 4v16M4 12h16',
 arrow:'M9 5l7 7-7 7'
}
function glyph(name){
 return '<svg class="actionIcon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="'+actionPaths[name]+'"/></svg>'
}
const add=(type,cls='box',key='')=>button((['cancelLease','cancelBook'].includes(type)?'':glyph('plus'))+labels[type],"edit('"+type+"','"+key+"')",cls)
const line=(a,b)=>'<div class=line><span>'+a+'</span><b>'+esc(b)+'</b></div>'
const option=(a,b)=>'<option value="'+esc(a)+'">'+esc(b)+'</option>'
const active=l=>!l.closed&&l.start<=today()&&l.end>=today()
function lead(l){return l.closed?(l.settled?'已结算':'待结算'): !l.next?'已收齐':l.next.due<today()?'已逾期':l.next.due===today()?'今日到期':l.next.due<=plus(today(),+(l.remind||db.prefs.remind||7))?'即将到期':'未到期'}
// Keep page IDs stable for saved filters, back navigation and shortcuts.
const navIcons={
 reports:'M3 3v18h18M7 16v-5m5 5V5m5 11V8',
 agents:'M3 4h18v16H3zM1 9h4M1 15h4M10 10a2 2 0 1 1 4 0 2 2 0 1 1-4 0M8 17c0-4 8-4 8 0',
 prefs:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M7 4h4v4H7zM13 10h4v4h-4zM7 16h4v4H7z'
}
function navigation(count){
 function item(id,title=names[id],action='go('+id+')'){
   const here=(id==='reports'?7:id==='agents'?8:id)===page
   const glyph=typeof id==='number'?icon(id):'<svg viewBox="0 0 24 24"><path d="'+navIcons[id]+'"/></svg>'
   const n=id===4&&count?'<b>'+count+'</b>':''
   return '<button type="button" class="navItem'+(here?' on':'')+'" title="'+title+'" aria-label="'+title+(n?'，'+count+' 项待收':'')+'" '+(here?'aria-current="page" ':id==='prefs'?'aria-haspopup="dialog" ':'')+'onclick="'+action+'">'+glyph+'<span>'+title+'</span>'+n+'</button>'
 }
 const section=(label,items,extra='')=>'<div role="group" aria-label="'+label+'" class="navGroup '+extra+'"><small>'+label+'</small>'+items+'</div>'
 return item(0)+section('租赁管理',item(1)+item(2)+item(3))+
   section('财务管理',item(4)+item(5)+item('reports','报表与趋势','openReports()'))+
   section('辅助工具',item(6)+item('agents','中介通讯录','agents()'),'secondary')+
   '<div class="navFoot">'+item('prefs','设置与备份','settings()')+'</div>'
}
function sectionName(){
 return ['租务管理','租赁管理','租赁管理','租赁管理','财务管理','财务管理','辅助工具','财务管理','辅助工具'][page]
}
function render(){
 parkInspector()
 closeFilterMenu()
 const {leases,cash,bookings}=db,homes=db.homes.filter(x=>!x.archived),people=db.people.filter(x=>!x.archived),d=today()
 const pending=leases.filter(l=>!l.closed&&(l.utilities||l.deposit>l.held||l.next&&lead(l)!=='未到期'))
 $('date').textContent=d
 $('nav').innerHTML=navigation(pending.length)
 $('crumb').textContent=sectionName();$('title').textContent=names[page]
 $('workspace').classList.toggle('subpage',page>=7)
 if(page>=7){
   rows=[]
   for(const k of ['actions','stats','summary','tabs','count'])$(k).innerHTML=''
   $('tools').hidden=$('summary').hidden=$('tabs').hidden=true
   $('workspace').classList.toggle('overview',false)
   if(page===7)renderReports()
   else renderAgents()
   mountFilters($('list'))
   pane()
   return
 }
 const canPay=leases.some(openDebt),ready=homes.length&&people.length
 const next=!homes.length?'home':!people.length?'person':canPay?'pay':'lease'
 let type=page===0?next:types[page]
 if((type==='book'||type==='lease')&&!ready||type==='pay'&&!canPay)type=next
 $('actions').innerHTML=(page===0?button('本月收支 ↗','openReports(true)','quiet'):button(glyph('download')+'导出 Excel','excel()','quiet exportBtn'))+(homes.length&&[0,5].includes(page)?add('expense'):'')+(ready&&page===0?add('book')+(type==='pay'?add('lease'):''):'')+add(type,'primary')
 $('tools').hidden=page===0
 $('workspace').classList.toggle('overview',page===0)
 $('stats').innerHTML=''
 $('owner').innerHTML=option('','全部产权人')+[...new Set(db.homes.map(h=>h.owner).filter(Boolean))].map(c=>option(c,c)).join('')
 $('owner').value=st().owner||'';$('owner').hidden=page===2
 const filtered=st().ledgerCategory||st().q||st().city||st().owner||st().period||st().tab
 $('summary').innerHTML=(filtered?button('清除筛选 ×','clearAll()','quiet'):'')
 $('summary').hidden=page!==0&&!filtered
 $('city').innerHTML=option('','全部城市')+[...new Set(homes.map(h=>h.city))].map(c=>option(c,c)).join('')
 $('city').value=st().city;$('city').hidden=page===2
 const periods=[...new Set([...cash,...db.voids].map(x=>x.day.slice(0,7)).filter(Boolean))].sort().reverse()
 $('period').hidden=page!==5
 $('period').innerHTML=option('','全部月份')+periods.map(x=>option(x,x)).join('')
 $('period').value=st().period
 let tabs=[[],['全部','在租','空置','已归档','已预订','暂停'],['全部租客','已归档'],['全部','履行中','未起租','佣金待付','已退租','已作废','待结算'],['全部','逾期','已收齐','待收杂费','待补押金','今日到期','未来 7 天'],['全部','流入','流出','期初','支出','已撤销','退款'],['全部','待处理','已结束']][page]
 $('tabs').hidden=!page
 $('tabs').innerHTML=page===3?'<div class="filters12">'+[0,1,2,6].map(i=>button(tabs[i],"filter('tab',"+i+")",st().tab===i?'on':'')).join('')+'<select aria-label="更多合同筛选" onchange="filter(\'tab\',+this.value)"><option value="0">更多状态</option>'+[3,4,5].map(i=>'<option value="'+i+'" '+(st().tab===i?'selected':'')+'>'+tabs[i]+'</option>').join('')+'</select></div>':tabs.map((t,i)=>button(t,"filter('tab',"+i+")",st().tab===i?'on':'')).join('')
 let k=st().tab
 if(page===5){
   const grouped=(title,items)=>'<optgroup label="'+title+'">'+items.map(n=>'<option '+(st().ledgerCategory===n?'selected':'')+'>'+n+'</option>').join('')+'</optgroup>'
   $('tabs').innerHTML='<div class="filters12">'+[0,1,2,3,5].map(i=>button(tabs[i],"filter('tab',"+i+")",k===i?'on':'')).join('')+
     '<select aria-label="流水分类" onchange="filter(&quot;ledgerCategory&quot;,this.value)">'+option('','全部分类')+grouped('租赁收付',ledgerGroups.slice(0,6))+grouped('支出项目',categories)+'</select></div>'
 }
 if(page)mountFilters($('tools'))
 const columns=[['待办事项','房源','租客','相关日期','金额'],['房源','城市','类型','当前租客','状态'],['租客','联系方式','宠物','合同数'],['房源','租客','起租','到期','状态','总租金'],['房源','租客','下次应收日','该期待收','状态'],['收付日期','房源','交易对象','分类','来源','收付金额'],['收款日期','房源','租客','定金余额','状态']][page]
 const schedule=l=>[l.home.name,l.person.name,l.next?.due||'—',money(l.next?.left||0),[l.next?.paid?'部分收款':'',lead(l),l.deposit>l.held?'押金差 '+money(l.deposit-l.held):'',l.utilities?'杂费 '+money(l.utilities):''].filter(Boolean).join(' · ')]
 const list=[[],k===3?db.homes.filter(x=>x.archived):homes,k===1?db.people.filter(x=>x.archived):people,leases,leases,k===5?cashRows(db.voids):cashRows(cash),bookings][page]
 rows=page?[]:queue()
 for(const r of list){
   let cells
   if(st().owner&&(r.home||r).owner!==st().owner)continue
   if(page===1){
     const a=leases.find(l=>l.unit===r.id&&active(l))
     const status=homeState(r)
     if(page===1&&k&&status!==tabs[k])continue
     cells=[r.name,r.city,r.kind,a?.person.name||'—',status]
   }else if(page===2)cells=[r.name,r.contact||'—',r.pet||'—',leases.filter(l=>l.who===r.id).length]
   else if(page===3){
    if(k===5?!r.cancelled:r.cancelled||k===1&&!active(r)||k===2&&(r.start<=d||r.closed)||k===3&&!payable(r)||k===4&&!r.closed||k===6&&(!r.closed||r.settled))continue
    cells=[r.home.name,r.person.name,r.start,r.end,r.cancelled?'已作废':r.closed?lead(r):r.start>d?'待起租':r.end<d?'到期未退':'履行中',money(total(r.bills.map(b=>b.amount)))]
   }else if(page===5){
    if(st().period&&!r.day.startsWith(st().period))continue
    if(!ledgerMatch(r,k,st().ledgerCategory))continue
    cells=[r.day||'日期待补',r.home.name,r.person?.name||r.vendor||'—',r.category,r.origin,money(r.amount)]
   }else if(page===6){
    if(k===1&&r.used||k===2&&!r.used)continue
    cells=[r.day,r.home.name,r.person.name,money(r.balance),r.cancelled?'已结束':r.used?'已分配':'待处理']
   }else{
    if(r.closed)continue
    if(page===4&&(k===1&&lead(r)!=='已逾期'||k===2&&openDebt(r)||k===3&&!r.utilities||k===4&&r.held>=r.deposit||k>=5&&!rentWindow(r,k,d)))continue
    cells=schedule(r)
   }
   if(!matches({r,cells}))continue
   rows.push({r,cells,key:r.partKey})
 }
 if(page===4)rows.sort((a,b)=>(a.r.next?.due||'z').localeCompare(b.r.next?.due||'z'))
 if(page===5){
   const summary=totals(rows.map(x=>x.r))
   $('stats').innerHTML=[['流入',summary.incoming],['流出',summary.outgoing],['净现金流（含押金）',summary.net],['租金净收',summary.rent]].map(([title,v])=>'<div>'+title+'<strong>'+money(v)+'</strong></div>').join('')
   if(rows.some(x=>x.r.type==='opening'&&!x.r.day))$('stats').innerHTML+='<span>未填日期的期初款仅列明细，补全收款日后计入统计。</span>'
   if(k===5)$('stats').innerHTML='<span>撤销记录不计入流水</span>'
 }
 if(st().sort!=null&&st().sort<columns.length){
   const n=st().sort
   rows.sort((a,b)=>st().dir*compare(a.cells[n],b.cells[n]))
 }
 currentCols=columns
 const scroll=$('list').scrollTop
 if(!page){
   $('list').innerHTML=overview(homes,d)
   $('count').textContent='共 '+homes.length+' 套房源　·　'+(panel<0?'总览':headings[panel]+' · '+rows.length+' 项')
   pane();return
 }
 const displayCell=(c,j)=>{
   if(columns[j]!=='状态')return esc(c)
   const [status,...rest]=String(c).split(' · ')
   const tone=['已逾期','到期未退'].includes(status)?'late':['今日到期','即将到期','待结算','待处理'].includes(status)?'due':''
   return (tone?'<span class="flag '+tone+'">'+esc(status)+'</span>':esc(status))+rest.map(t=>' · '+esc(t)).join('')
 }
 const sortHeader=(c,n)=>{
   const selected=st().sort===n
   const order=selected?(st().dir>0?'ascending':'descending'):'none'
   const right=['总租金','该期待收','收付金额','定金余额'].includes(c)
   const mark=selected?(st().dir>0?'↑':'↓'):'↕'
   return '<th scope="col" aria-sort="'+order+'" class="'+(right?'amountHead':'')+'">'+button(c+'<span class="sortMark" aria-hidden="true">'+mark+'</span>','sortBy('+n+')','sortButton')+'</th>'
 }
 const actions=rows.map(rowButton),hasActions=actions.some(Boolean)
 $('list').innerHTML='<table class="'+(hasActions?'':'noActions ')+(page===3?'contracts':page===5?'records ledger':'records')+'"><thead><tr>'+columns.map(sortHeader).join('')+(hasActions?'<th>操作</th>':'')+'</tr></thead><tbody>'+rows.map(({r,cells,priority},i)=>'<tr class="dataRow" data-index="'+i+'" onclick="toggleRecord('+i+')">'+cells.map((c,j)=>'<td title="'+esc(c)+'" class="'+(j===0&&priority===0?'warn badge':String(c).startsWith('−¥')?'num warn':String(c).includes('已逾期')?'warn':String(c).startsWith('¥')?'num':'')+'">'+(j===0?'<button type="button" class="recordName" aria-expanded="false" aria-controls="pane" onclick="event.stopPropagation();toggleRecord('+i+')"><span class="rowPlus" aria-hidden="true"></span><span>'+displayCell(c,j)+'</span></button>':displayCell(c,j))+'</td>').join('')+(hasActions?'<td>'+actions[i]+'</td>':'')+'</tr>').join('')+'</tbody></table>'+(!rows.length?'<div class=empty><h2>'+(!homes.length?'建立第一套房源':!page&&!filtered?'待办已清空':'暂无匹配记录')+'</h2>'+(filtered?button('清除筛选','clearAll()'):!page&&leases.length?button('查看合同','go(3)'):add(type,'primary'))+'</div>':'')
 $('count').textContent='共 '+rows.length+' 条记录';pane();$('list').scrollTop=scroll
}
function clearAll(){Object.assign(st(),{q:'',city:'',owner:'',period:'',ledgerCategory:'',tab:0,selected:'',trail:[],receipt:'',sort:null});$('q').value='';render();$('list').scrollTop=0}
function uuid(){
 return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{
 const v=crypto.getRandomValues(new Uint8Array(1))[0]%16;return (c==='x'?v:(v&3)|8).toString(16)})
}
function edit(type,key='',index=0,part=''){
 $('modal').className=''
 draftBills=[]
 const modifying=type==='amend'
 if(modifying)type='lease'
 const renewal=!modifying&&type==='lease'&&db.leases.find(x=>x.id===key)
 const target=[...db.homes,...db.people].find(x=>x.id===key)
 const lease=db.leases.find(l=>l.id===key)
 const old=db.cash.find(x=>x.id===key)
 const formType=type==='profile'?target.type:type
 const full=['home','person','lease'].includes(formType)
 const units=db.homes.filter(x=>!x.archived).map(x=>[x.id,x.city+' · '+x.name])
 const day=today(),m=$('modal'),id=uuid()
 const mark=full?'<span class=req aria-hidden="true">＊</span>':''
 const input=(title,n,value='',kind='text',extra='required')=>'<label><span>'+title+(extra.includes('required')?mark:'')+'</span><input name="'+n+'" type="'+kind+'" value="'+value+'" maxlength="100" '+extra+'></label>'
 const amount=(t,n,v='0')=>input(t,n,v,'number','min="0" step="0.01"'+(type==='lease'&&n!=='amount'?'':' required'))
 const options=(t,n,a)=>'<label><span>'+t+(['unit','who'].includes(n)?mark:'')+'</span><select name="'+n+'"'+(full&&['unit','who'].includes(n)?' required':'')+'>'+a.map(x=>Array.isArray(x)?option(...x):option(x,x)).join('')+'</select></label>'
 const pair=(a,b)=>'<div class=pair>'+a+b+'</div>'
 let h=''
 if(full)h=editorFields({formType,key,input,amount,options,units,day})
 if(type==='book')h=pair(options('房源','unit',units),options('租客','who',db.people.filter(x=>!x.archived).map(x=>[x.id,x.name])))
 if(type==='expense'){
   if(lease)h=line('房源',lease.home.name)+line('中介',lease.agent)+line('约定佣金',money(lease.commission))+line('已付 / 当前应付',money(lease.agentPaid)+' / '+money(payable(lease)))+amount('本次实付（元）','amount',payable(lease)/100)
   else h=options('房源','unit',units)+pair(options('分类','category',categories),amount('实付金额（元）','amount',''))+input('收款方（选填）','vendor','','text','')
   if(!lease)h+='<p id=feeHelp hidden>此处是独立支出。如需冲减合同应付佣金，请到租赁合同中选择「登记已付佣金」。</p>'
   h+=pair(input('支付日','day',day,'date','required max="'+day+'"'),options('支付方式','method',['微信','支付宝','银行转账','现金','其他']))+input('备注（选填）','note','','text','')
 }
 if(type==='void')h=line('原交易',old.home.name+' · '+old.category)+line(old.day,money(old.amount))+'<p>只用于登记错误。原流水将移至「已撤销」，并重新计算余额，不会生成退款。</p>'+input('撤销原因','reason')
 if(type==='deletePerson')h=line('租客',target.name)+'<p>删除后不能从列表恢复，操作历史保留。要保留档案请改用归档。</p>'
 if(type==='deleteHome')h=line('房源',target.city+' · '+target.name)+'<p>删除后无法从列表恢复。若希望以后恢复，请改用归档。</p>'
 if(type==='archive')h=line('对象',target.name)+'<p>'+(target.archived?'恢复后可继续使用该档案。':'归档后从常用列表隐藏，保留历史，可从「已归档」恢复。有效合同、欠款、押金或未处理定金会阻止归档。')+'</p>'
 if(type==='adjust'){
   const b=lease.bills[index]
   h=line('第 '+(index+1)+' 期',b.from+' 至 '+b.end)+line('当前应收',money(b.amount))+line('已收金额',money(b.paid))+pair(input('应收日','due',b.due,'date'),amount('调整后应收总额','amount',b.amount/100))+input('调整原因','reason')
 }
 if(type==='book')h+=amount('定金（元）','amount','')
 if(type==='pay')h+=options('合同','lease',db.leases.filter(l=>key?l.id===key:openDebt(l)).map(l=>[l.id,l.home.name+' · '+l.person.name+' / '+l.start]))+pair(amount('本次租金','rent'),amount('补收押金','security'))
 if(['pay','book'].includes(type))h+=input('实际收款日','day',day,'date','required max="'+day+'"')
 if(type==='book'||type==='pay')h+=options('收款方式','method',['微信','支付宝','银行转账','现金','其他'])
 if(!full)h+=moreFields({type,formType,key,lease,day,amount,input,options,pair})
 const title=modifying?'修改合同':type==='profile'?(formType==='home'?'编辑房源':'编辑租客'):part?({late:'收取逾期租金',rent:'收取租金',security:'补收押金',utilPaid:'收取杂费'})[part]:renewal?'续签合同':type==='settle'?(lease.balance>0?'登记实际退款':'登记实际补收'):type==='expense'&&lease?'登记已付佣金':labels[type]
 const context=lease&&!['pay','lease'].includes(type)?'<p>'+esc(lease.home.name+' · '+lease.person.name+' / '+lease.start)+'</p>':''
 if(full)editScreen(title,h,modifying||type==='profile'?'保存修改':formType==='lease'?'确认签约':formType==='home'?'保存房源':'保存租客')
 else m.innerHTML='<form id=form><div class="flex between"><h2>'+title+'</h2>'+button('关闭 ×',"$('modal').close()",'')+'</div>'+context+h+'<div id=preview></div><div class=confirm><p id=err role=alert></p><button id=save class=primary>确认'+(type==='settle'?'已完成收付':type==='close'?'核算退租金额':title)+'</button></div></form>'
 const f=$('form'),el=n=>f.elements.namedItem(n),book=db.bookings.find(b=>b.id===key)
 if(type==='profile')for(const n of ['name','city','kind','contact','cats','dogs',...profileFields])if(el(n))el(n).value=target[n]??(['cats','dogs'].includes(n)?'0':el(n).value)
 if(formType==='person'&&target){
   el('foreign').defaultChecked=el('foreign').checked=target.identity!=='企业'&&!!(['护照','其他'].includes(target.documentType)||(!target.documentType&&target.country&&!['中国','中国大陆','中华人民共和国','CN'].includes(target.country)))
   if(!['护照','其他'].includes(target.documentType))el('documentType').value='护照'
   const both=+target.cats&&+target.dogs
   el('petKind').value=target.petKind??(both||target.otherPet?'其他请备注':+target.cats?'猫':+target.dogs?'狗':target.pet?'其他请备注':'')
   el('petCount').value=target.petCount??((+target.cats||0)+(+target.dogs||0)||'')
   if(target.petKind==null&&(both||target.otherPet||target.pet&&!+target.cats&&!+target.dogs))
     el('note').value=[target.note,target.pet,target.otherPet].filter(Boolean).join(' · ')
 }
 function reveal12(){
  const toggle=(on,names)=>names.forEach(n=>{let x=el(n);x.disabled=!on;x.closest('label').hidden=!on})
  if(formType==='person'){
    const company=el('identity').value==='企业',foreign=!company&&el('foreign').checked
    toggle(!company,['foreign'])
    toggle(foreign,['documentType'])
    if(foreign&&!el('documentType').value)el('documentType').value='护照'
    $('docLabel').textContent=company?'统一社会信用代码':foreign?'证件号':'身份证号码'
    const pets=el('pets12').checked
    $('petFields').hidden=!pets
    toggle(pets,['petKind','petCount'])
    el('petKind').required=pets
  }
  if(type==='lease'){
    const yes=el('broker12').value==='1',pct=el('mode').value==='percent',special=el('specialOn').value==='1'
    toggle(yes,['agent','agentContact','mode','fee','commissionPlan'])
    el('agent').required=yes
    if(yes)el('fee').step='0.01'
    toggle(special,['specialName']);el('specialName').required=special
    $('feeLabel').textContent=pct?'佣金比例（%）':'佣金总额（元）'
    $('commissionPreview').hidden=!yes
    $('commissionPreview').textContent=''
    if(yes){
      const monthly=el('basis').value==='month'||el('basis').value==='auto'&&+el('cycle').value
      try{
        const fee=fen(el('fee').value||'0'),base=fen(el('amount').value||'0')
        const sum=pct?Math.round(base*fee/10000):fee
        $('commissionPreview').textContent=pct&&!monthly?'非月租计价请选固定金额':pct&&fee>10000?'比例不能超过 100%':(pct?money(base)+' × '+fee/100+'% = ':'佣金总额 ')+money(sum)+(el('commissionPlan').value==='quarters'?' · 每收一笔租金应付 ¼，首笔 '+money(Math.round(sum/4)):' · 一次支付')
      }catch{$('commissionPreview').textContent='请核对租金和佣金'}
    }
  }
 }
 if(formType==='person')el('pets12').checked=!!el('petKind').value
 reveal12()
 f.addEventListener('change',reveal12)
 if(type==='charge')syncCharge(el,lease)
 if(el('unit')){
   if(book){el('unit').value=book.unit;el('who').value=book.who}
   if(db.people.some(p=>p.id===key))el('who').value=key
   if(db.homes.some(p=>p.id===key))el('unit').value=key
 }
 function syncBook(){
   let a=db.bookings.filter(b=>!b.used&&b.unit===el('unit').value&&b.who===el('who').value)
   el('book').innerHTML=option('','暂不抵扣')+a.map(b=>option(b.id,b.day+'　'+money(b.balance))).join('')
   el('book').closest('label').hidden=!a.length
   if(book&&a.includes(book))el('book').value=key
   else if(a.length===1)el('book').value=a[0].id
 }
 function payDefaults(){
   const l=db.leases.find(l=>l.id===el('lease').value)
   const due=total(l.bills.filter(b=>b.due<=today()).map(b=>b.left))
   const amounts={rent:due||l.next?.left||0,security:l.deposit-l.held,utilPaid:l.utilities}
   for(const [n,v] of Object.entries(amounts))el(n).value=part&&part!==n?0:v/100
   if(part==='late')el('rent').value=total(l.bills.filter(b=>b.due<today()).map(b=>b.left))/100
   el('surplus').value=0
 }
 if(type==='lease'){
   if(renewal){el('unit').value=renewal.unit;el('who').value=renewal.who}
   leaseDefaults(el,renewal)
   syncBook()
   if(modifying){
     check(lease&&!lease.closed&&!lease.cancelled,'已结束合同不能修改')
     for(const k of ['unit','who','start','end','cycle','basis','advance','remind','agent','agentContact','mode','commissionPlan','specialName','note','openDay'])
       if(lease[k]!=null)el(k).value=lease[k]
     for(const k of ['amount','deposit','discount','fee','openRent','openHeld','openUtility'])el(k).value=(lease[k]||0)/100
     el('day').value=lease.signedOn??lease.day
     el('broker12').value=lease.agent?'1':'0'
     el('specialOn').value=lease.specialName?'1':'0'
     for(const k of ['unit','who','book'])el(k).disabled=true
     el('book').closest('label').hidden=true
     fees.forEach((n,i)=>el('item'+i).checked=chargeItems(lease).includes(n))
     $('editHint').textContent='修改后将按原收款重新核算。房源、租客和已抵扣定金保持不变。'
   }else if(renewal?.specialName){el('specialOn').value='1';el('specialName').value=renewal.specialName}
   reveal12()
 }
 let manualEnd=modifying,termMonths=12
 if(type==='lease')f.querySelectorAll?.('[data-term]').forEach(btn=>btn.onclick=()=>{
   const start=el('start').value
   if(!start){$('err').textContent='请先选择起租日期';el('start').focus();return}
   termMonths=+btn.dataset.term;manualEnd=false;el('end').value=termEnd(start,termMonths)
   editingPage.dirty=true;preview()
 })
 if(type==='pay'){
   if(!el('lease').value){toast('当前没有未收租金或押金');return}
   if(key)el('lease').value=key
   payDefaults()
 }
 function read(){
   const e={id,v:1,type}
   for(let [n,v] of new FormData(f))e[n]=['rent','amount','deposit','security','discount','fee',...extraAmounts].includes(n)?fen(v||'0'):v.trim()
   if(formType==='person'){
     const company=e.identity==='企业',foreign=!company&&el('foreign').checked
     e.documentType=company?'统一社会信用代码':foreign?el('documentType').value:'身份证'
     e.country=company?(target?.country||''):foreign?(el('foreign').defaultChecked?target?.country||'':''):'中国'
     delete e.foreign
     e.pets12=el('pets12').checked?'1':'0'
     if(e.pets12!=='1')e.petKind=''
     if(!e.petKind)e.petCount=''
     e.pet=(e.petKind==='其他请备注'?'其他':e.petKind)+(e.petCount?' × '+e.petCount:'')
     e.cats=e.petKind==='猫'?e.petCount:'';e.dogs=e.petKind==='狗'?e.petCount:'';e.otherPet=''
   }
   if(type==='prefs')readBilling(e,el,true)
   if(type==='lease'){
     if(e.broker12!=='1')Object.assign(e,{agent:'',agentContact:'',mode:'fixed',fee:0,commissionPlan:'once'})
     e.signedOn=e.day||'';e.day=e.day||day
     e.billItems=fees.filter((n,i)=>el('item'+i).checked)
     fees.forEach((n,i)=>delete e['item'+i])
     e.policies=fees.map(n=>e.billItems.includes(n)?'房东代收':'租客自缴')
     if(e.specialOn!=='1')e.specialName=''
     else check(e.specialName&&!fees.includes(e.specialName)&&e.specialName!=='租金','请填写不重复的特殊费用名称')
     if(modifying)for(const k of ['raise','raiseType','raiseMonths'])if(lease[k]!=null)e[k]=lease[k]
     if(modifying)Object.assign(e,{unit:lease.unit,who:lease.who,book:lease.book,bookRent:lease.bookRent||0,bookHeld:lease.converted||0,target:key})
     if(!e.openRent&&!e.openHeld)e.openDay=''
     if(modifying&&lease.openDay&&(e.openRent||e.openHeld))check(e.openDay,'请保留期初到账日，避免已入账金额从报表消失')
     if(modifying&&!e.signedOn)e.day=lease.day
     if(modifying&&lease.agentPaid)check(e.agent===lease.agent,'已有佣金支出，改中介前请先核对并撤销原佣金记录')
   }
   if(type==='charge'){
     check(chargeItems(lease).includes(e.category),'该合同未勾选此费用')
     if(e.category==='水费')e.waterBasis=billingFor(lease.person).waterMode
     if(!e.quantity||!e.rate||el('quantity').disabled){delete e.quantity;delete e.rate}
   }
   if(['profile','archive','void','deleteHome','deletePerson'].includes(type))Object.assign(e,{target:key,day})
   if(type==='adjust')Object.assign(e,{lease:key,index,day})
   if(type==='expense'&&lease)Object.assign(e,{unit:lease.unit,lease:key,category:'中介费',vendor:lease.agent})
   extendEvent(e,key,day,el)
   if(modifying){
     if(Object.keys(lease.overrides||{}).length&&!Object.keys(e.overrides).length)e.overrides=lease.overrides
     if(lease.bills.some(b=>b.changes.length)||Object.keys(lease.overrides||{}).length)
       check(['start','end','amount','cycle','basis','advance','discount','raise','raiseMonths','raiseType'].every(n=>String(e[n]||0)===String(lease[n]||0)),'存在逐期调整，请从收租计划修改租金与日期')
   }
   return e
 }
 function preview(){
   if(type==='pay')$('save').textContent='确认收款'
   $('preview').innerHTML='';$('err').textContent=''
   try{
     if(type==='lease'){
       f.querySelectorAll?.('[data-term]').forEach(btn=>btn.setAttribute('aria-pressed',String(!manualEnd&&+btn.dataset.term===termMonths)))
       $('estimate').textContent=''
       const basis=el('basis').value
       $('price').textContent=({month:'月租金',year:'年租金',day:'日租金',fixed:'整期总价'})[basis]||(+el('cycle').value?'月租金':'整期总价')
     }
     if(type==='lease'&&!el('amount').value)return
     const e=read()
     if(type==='lease'){
       $('preview').innerHTML=previewLease(e)
     }
     if(type==='pay')$('save').textContent='确认收款　'+money(e.security+e.rent+e.utilPaid+e.surplus)
     if(type==='pay')$('preview').innerHTML=line('实际收款',money(e.security+e.rent+e.utilPaid+e.surplus))+'<p>租金按账期从早到晚抵扣。超额部分请单列留抵。</p>'
     if(type==='close')$('preview').innerHTML=closePreview(lease,e)
   }catch(error){if(['lease','close'].includes(type))$('err').textContent=error.message}
 }
 f.oninput=e=>{
   if(full){editingPage.dirty=true;reveal12()}
   if(type==='charge')syncCharge(el,lease,e.target.name)
   if(type==='expense'&&!lease&&el('category').value==='中介费')$('feeHelp').hidden=false
   else if(type==='expense'&&!lease)$('feeHelp').hidden=true
   if(type==='lease'&&e.target.name==='agent'){
      const match=db.leases.slice().reverse().find(l=>l.agent&&l.agent===e.target.value)
      if(match)el('agentContact').value=match.agentContact||''
   }
   if(type==='lease'&&e.target.name==='unit'){leaseDefaults(el);reveal12()}
   if(type==='lease'&&e.target.name==='cycle'&&el('basis').value==='auto')preview()
   if(type==='close'&&e.target.name==='day'&&e.target.value)el('earned').value=earned(lease,e.target.value)/100
   if(type==='lease'&&e.target.name==='end')manualEnd=true
   if(e.target.name==='start'&&e.target.value&&!manualEnd)el('end').value=termEnd(e.target.value,termMonths)
   if(type==='lease'&&['unit','who'].includes(e.target.name)){syncBook();if(e.target.name==='who'){const p=db.people.find(p=>p.id===el('who').value);fees.forEach((n,i)=>el('item'+i).checked=(p?.billing?.items??db.prefs.billing?.items??[]).includes(n))}};if(e.target.name==='lease')payDefaults();preview()}
 preview()
 if(full)f.querySelector?.('input,select')?.focus({preventScroll:true})
 else{if(!m.open)m.showModal();m.scrollTop=0}
 f.duplicate=null
 f.onsubmit=async ev=>{
   ev.preventDefault();if(busy)return
   busy=true;$('save').disabled=true
   try{
    const e=read();if(modifying)e.type='amend'
    const pdf=formType==='lease'&&$('leasePDF')?.files?.[0]
    if(pdf){
      check(pdf.size>0&&/\.pdf$/i.test(pdf.name),'请选择有效的合同 PDF')
      check(pdf.size<=(nativeApp?8:1)*1048576,'合同文件超过大小限制')
      e.pdf12={name:pdf.name,content:base64(new Uint8Array(await pdf.arrayBuffer()))}
    }
    const next=replay([...events,e])
    checkTransaction(e,next)
    if(!confirmSimilar(e,next,f))return
    const data=await commitRecord(e)
    apply(data);if(full)endEditor();else m.close()
    afterSave(e)
    if(type==='adjust'&&$('planSheet').open)openPlan(key,index)
   }catch(error){$('err').textContent=error.name==='QuotaExceededError'?'浏览器空间不足，未保存。请先导出备份或移除本次选择的附件。':error.message||String(error)}
   finally{busy=false;if($('save'))$('save').disabled=false}
 }
}
let timer
function toast(s){$('toast').textContent=s;clearTimeout(timer);timer=setTimeout(()=>$('toast').textContent='',2200)}
$('period').onchange=e=>filter('period',e.target.value)
$('q').oninput=e=>filter('q',e.target.value);$('city').onchange=e=>filter('city',e.target.value)
document.onkeydown=e=>{
 if(e.isComposing||busy)return
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();findAll();return}
 if($('planSheet').open||$('modal').open||$('discard').open||e.metaKey||e.ctrlKey)return
 if(editingPage){if(e.key==='Escape'){e.preventDefault();leaveEditor()}return}
 if(e.key==='Escape'){stepBack();if(!document.activeElement?.classList?.contains('recordName'))document.activeElement?.blur();return}
 if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return
 if(page&&e.key==='Enter'&&!['BUTTON','SUMMARY'].includes(e.target.tagName)&&st().trail?.length){
   const item=record(st().trail.at(-1).id)
   if(item&&!item.archived&&['home','person'].includes(item.type)){e.preventDefault();edit('profile',item.id)}
   else if(item?.type==='lease'&&!item.closed&&!item.cancelled){e.preventDefault();edit('amend',item.id)}
   return
 }
 if(page>=7)return
 if(page&&e.key==='/'){e.preventDefault();$('q').focus()}
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault();let i=rows.findIndex(x=>rowKey(x)===st().selected)
   selectRow(Math.max(0,Math.min(rows.length-1,i+(e.key==='ArrowDown'?1:-1))))
   document.querySelector(page?'tr.selected':'.notice.selected')?.scrollIntoView({block:'nearest'})
   if(e.target.classList?.contains('recordName'))document.querySelector('tr.selected .recordName')?.focus({preventScroll:true})
 }
}
async function start(){
 try{apply(await call({}));go(0);onReady()}
 catch(e){$('status').textContent='无法加载';$('list').textContent='请通过 UNIT.app 打开。'+String(e)}
}

function rentWindow(l,k,d){
 const due=l.next?.due
 return !l.closed&&!!due&&(k===5?due===d:due>d&&due<=plus(d,7))
}
function openingCorrection(id,date){
 const current=db.leases.find(l=>l.id===id)
 check(current&&!current.closed&&!current.openDay&&(current.openRent||current.openHeld),'请刷新后核对期初记录')
 check(/^\d{4}-\d{2}-\d{2}$/.test(date)&&iso(new Date(date))===date&&date<=today(),'请填写实际收款日，不能晚于今天')
 const e={...events.slice().reverse().find(x=>x.type==='lease'&&x.id===id||x.type==='amend'&&x.target===id),id:uuid(),type:'amend',target:id,openDay:date}
 delete e.pdf12
 return e
}
function dateOpening(id){
 const l=record(id)
 popup('补填期初收款日',line('房源',l.home.name)+line('租客',l.person.name)+line('期初租金',money(l.openRent||0))+line('期初押金',money(l.openHeld||0))+
 '<p>这份合同的期初租金和押金共用同一收款日。保存后计入当月统计，不会新增收款。</p><label>实际收款日<input type=date id=openDate max="'+today()+'" required></label>'+button('保存日期','','primary'))
 $('openDate').focus()
 async function submit(){
   if(busy)return
   busy=true
   try{
     const e=openingCorrection(id,$('openDate').value)
     checkTransaction(e,replay([...events,e]))
     apply(await commitRecord(e))
     $('modal').close();render();toast('已补填期初收款日')
   }catch(err){$('err').textContent=err.message}finally{busy=false}
 }
 $('modal').querySelector('button.primary').onclick=submit
}
function repeatExpense(id){
 const row=db.cash.find(x=>x.id===id&&x.type==='expense'&&!x.lease&&x.category!=='中介费'&&!x.home.archived)
 if(!row)return
 edit('expense',row.home.id)
 const fields=$('form').elements
 for(const key of ['category','vendor','method'])if(row[key])fields.namedItem(key).value=row[key]
 $('preview').innerHTML='<p>沿用房源、分类、收款方和支付方式。请核对新支出的日期和金额。</p>'
 fields.namedItem('amount').focus()
}
function quickChoices(){
 const available=db.homes.some(x=>!x.archived),ready=available&&db.people.some(x=>!x.archived)
 const actions=['home','person',...(ready?['lease','book']:[]),...(db.leases.some(openDebt)?['pay']:[]),...(available?['expense']:[])]
 return actions.map(type=>({kind:'快捷',title:labels[type],hint:'',run:()=>edit(type)}))
}
function recentChoices(){
 const results=[],seen=new Set()
 for(let i=events.length-1;i>=0&&results.length<5;i--){
   const e=events[i],id=e.lease||e.target||e.id
   if(seen.has(id))continue
   seen.add(id)
   const r=record(id)
   if(!r||r.archived||r.cancelled||r.voidDay)continue
   if(r.type==='home'||r.type==='person')results.push({kind:'最近',id,title:r.name,hint:r.type==='home'?'房源 · '+r.city:'租客'})
   else if(r.type==='lease')results.push({kind:'最近',id,title:r.home.name+' · '+r.person.name,hint:'合同 · '+r.start+' 至 '+r.end})
   else if(r.home)results.push({kind:'最近',id,title:r.home.name+' · '+r.category,hint:r.day+' · '+money(r.amount)})
 }
 return results
}
function lookup(q){
 const result=[]
 const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[\s-]/g,'')
 const words=q.trim().split(/\s+/).map(norm).filter(Boolean)
 if(!words.length)return []
 function add(kind,id,title,hint,extra='',old=false){
   const data=norm(title+' '+hint+' '+extra)
   if(words.every(w=>data.includes(w)))result.push({kind,id,title,hint,score:(old?5:0)+(norm(title).includes(words[0])?0:2)})
 }
 for(const h of db.homes)add('房源',h.id,h.name,[h.city,h.kind,h.archived?'已归档':''].filter(Boolean).join(' · '),h.address,h.archived)
 for(const p of db.people)add('租客',p.id,p.name,p.archived?'已归档':p.contact||'租客档案',p.wechat,p.archived)
 for(const l of db.leases){
   const title=l.home.name+' · '+l.person.name
   const hint=l.start+' 至 '+l.end+(l.closed?' · 已结束':'')
   add('合同',l.id,title,hint,l.home.city,l.closed)
   if(l.agent)add('中介',l.id,l.agent,title+' · '+hint,l.agentContact,l.closed)
 }
 for(const r of db.cash)add('流水',r.id,r.category+' · '+money(r.amount),[r.day||'日期待补',r.home.name,r.person?.name||r.vendor].filter(Boolean).join(' · '),r.note,true)
 return result.sort((a,b)=>a.score-b.score)
}
function findAll(){
 if(!db||editingPage||document.querySelector('dialog[open]')||document.body.classList.contains('locked'))return
 popup('全局搜索','<input id="finder" type="search" placeholder="搜索记录或操作，如「签约」「收款」" aria-label="全局搜索"><div id="hits"></div>')
 const input=$('finder'),hits=$('hits')
 let index=0
 function select(i){
   const choices=hits.querySelectorAll('button')
   if(!choices.length)return
   index=(i+choices.length)%choices.length
   choices.forEach((b,k)=>b.classList.toggle('chosen',k===index))
   choices[index].scrollIntoView({block:'nearest'})
 }
 input.oninput=()=>{
   const q=input.value.trim()
   const found=q?[...lookup(q),...quickChoices().filter(r=>r.title.includes(q))]:[...recentChoices(),...quickChoices()]
   hits.innerHTML=found.length?'':'<p>'+(input.value.trim()?'没有匹配记录':'试试房号、电话或姓名。用 ↑ ↓ 选择，回车打开。')+'</p>'
   found.forEach((r,i)=>{
     const b=document.createElement('button')
     b.type='button'
     b.innerHTML='<small>'+r.kind+'</small><span>'+esc(r.title)+'<small>'+esc(r.hint)+'</small></span>'+glyph('arrow')
     b.onclick=()=>{$('modal').close();if(r.run)r.run();else follow(r.id)}
     hits.appendChild(b)
   })
   select(0)
 }
 input.onkeydown=e=>{
   if(e.isComposing)return
   if(['ArrowDown','ArrowUp','Enter'].includes(e.key)){
     e.preventDefault()
     e.stopPropagation()
     if(e.key==='Enter')hits.querySelector('.chosen')?.click()
     else select(index+(e.key==='ArrowDown'?1:-1))
   }
 }
 input.oninput();input.focus()
}

// Enhance filter selects only on desktop. Preserve the original change handlers.
var filterPopup
function closeFilterMenu(restore=false){
 if(!filterPopup)return
 const {menu,trigger,controller}=filterPopup
 filterPopup=null
 controller.abort()
 menu.remove()
 trigger.setAttribute('aria-expanded','false')
 if(restore)trigger.focus({preventScroll:true})
}
function mountFilters(root){
 if(!root.querySelectorAll||!document.createElement)return
 root.querySelectorAll('.filterTrigger').forEach(b=>b.remove())
 root.querySelectorAll('select').forEach((select,i)=>{
   select.classList.remove('filterNative')
   if(select.hidden||!select.options.length)return
   const trigger=document.createElement('button')
   trigger.type='button'
   trigger.className='filterTrigger'
   trigger.dataset.slot=i
   const label=select.getAttribute('aria-label')||'筛选'
   function sync(){
     const title=select.selectedOptions[0]?.textContent||label
     trigger.textContent=title
     trigger.title=title
     trigger.setAttribute('aria-label',label+' · '+title)
     trigger.classList.toggle('applied',select.selectedIndex>0)
   }
   sync()
   trigger.setAttribute('aria-haspopup','menu')
   trigger.setAttribute('aria-expanded','false')
   trigger.onclick=()=>filterPopup?.trigger===trigger?closeFilterMenu(true):showFilterMenu(select,trigger,root,sync)
   trigger.onkeydown=e=>{
     if(!['ArrowDown','ArrowUp'].includes(e.key))return
     e.preventDefault();e.stopPropagation()
     showFilterMenu(select,trigger,root,sync,e.key==='ArrowUp')
   }
   select.after(trigger)
   select.classList.add('filterNative')
 })
}
function showFilterMenu(select,trigger,root,sync,last=false){
 closeFilterMenu()
 const menu=document.createElement('div')
 menu.className='filterMenu'
 menu.setAttribute('role','menu')
 menu.setAttribute('aria-label',select.getAttribute('aria-label')||'筛选')
 const items=[]
 let group=null
 for(const option of select.options){
   if(option.disabled||option.hidden||option.parentElement.disabled)continue
   if(option.parentElement.tagName==='OPTGROUP'&&group!==option.parentElement){
     group=option.parentElement
     const heading=document.createElement('small')
     heading.textContent=group.label
     menu.append(heading)
   }
   const item=document.createElement('button')
   item.type='button';item.tabIndex=-1
   item.setAttribute('role','menuitemradio')
   item.setAttribute('aria-checked',String(option.selected))
   item.textContent=option.textContent
   item.onclick=()=>{
     closeFilterMenu()
     select.selectedIndex=option.index
     sync()
     select.dispatchEvent(new Event('change',{bubbles:true}))
     root.querySelector('.filterTrigger[data-slot="'+trigger.dataset.slot+'"]')?.focus({preventScroll:true})
   }
   items.push(item);menu.append(item)
 }
 if(!items.length)return
 document.body.append(menu)
 trigger.setAttribute('aria-expanded','true')
 const rect=trigger.getBoundingClientRect(),below=innerHeight-rect.bottom-12,above=rect.top-12
 const up=below<230&&above>below
 menu.style.minWidth=rect.width+'px'
 menu.style.maxHeight=Math.min(380,up?above:below)+'px'
 menu.style.left=Math.max(8,Math.min(rect.left,innerWidth-menu.offsetWidth-10))+'px'
 menu.style[up?'bottom':'top']=(up?innerHeight-rect.top:rect.bottom)+5+'px'
 const controller=new AbortController(),opts={capture:true,signal:controller.signal}
 filterPopup={menu,trigger,controller}
 const outside=e=>{if(!menu.contains(e.target)&&!trigger.contains(e.target))closeFilterMenu()}
 document.addEventListener('pointerdown',outside,opts)
 document.addEventListener('focusin',outside,opts)
 document.addEventListener('scroll',e=>{if(!menu.contains(e.target))closeFilterMenu()},opts)
 window.addEventListener('resize',()=>closeFilterMenu(),opts)
 function focusItem(item){
   item.focus({preventScroll:true})
   item.scrollIntoView({block:'nearest'})
 }
 menu.onkeydown=e=>{
   if(e.key==='Tab'){closeFilterMenu(true);return}
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){closeFilterMenu();return}
   e.stopPropagation()
   if(e.key==='Escape'){e.preventDefault();closeFilterMenu(true);return}
   const i=items.indexOf(document.activeElement)
   const next={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:items.length-1}[e.key]
   if(next!==undefined){e.preventDefault();focusItem(items[(next+items.length)%items.length])}
 }
 focusItem(last?items.at(-1):items.find(b=>b.getAttribute('aria-checked')==='true')||items[0])
}
