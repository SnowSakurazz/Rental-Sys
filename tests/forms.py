"""Exercise the form handlers with a minimal DOM substitute on macOS."""
from pathlib import Path
import subprocess,re
js='\n'.join(re.findall('<script>(.*?)</script>',Path('build/UNIT-Browser.html').read_text(),re.S))
stub=r"""
const store={}, localStorage={getItem:k=>store[k],setItem:(k,v)=>store[k]=v}
const crypto={getRandomValues:arr=>[Math.random()*255|0]}
const fields={},nodes={}
function node(id){
 if(!nodes[id]) nodes[id]={
 classList:{toggle(){},contains(){return false}},showModal(){this.open=true},close(){this.open=false},
 files:[],parentElement:{},children:[],firstElementChild:{setAttribute(){}},focus(){},querySelector:id==="modal"?()=>node("button"):id==="actions"||id==="analysis"?()=>node("child"):undefined,querySelectorAll:id==="analysis"?()=>[]:undefined,addEventListener(){},value:'',elements:{namedItem:k=>fields[k]||null},scrollTop:0,
 set innerHTML(x){
 this.html=x
 if(id==='shares')for(const m of x.matchAll(/id="(s[pf]\d+)"([^>]*)/g))node(m[1]).value=(m[2].match(/value="([^"]*)"/)||['',''])[1]
 if(id==='modal'){node('urExtra').hidden=true;node('ucBody').active=false}
 if((id==='modal'||id==='editor')&&x){
 x=x.replace('<input type="hidden" name="category"','<input name="category"')
 Object.keys(fields).forEach(k=>delete fields[k])
 for(const m of x.matchAll(/<(input|select) name="([^"]+)"[^>]*>(?:([\s\S]*?)<\/select>)?/g)){
   fields[m[2]]={id:"",addEventListener(){},closest:()=>({}),name:m[2],checked:m[0].includes(" checked"),value:(m[0].match(/value="([^"]*)"/)||['',''])[1]}
 }
 }
 }}
 return nodes[id]
}
const listeners={}
const document={getElementById:node,querySelectorAll:()=>[],body:{classList:{contains:()=>false}},addEventListener:(k,f)=>{const old=listeners[k];listeners[k]=e=>{old?.(e);f(e)}}}
function Event(name){this.type=name}
function FormData(){return Object.entries(fields).map(([k,v])=>[k,String(v.value)])}
const matchMedia=()=>({matches:true}),setTimeout=()=>{},clearTimeout=()=>{}
"""
stub=stub.replace('for(const m of x.matchAll(/<(input|select) name="([^"]+)"[^>]*>(?:([\\s\\S]*?)<\\/select>)?/g))','for(const m of x.matchAll(/<(input|select) name="([^"]+)"[^>]*>(?:<option[^>]*>)?/g))')
test="""
function fill(t,x,key="",idx=0){
 edit(t,key,idx)
 for(const [k,v] of Object.entries(x)){fields[k].value=v;if(k.startsWith('item')||k==='pets12')fields[k].checked=v==='1'||v==='on';$('form').oninput({target:fields[k]})}
 $('form').onsubmit({preventDefault(){}})
 check(!editingPage&&!$('modal').open,t+' '+$('err').textContent)
}
go(0)
check($('list').html.includes('--paid:0%')&&$('list').html.includes('<b>—</b>'),'no scheduled rent has no percentage')
check(!rows.length&&$('list').html.includes('monthDays')&&$('list').html.includes('先添加第一套房源')&&!$('list').html.includes('NaN'),'empty overview with calendar')
check($('actions').html.includes('新增房源')&&$('actions').html.includes('本月收支'),'overview secondary actions')
go(1)
edit('home')
check(editingPage&&!$('modal').open&&!$('editor').html.includes('<details>'),'dedicated editor')
check(($('editor').html.match(/class=req/g)||[]).length===2&&!fields.policy0&&fields.address&&fields.manager,'home fields')
leaveEditor()
check(!editingPage&&page===1,'return')
fill('home',{name:'海景 1201',city:'示例市'})
fill('person',{name:'Alex',contact:'wx'})
check(db.people[0].documentType==='身份证'&&db.people[0].country==='中国','default ID')
edit('profile',db.people[0].id)
check(!fields.wechat&&!fields.country&&fields.documentType.disabled&&$('docLabel').textContent==='身份证号码','ID fields')
fields.foreign.checked=true
$('form').oninput({target:fields.foreign})
check(!fields.documentType.disabled&&$('docLabel').textContent==='证件号','passport fields')
fields.documentType.value='护照'
fields.documentNo.value='QA123'
$('form').onsubmit({preventDefault(){}})
check(db.people[0].documentType==='护照'&&db.people[0].documentNo==='QA123','foreign saved')
edit('profile',db.people[0].id)
check(fields.foreign.checked&&!fields.documentType.disabled,'foreign reload')
fields.identity.value='企业'
$('form').oninput({target:fields.identity})
check(fields.foreign.disabled&&fields.documentType.disabled&&$('docLabel').textContent==='统一社会信用代码','company fields')
fields.identity.value='个人'
fields.foreign.checked=false
fields.documentNo.value=''
$('form').oninput({target:fields.foreign})
$('form').onsubmit({preventDefault(){}})
check(db.people[0].documentType==='身份证','return to domestic')
fill('book',{amount:'3000',day:'2026-11-25'})
fill('lease',{start:'2026-12-14',end:'2027-12-13',day:'2026-12-14',amount:'4000',deposit:'5000',book:db.bookings[0].id})
fill('pay',{day:'2026-12-14',rent:'6000'})
apply(call({}))
check(db.leases[0].held===500000&&db.leases[0].next.left===600000,'lease')
for(let i=0;i<7;i++){go(i);check(!$('list').html.includes('详情 ›'),'redundant detail action');if(rows.length)selectRow(0)}
go(5);check(st().period==='本月','current month default');clearAll();check(rows.length===3,'cash')
filter('period','2026-12')
check(rows.length===2,'month')
filter('ledgerCategory','租金')
check(rows.length===1&&rows[0].r.amount===600000,'rent slice')
filter('ledgerCategory','押金')
check(rows.length===1&&rows[0].r.amount===200000,'deposit slice')
clearAll()
const first=db.homes[0].id
fill('expense',{amount:'100.50',category:'水电燃气',vendor:'测试公司',day:'2026-12-14'},first)
go(5);filter('tab',2);selectRow(0)
check(rows.length===1&&totals(db.cash).net===1089950,'expense')
fill('void',{reason:'金额有误'},rows[0].r.id)
filter('tab',5);selectRow(0);check(db.voids.length===1&&totals(db.cash).net===1100000,'void')
go(3);selectRow(0)
check($('list').html.includes('class="contracts"')&&$('pane').html.includes('收租计划')&&!$('pane').html.includes('>账期<'),'lease layout')
openPlan(db.leases[0].id)
check($('planSheet').open&&$('planSheet').html.includes('已分配')&&$('planSheet').html.includes('6,000.00'),'payment allocation')
const preAdjustment=db.cash.length
fill('adjust',{due:'2026-12-19',amount:'8000',reason:'免一个月'},db.leases[0].id)
check(db.leases[0].next.left===200000,'adjust')
check($('planSheet').html.includes('免一个月')&&$('planSheet').html.includes('第 1 期已更新')&&db.cash.length===preAdjustment,'adjustment refresh and history')
$('planSheet').close()
check(billState({amount:0,left:0},today(),false)[0]==='免租','free')
check(billState({amount:200,left:30,paid:170,due:plus(today(),-1)},today(),false)[0].includes('逾期'),'partial late')
check(billState({amount:200,left:200,due:today()},today(),false)[0]==='今日到期','today')
check(billState({amount:200,left:0},today(),false)[0]==='已收齐','paid')

fill('profile',{name:'新名称',city:'测试'},first)
check(db.cash[0].home.name==='新名称','profile')
fill('person',{name:'示例',contact:'123'})
const second=db.people[1].id
fill('archive',{},second)
check(db.people[1].archived,'archive')
fill('archive',{},second)
check(!db.people[1].archived,'restore')
fill('lease',{amount:'4000',day:'2026-12-14',start:'2028-01-01',end:'2028-12-31',deposit:'5000',book:'',broker12:'1',agent:'张',fee:'50',mode:'percent',discount:'4000'})
fill('expense',{day:'2026-12-14'},db.leases[1].id)
check(db.leases[1].commissionPaid&&db.leases[1].next.left===800000,'commission')
apply(call({}))
for(let i=0;i<7;i++){go(i);clearAll();for(let j=0;j<rows.length;j++)selectRow(j)}
const initial=db.leases[0].id
apply(commitRecord({id:uuid(),type:'charge',v:1,category:'电费',amount:20000,day:'2026-12-14',lease:initial}))
fill('pay',{rent:'2000',surplus:'30',security:'0',day:'2026-12-14'},initial)
fill('credit',{amount:'10'},initial)
fill('refund',{amount:'20',source:'credit',reason:'多缴',day:'2026-12-14'},initial)
check(!db.leases[0].credit&&!db.leases[0].utilities,'credit clear')
fill('close',{day:'2026-12-14',earned:'8010',utility:'200',damage:'0',returnMeter:'0'},initial)
check(db.leases[0].balance===480000,'checkout preview')
openPlan(initial)
check(!$('planSheet').html.includes("edit('adjust'")&&$('planSheet').html.includes('已退租'),'closed schedule')
$('planSheet').close()
fill('settle',{day:'2026-12-14'},initial)
check(db.leases[0].settled&&db.leases[0].held===0,'refund posted')
fill('lease',{amount:'8000',deposit:'0',day:'2026-12-14',start:'2026-12-15',end:'2027-01-31',basis:'fixed',cycle:'0',book:''},initial)
fill('prefs',{advance:'7',remind:'5'})
check(db.prefs.advance==='7','default')
for(let i=0;i<21;i++)fill('home',{name:'Unit '+i,city:'City '+(i%2)})
go(1);clearAll();check(rows.length===22,'22 homes')
filter('city','City 0');sortBy(0);selectRow(1);const selected=st().selected
check(rowButton(rows[1],1).includes('编辑')&&!$('pane').html.includes('编辑'),'single home edit entry')
$('list').scrollTop=95
edit('profile',selected)
const originalName=fields.name.value
fields.name.value='放弃这次修改'
$('form').oninput({target:fields.name})
leaveEditor()
check($('discard').open&&editingPage,'unsaved guard')
$('abandon').onclick()
check(!editingPage&&record(selected).name===originalName&&$('list').scrollTop===95&&st().city==='City 0','discard and restore')
fill('profile',{name:'更新后的房源',manager:'测试物业'},selected)
edit('profile',selected)
check(fields.manager.value==='测试物业'&&fields.name.value==='更新后的房源'&&!$('editor').html.includes('水电与杂费'),'edit values')
leaveEditor()
go(2)
check(rowButton(rows[0],0).includes('编辑'),'tenant edit')
edit('profile',rows[0].r.id)
check(!fields.waterRate&&!fields.feeCycle&&!fields.inheritItems&&!fields.item0&&!fields.specialName&&editingPage&&fields.petKind&&fields.documentNo&&!$('editor').html.includes('<details>'),'tenant page')
leaveEditor()
go(0);go(1);check(rows.length===11&&st().selected===selected,'state')
go(5);clearAll();filter('tab',2)
check(rows.every(x=>x.r.amount<0),'negative ledger')
settings();$('modal').close();agents();check(page===8&&!$('modal').open,'agents page');openReports();check(page===7&&!$('modal').open,'reports page')
go(1);clearAll()
fill('home',{name:'临时车位',city:'三亚',kind:'车库'})
const garage=db.homes.at(-1)
check(garage.kind==='车库','garage')
check($('pane').html.includes('资料附件')&&!$('pane').html.includes('>资料<')&&$('pane').html.indexOf('资料附件')<$('pane').html.indexOf('相关合同'),'combined home overview')
check($('pane').html.includes('relatedLeases')&&!$('pane').html.includes('tenantFacts'),'home contract group')
const homeUi=$('pane').html+rowButton(rows.find(x=>x.r.id===garage.id))
check(homeUi.includes('profileActions')&&homeUi.includes('archiveAction')&&homeUi.includes('uploadAction')&&!homeUi.includes('租赁情况'),'explicit actions')
check(homeUi.includes("attach('"+garage.id+"')")&&homeUi.includes("edit('archive','"+garage.id+"')"),'home action targets')
check($('list').html.includes('sortButton')&&$('list').html.includes('recordName'),'list cues')
sortBy(0);check($('list').html.includes('aria-sort="ascending"'),'ascending')
sortBy(0);check($('list').html.includes('aria-sort="descending"'),'descending')
st().sort=null
edit('profile',garage.id)
check(!fields.unitNo&&!fields.building&&!fields.floor,'home address')
leaveEditor()
fill('deleteHome',{},garage.id)
apply(call({}))
check(!record(garage.id),'delete empty home')
let blocked=false
try{replay([...events,{id:uuid(),v:1,type:'deleteHome',target:first}])}catch(e){blocked=e.message.includes('不能删除')}
check(blocked,'linked home')
go(2);edit('person')
check(($('editor').html.match(/class=req/g)||[]).length===1,'name only')
check(!$('editor').html.includes('editGroup')&&fields.note&&$('petFields').hidden&&fields.petKind.disabled,'flat tenant form')
fields.pets12.checked=true
$('form').oninput({target:fields.pets12})
check(!$('petFields').hidden&&fields.petKind.required&&!fields.petCount.disabled&&fields.documentType.disabled,'pet controls')
editingPage.dirty=false
leaveEditor()
fill('person',{name:'姓名测试'})
const tid=db.people.at(-1).id
check(!record(tid).contact&&utilityDefaults().slice(2).every(x=>x.payer==='不涉及'),'defaults')
fill('prefs',{remind:'7'})
fill('profile',{pets12:'1',petKind:'猫',petCount:'2'},tid)
check(record(tid).pet==='猫 × 2'&&db.prefs.remind==='7','edited billing')
edit('profile',tid)
check(fields.pets12.checked&&!$('petFields').hidden&&fields.petCount.value==='2','pet restored')
fields.pets12.checked=false
fields.note.value='保留备注'
$('form').oninput({target:fields.pets12})
check($('petFields').hidden&&!fields.petKind.required&&fields.petCount.disabled,'pet controls disabled')
$('form').onsubmit({preventDefault(){}})
check(!record(tid).pet&&!record(tid).petCount&&record(tid).note==='保留备注','pet removed, note kept')
const lid=db.leases.at(-1).id
apply(commitRecord({id:uuid(),type:'charge',v:1,category:'水费',amount:1063,day:today(),lease:lid}))
check(record(lid).utilities===1063,'legacy charge retained')
edit('profile',record(lid).who)
fields.name.value='测试改名'
$('form').oninput({target:fields.name})
$('form').onsubmit({preventDefault(){}})
check(debtRows(record(lid))[0].name==='水费'&&record(lid).utilities===1063,'preserve debts')
go(1)
fill('home',{name:'分期房源',city:'示例'})
const newHome=db.homes.at(-1).id
fill('person',{name:'分期租客'})
const tp=db.people.at(-1).id
fill('lease',{unit:newHome,who:tp,amount:'3000',cycle:'3',deposit:'3000',openHeld:'3000',openRent:'9000',openDay:'2026-12-14',broker12:'1',agent:'J',mode:'percent',fee:'50',commissionPlan:'quarters'})
const testId=db.leases.at(-1).id
check(payable(record(testId))===37500&&utilityFor(record(testId)).fees[6].payer==='不涉及','lease fee links')
check(db.cash.filter(c=>c.lease===testId).length===2,'opening entries')
fill('amend',{note:'改动',openRent:'8000'},testId)
check(record(testId).note==='改动'&&record(testId).rent===800000&&db.cash.filter(c=>c.lease===testId).length===2,'amend')
check(record(testId).commission===150000&&utilityFor(record(testId)).fees[6].payer==='不涉及','retained terms')
fill('expense',{amount:'375',day:'2026-12-15'},testId)
check(!payable(record(testId))&&record(testId).agentPaid===37500,'expense linked')
check(!fileKinds(tp).includes('合同')&&fileKinds(testId).includes('合同'),'document ownership')
go(3); follow(testId)
attach(testId)
check($('modal').html.includes('data-unit="upload(\\''+testId+'\\')"'),'valid attachment button')
const btoa=x=>'JVBERi0xLjQK'
$('pick').files=[{name:'test.pdf',size:9,arrayBuffer:()=>new Uint8Array([37,80,68,70,45,49,46,52,10]).buffer}]
$('ft').value='合同'
upload(testId)
check(db.files.at(-1)?.target===testId&&db.files.at(-1).category==='合同','uploaded attachment')
apply(call({}))
check(db.files.at(-1).name==='test.pdf','reload attachment')
fill('amend',{note:'保留附件'},testId)
check(db.files.filter(f=>f.target===testId).length===1,'amend keeps attachments')
go(2);follow(tp)
check($('pane').html.includes('合同附件 · 1 份'),'tenant attachment shortcut')
go(1);follow(newHome)
check($('pane').html.includes('合同附件 · 1 份'),'home attachment shortcut')
go(5);clearAll();filter('q','分期房源')
check(rows.length===3&&rows.filter(x=>x.cells[4]==='期初补录').length===2,'source column')
filter('ledgerCategory','押金')
check(rows.length===1&&rows[0].cells[3]==='押金'&&rows[0].r.amount===300000,'deposit origin')
filter('tab',2);check(!rows.length,'direction and category')
clearAll();sortBy(5)
check($('list').html.includes('amountHead')&&$('list').html.includes('sortMark'),'numeric alignment')
const noticeData=rentNotice(record(testId),today())
check(noticeData.amount===100000&&noticeData.name==='分期房源','only unpaid rent')
const firstNumber=db.leases[0].number
financeView(5);clearAll()
const baseCash=totals(db.cash)
fill('income',{amount:'120.50',note:'临时停车收入',day:today()},db.homes[0].id)
const other=db.cash.find(x=>x.type==='income')
check(other.amount===12050&&other.home.id===db.homes[0].id&&totals(db.cash).rent===baseCash.rent&&totals(db.cash).net===baseCash.net+12050,'other income reconciles')
fill('void',{reason:'测试冲销'},other.id)
check(totals(db.cash).net===baseCash.net&&db.leases[0].number===firstNumber,'income reversal and number stability')
return 'PASS: form handlers and reload in DOM substitute'
"""
path=Path('build/forms.js')
path.write_text('(function(){'+stub+js.replace('async ','').replace('await ','')+test+'})()')
if __import__('sys').platform=='darwin':
 subprocess.run(['osascript','-l','JavaScript',str(path)],check=True)
else:
 subprocess.run(['node','-e',"console.log(eval(require('fs').readFileSync('build/forms.js','utf8')))"],check=True)

demo=Path('build/UNIT-Demo.html').read_text()
assert 'localStorage' not in demo
demojs='\n'.join(re.findall('<script>(.*?)</script>',demo,re.S))
walkthrough="""
check(db&&rows.length&&!$('stats').html,'demo failed '+$('list').textContent)
check($('tools').hidden&&$('list').html.includes('房源概况')&&!$('list').html.includes('<table'),'dashboard')
for(let n=0;n<7;n++){
 go(n)
 const markup=$('nav').html
 check(markup.split('class="navItem').length===8&&!markup.includes('报表与趋势')&&markup.includes('收支管理')&&!markup.includes('class="box"'),'flat navigation')
 check(markup.split('aria-current="page"').length===2&&markup.includes('data-unit="go('+(n>=4?5:n)+')"'),'one selected item')
 check(markup.includes('财务管理')&&markup.includes('辅助工具')&&markup.includes('navFoot'),'functional groups')
}
for(let pg=1;pg<=6;pg++){
 go(pg)
 if(!rows.length)continue
 if([1,2,3,4].includes(pg))check($('list').html.includes('recordName entityName'),'emphasize names')
 if([5,6].includes(pg))check(!$('list').html.includes('recordName entityName'),'keep date typography')
 check($('list').html.includes('rowPlus')&&$('list').html.includes('toggleRecord(0)'),'row toggle')
 toggleRecord(0)
 check(!/关闭 ×|房源详情|租客详情|合同详情|流水详情|定金详情/.test($('pane').html),'inline row is the collapse control')
 if(pg===1)check($('pane').html.includes('box expenseShortcut')&&!$('pane').html.includes('paneHead'),'compact home actions')
 if(pg===1||pg===2){
   const profile=rows[0].r,html=$('pane').html
   const linked=db.leases.find(l=>l.unit===profile.id||l.who===profile.id)
   if(linked){
     check(html.includes('box uploadAction')||pg===2,'property upload')
     check(html.includes(linked.number),'linked contract number')
     follow(linked.id)
     check($('pane').html.includes(linked.number)&&$('pane').html.includes('返回'),'correct linked contract')
     stepBack();check($('pane').html===html,'restore profile')
   }
   if(pg===1){
     edit('expense',profile.id)
     check(fields.unit.value===profile.id,'expense prefill')
     $('modal').close()
   }
 }
 const key25=st().selected
 check(key25===rowKey(rows[0])&&$('pane').html,'row opens')
 sortBy(0)
 check(st().selected===key25&&$('pane').html,'selection survives sorting')
 toggleRecord(rows.findIndex(x=>rowKey(x)===key25))
 check(!st().trail.length&&!$('pane').html,'row closes')
 st().sort=null
}
openReports()
check(currentReport.series.length===6&&$('rcontent').html.includes('rseries')&&$('actions').html.includes('exportReport'),'reports render')
const reportBase=currentReport
for(const group of [reportBase.properties,reportBase.categories,reportBase.series]){
 for(const k of ['incoming','outgoing','net','rent'])check(total(group.map(x=>x[k]))===reportBase.t[k],'report reconciles '+k)
}
const reportClick=rb=>$('analysis').onclick({target:{closest:()=>({dataset:{rb}})}})
const reportFilter=(rf,value)=>$('analysis').onchange({target:{dataset:{rf},value}})
reportClick('point0');check($('rtable').html.includes(reportBase.series[0].key),'monthly detail');reportClick('clear')
reportFilter('area','海拉尔')
check(currentReport.flows.length&&currentReport.flows.every(x=>x.home.city==='海拉尔')&&currentReport.future.every(x=>x.l.home.city==='海拉尔'),'city filter')
const chosenHome=currentReport.properties[0].h.id;reportFilter('house',chosenHome)
check(currentReport.properties.length===1&&currentReport.flows.every(x=>x.home.id===chosenHome),'property filter')
reportFilter('from','2099-01-01');check(!currentReport,'invalid range stops export')
financeView(5)
check($('nav').html.includes('financeSub')&&$('nav').html.includes('financeView(7)')&&$('nav').html.split('aria-pressed="true"').length===2,'finance submenu')
check(!$('list').html.includes('entityName'),'ledger date size unchanged')
check($('financeNav').html.includes('待付款')&&$('financeNav').html.includes('定金'),'financial navigation')
entryPicker(true);check($('modal').html.includes('单独记收入')&&$('modal').html.includes('合同收款'),'income routes');$('modal').close()
entryPicker(false);check($('modal').html.includes('单独记支出')&&$('modal').html.includes('中介佣金'),'expense routes');$('modal').close()
const firstNumber=db.leases[0].number
check(firstNumber==='HT-00001'&&lookup(firstNumber).some(x=>x.id===db.leases[0].id),'contract lookup')
check(new Set(db.leases.map(l=>l.number)).size===db.leases.length,'unique numbers')
financeView(7);clearAll();check(outbox()&&$('title').textContent==='待付款','retain payout view')
check(rows.some(x=>x.settlement&&x.cells[4]===money(480000)),'move-out payable')
const refundTask=rows.find(x=>x.settlement)
openSettlement(refundTask.r.id)
check(st().selected===refundTask.key&&$('pane').html.includes('应退租客')&&!$('pane').html.includes('生成催租图'),'settlement deep link')
const dual=outgoingTasks({...rows.find(x=>!x.settlement).r,closed:true,settled:false,balance:12300})
check(dual.length===2&&rowKey(dual[0])!==rowKey(dual[1]),'distinct actions on same lease')
filter('q','中介佣金')
check(rows.length===1&&rows[0].cells[4]===money(37500)&&$('list').html.includes('登记佣金'),'commission queue')
selectRow(0)
const collectingHtml=$('pane').html,collectLease=rows[0].r
check(collectingHtml.includes(collectLease.number)&&collectingHtml.includes('当前应付')&&collectingHtml.includes('查看合同')&&!collectingHtml.includes('编辑合同'),'collection actions')
follow(collectLease.id)
check($('pane').html.includes('leaseNumber')&&$('pane').html.includes('leaseActions')&&!$('pane').html.includes('查看流水')&&$('pane').html.includes('agentSummary'),'full contract')
check(!/生成催租图|登记佣金|登记收款|登记退款|录入杂费|提前收款/.test($('pane').html)&&$('pane').html.includes('前往待收款'),'contract owns terms only')
check(!collectingHtml.includes('生成催租图')&&!collectingHtml.includes('收租计划'),'only collection issues reminders')
stepBack();check($('pane').html===collectingHtml,'back to collection')
detailTab(1)
const splitFlow=$('pane').html
check(splitFlow.includes('收付日期')&&splitFlow.includes('收付金额')&&splitFlow.split('flowEntry').length===3,'split timeline')
follow(db.cash.find(c=>c.lease===collectLease.id).id)
check($('pane').html.includes('返回')&&$('pane').html.includes('整笔金额'),'split opens payment')
stepBack();check($('pane').html===splitFlow,'back to list')
go(3);clearAll();selectRow(rows.findIndex(x=>x.r.id===collectLease.id))
check(!$('list').html.includes('reminder(')&&!$('list').html.includes('登记收款')&&!$('tabs').html.includes('佣金待付'),'no collection actions in lease table')
states[4].q='stale'
openCollection(collectLease.id)
check(page===4&&st().selected===collectLease.id&&$('pane').html.includes('生成催租图')&&!$('list').html.includes('催租图'),'jump to correct lease after clearing stale filters')
clearAll();filter('tab',3);selectRow(rows.findIndex(x=>x.r.utilities))
check($('pane').html.includes('合并收款')&&$('pane').html.includes('收杂费'),'collection fee and payment')
clearAll()
go(2);selectRow(0)
detailTab(2)
check(rowButton(rows[0]).includes('archiveAction')&&$('pane').html.includes('uploadAction'),'tenant file controls')
detailTab(0)
const profileHtml=$('pane').html
check(!profileHtml.includes('租客详情')&&profileHtml.includes('陈雨')&&profileHtml.includes('contractDates'),'tenant context')
check(profileHtml.split('海棠湾 1201').length===2&&!profileHtml.includes('feeDisclosure'),'one contract link')
check(profileHtml.includes('tenantFacts')&&profileHtml.includes('relatedLeases')&&profileHtml.includes('查看合同</span><svg')&&!profileHtml.includes('title="查看合同"'),'tenant overview groups')
follow(db.leases[0].id)
check($('pane').html.includes('leaseNumber')&&$('pane').html.includes('返回'),'lease navigation')
stepBack();check($('pane').html===profileHtml,'return to tenant')
selectRow(-1);go(0)
const mockDialog={open:true,tagName:'DIALOG',getBoundingClientRect:()=>({top:100,left:100,right:400,bottom:400}),dispatchEvent:()=>true,close(){this.open=false}}
function tap(start,end){
 listeners.pointerdown({target:mockDialog,clientX:start,clientY:150})
 listeners.click({target:mockDialog,clientX:end,clientY:150})
}
tap(150,150);tap(150,90);check(mockDialog.open,'inside and drag must not dismiss')
tap(60,60);check(!mockDialog.open,'backdrop must dismiss')
mockDialog.open=true;mockDialog.dispatchEvent=()=>false;tap(60,60);check(mockDialog.open,'locked')
const figures=overviewFigures(db.homes,today())
check(figures.counts.在租===4&&figures.counts.已预订===1&&figures.counts.空置===3&&figures.counts.待确认===1,'occupancy')
check(figures.scheduled===figures.paid+figures.due+figures.future&&figures.overdue===220000,'month balance')
openHomes(2)
check(rows.length===3&&!$('tools').hidden,'vacancy drilldown')
go(0)
check($('list').html.includes('monthDays')&&$('list').html.includes('rentRing')&&$('list').html.includes('unitMatrix')&&!$('list').html.includes('u11menu'),'visible workspace')
const dashboardHTML=$('list').html
check(dashboardHTML.includes('--paid:'+(100*figures.paid/figures.scheduled)+'%')&&dashboardHTML.includes('<strong>'+cash(figures.paid)+'</strong>')&&dashboardHTML.includes('本月应收 '+cash(figures.scheduled)),'rent ring and figures correspond')
check(dashboardHTML.includes('未来 7 天')&&dashboardHTML.indexOf('未来 7 天')<dashboardHTML.indexOf('到期日历')&&dashboardHTML.includes('含往期欠款'),'separate overdue and calendar')
check(taskCount>0&&rows.some(t=>t.priority===0),'immediate work')
monthlyBills();check($('modal').html.includes('本月应收租金'),'monthly drilldown');$('modal').close()
check(rows.some(t=>t.kind===4),'booking in calendar')
const weekKeys=rows.map(t=>t.key).join()
check(rows.slice(taskCount).every(t=>t.date>=today()&&t.date<move(today(),7)),'upcoming week bounds')
const firstDay=rows.find(t=>t.kind===4).date
unitDash(4,firstDay)
check(rows.some(t=>t.priority===0)&&rows.slice(taskCount).length&&rows.slice(taskCount).every(t=>t.date===firstDay),'day filter')
unitDash(4,firstDay)
check(!focusDay&&weekKeys===rows.map(t=>t.key).join(),'clear picked date')
unitDash(3,1)
check(rows.slice(taskCount).every(t=>t.date.startsWith(monthStart.slice(0,7))),'only selected month')
check(rows.some(t=>t.kind===0),'future rent')
unitDash(5)
check(weekKeys===rows.map(t=>t.key).join(),'return to week')
check(rows.some(t=>t.cells[0]==='佣金待付'&&payable(t.r)===37500),'commission')
unitDash(5)
const rent=rows.find(x=>x.cells[0]==='租金逾期')
const fee=rows.find(x=>x.cells[0]==='杂费待收'&&x.r.id===rent.r.id)
check(fee&&rent,'separate tasks for one lease')
selectRow(rows.indexOf(fee))
const key=st().selected
follow(fee.r.home.id);follow(fee.r.person.id);stepBack();stepBack()
check(st().selected===key&&st().trail.length===1,'return path')
check(!$('pane').html.includes('生成催租图')&&$('pane').html.includes('前往待收款'),'overview routes to collections for reminders')
for(let i=0;i<3;i++)detailTab(i)
detailTab(0)
check($('pane').html.includes('到期待收租金')&&$('pane').html.includes('下次应收'),'current vs future')
openPlan(rent.r.id)
check($('planSheet').html.includes('部分收款 · 逾期')&&$('planSheet').html.includes('2,200.00'),'partial arrears')
$('planSheet').close()
Function('edit',fee.action)(edit)
check(+$('sp0').value===180&&!+fields.rent.value&&!+fields.security.value,'fee only')
$('modal').close()
rent.r.bills.push({due:today(),left:9999})
Function('edit',rent.action)(edit)
rent.r.bills.pop()
check(+fields.rent.value===2200&&!+$('sp0').value,'rent only')
$('form').onsubmit({preventDefault(){}})
check(!$('modal').open&&st().receipt.includes('查看本笔流水')&&page===0,'receipt '+$('err').textContent)
check(rows.some(x=>x.key===fee.key)&&!rows.some(x=>x.key===rent.key),'remaining task')
follow(db.cash.find(t=>t.rent===220000).id);stepBack()
clearAll();unitDash(5)
const refund=rows.find(x=>x.cells[0]==='退租待退')
check(refund.r.balance===480000,'pending')
Function('edit',refund.action)(edit)
$('modal').close();check(!record(refund.r.id).settled,'cancelled modal')
Function('edit',refund.action)(edit)
$('form').onsubmit({preventDefault(){}})
check(record(refund.r.id).settled&&!rows.some(x=>x.key===refund.key)&&db.cash.some(t=>t.amount===-480000),'refund')
go(4);filter('tab',7);selectRow(0)
edit('expense',collectLease.id)
check(+fields.amount.value===375,'commission amount')
$('form').onsubmit({preventDefault(){}})
check(!rows.length&&record(collectLease.id).agentPaid===37500,'payment removes commission from queue')
clearAll();go(0);unitDash(5)
const booking=rows.find(x=>x.r.type==='book')
Function('edit',booking.action)(edit)
check(editingPage&&!$('modal').open&&!$('editor').html.includes('<details>')&&fields.openHeld&&fields.agent&&!fields.raise&&fields.discount&&!fields.raiseMonths,'lease page')
check(fields.unit.value===booking.r.unit&&fields.who.value===booking.r.who&&fields.book.value===booking.r.id,'booking to lease')
endEditor()
go(9);check($('list').html.includes('操作历史'),'settings')
const trial=parseImport('home','新房源A\\t上海\\t住宅')
check(trial.length===1&&trial[0].city==='上海','import')
const trialTenant=parseImport('person','新租客A\\t10001')
check(trialTenant[0].contact==='10001','phone import')
const closedDemo=db.leases.find(x=>x.closed&&!x.cancelled)
check(closedDemo&&!JSON.stringify(documentData(closedDemo)).includes('NaN'),'close document')
check(documentData(db.cash.find(x=>x.type==='pay')).title==='收款收据','receipt')
jumpTo(db.homes[0].id);check(page===1&&st().selected,'search destination')
return 'PASS: desk, import, receipt, settlement document, search, demo, queue, rent vs utility, receipt, nested navigation, settlement and booking'
"""
path.write_text('(function(){'+stub+demojs.replace('async ','').replace('await ','')+walkthrough+'})()')
if __import__('sys').platform=='darwin':
 subprocess.run(['osascript','-l','JavaScript',str(path)],check=True)
else:
 subprocess.run(['node','-e',"console.log(eval(require('fs').readFileSync('build/forms.js','utf8')))"],check=True)
