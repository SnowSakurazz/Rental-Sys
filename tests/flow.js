const base={v:1,day:'2026-12-14'}
const ev=(n,type,x)=>({...base,id:'01234567-1234-4321-8123-00000000000'+n,type,...x})
const h=ev(1,'home',{name:'海景公寓',city:'示例市'})
const t=ev(2,'person',{name:'Alex',contact:'wx'})
const b=ev(3,'book',{unit:h.id,who:t.id,amount:fen('3000'),day:'2026-11-25'})
const l=ev(4,'lease',{day:base.day,unit:h.id,who:t.id,book:b.id,amount:fen('4000'),cycle:'3',deposit:fen('5000'),start:base.day,end:'2027-12-13'})
const p=ev(5,'pay',{lease:l.id,rent:fen('6000'),security:fen('2000')})
const q=ev(6,'pay',{lease:l.id,rent:fen('6000'),security:0})
const seq=[h,t,b,l,p,q]
function verify(a){
 const r=replay(a)
 check(r.leases[0].held===500000&&r.cash.length===3&&total(r.cash.map(x=>x.amount))===1700000,'cash')
 check(r.leases[0].next.due==='2027-03-14','next')
 check(r.leases[0].bills.length===4,'quarters')
 check(replay(a.slice(0,5)).leases[0].next.left===600000,'partial')
 check(plan({...l,cycle:'0',amount:3500000})[0].amount===3500000,'season')
 check(month('2028-01-31',1)==='2028-02-29','leap')
 for(const bad of [p,{...l,id:'other',book:''},{...q,id:'big',rent:999999999},{...l,id:'double',start:'2028-01-01',end:'2028-02-01'}]){
 let rejected=false;try{replay([...a,bad])}catch{rejected=true}check(rejected,'invalid')
 }
}
verify(seq)

function mustFail(a,reason){
  let message=''
  try{replay(a)}catch(error){message=error.message}
  check(message.includes(reason),'expected rejection: '+reason+' got '+message)
}
const agent={...l,agent:'A',fee:5000,mode:'percent',discount:400000}
const deal=[h,t,b,agent,p]
const cost=ev(7,'expense',{unit:h.id,lease:l.id,amount:200000,category:'中介费'})
const fix=ev(8,'adjust',{lease:l.id,index:0,due:'2026-12-21',amount:700000,reason:'减免'})
const remove=ev(9,'void',{target:cost.id,reason:'重复登记'})
const more=[...deal,cost,fix,remove]
function verify3(a){
 const d=replay(a),c=d.leases[0]
 check(c.commission===200000&&!c.commissionPaid,'commission')
 check(c.bills[0].original===1200000&&c.next.left===100000&&c.next.due==='2026-12-21','discount')
 check(d.voids.length===1&&totals(d.cash).net===1100000,'void amount')
 check(totals(replay(a.slice(0,6)).cash).net===900000,'expense net')
 let reversed=replay([...deal,{...remove,target:p.id}])
 check(reversed.leases[0].held===300000&&reversed.leases[0].next.left===800000,'reverse payment')
}
verify3(more)
mustFail([...deal,cost,{...cost,id:'more'}],'佣金已支付')
mustFail([...deal,{...fix,amount:599999}],'不能低于')
mustFail([...deal,{...fix,due:'2027-03-14'}],'先后')
mustFail([...deal,{...remove,target:b.id}],'已转为押金')
mustFail([...more,{...remove,id:'again'}],'有效流水')
mustFail([...deal,{...remove,type:'archive',target:h.id}],'不能归档')
check(replay([h,t,b,{...agent,mode:'fixed',fee:350000}]).leases[0].commission===350000,'fixed fee')
const sample=plan({start:'2026-01-01',end:'2026-12-31',cycle:3,amount:1000000})
check(total(sample.map(b=>b.amount))-1000000===11000000,'waived month')

const opening={...l,book:'',openHeld:500000,openRent:4800000}
const imported=[h,t,opening]
check(replay(imported).cash.length===2&&totals(replay(imported).cash).incoming===0,'opening cash')
const closeEvent=ev(7,'close',{lease:l.id,day:l.end,utility:20000,damage:0,earned:4800000,returnMeter:0})
const payOut=ev(8,'settle',{lease:l.id,day:l.end})
const moveout=[...imported,closeEvent]
check(replay(moveout).leases[0].held===500000,'pending deposit')
check(replay([...moveout,payOut]).cash[0].amount===-480000,'deduction')
check(replay([...imported,{...closeEvent,utility:0}]).leases[0].balance===500000,'prepaid forfeiture default')
check(replay([...imported,{...closeEvent,utility:0,returnMeter:15000}]).leases[0].balance===515000,'meter override')
check(replay([...imported,{...closeEvent,utility:700000},payOut]).cash[0].amount===200000,'collect shortfall')
mustFail([...moveout,payOut,{...payOut,id:'repeat'}],'已结束')
const partial=replay([h,t,b,{...l,bookHeld:100000,bookRent:50000},ev(8,'cancelBook',{amount:150000,target:b.id,reason:'退余款'})])
check(partial.leases[0].held===100000&&partial.leases[0].rent===50000&&totals(partial.cash).net===150000,'split booking')
const credit=[h,t,{...l,book:''},{...p,surplus:20000},ev(7,'credit',{amount:10000,lease:l.id}),ev(8,'refund',{source:'credit',reason:'退多缴',amount:10000,lease:l.id})]
check(replay(credit).leases[0].credit===0&&replay(credit).leases[0].rent===610000&&totals(replay(credit).cash).net===810000,'credit and refund')
const stepLease={...l,book:'',raiseMonths:'12',raiseType:'percent',raise:500,end:'2028-12-13'}
check(plan(stepLease)[4].amount===1260000,'escalation')
check(total(plan({...l,basis:'year',amount:1010000}).map(x=>x.amount))===1010000,'annual rounding')
check(plan({...l,basis:'day',cycle:'0',amount:20000})[0].amount===7300000,'daily')
check(total(plan({...l,basis:'fixed',amount:3500000}).map(x=>x.amount))===3500000,'fixed seasonal')
const short=ev(7,'close',{...closeEvent,day:l.start,earned:10000})
check(replay([...imported,short,{...l,id:'renewed',book:'',start:'2026-12-15'}]).leases.length===2,'release dates')
mustFail([...imported,short,{...l,id:'renewed',book:''}],'重叠')

// Build 14. Only receipts containing rent unlock installments, and payments alone affect expense.
{
 const a={...l,amount:300000,book:'',agent:'J',mode:'percent',fee:5000,commissionPlan:'quarters'}
 const inputs=[h,t,a]
 const lease=()=>replay(inputs).leases[0]
 check(lease().commission===150000&&!payable(lease()),'commission at signing')
 inputs.push({...p,id:'deposit',rent:0})
 check(!payable(lease()),'deposit does not unlock commission')
 for(let i=1;i<=4;i++){
   inputs.push({...p,id:'rent'+i,security:0,rent:900000})
   check(payable(lease())===37500,'quarter earned')
   const x={...cost,id:'quarter'+i,amount:37500}
   mustFail([...inputs,{...x,amount:37501}],'超出')
   inputs.push(x)
   check(!payable(lease())&&lease().agentPaid===i*37500,'commission paid')
 }
 check(totals(replay(inputs).cash).outgoing===150000,'commission total')
 inputs.push({...remove,id:'reverseFee',target:'quarter4'})
 check(payable(lease())===37500&&totals(replay(inputs).cash).outgoing===112500,'commission void')
 const adj={...opening,id:'revision',type:'amend',target:l.id,openRent:200000,openDay:'2026-12-11'}
 const d=replay([...imported,adj])
 check(d.leases.length===1&&d.cash.every(c=>c.lease===l.id)&&totals(d.cash).incoming===700000,'replace opening balances')
 check(termEnd('2026-12-15',6)==='2027-06-14'&&termEnd('2028-01-31',1)==='2028-02-29','term buttons')
 const del={...remove,id:'del',type:'deletePerson',target:t.id}
 check(replay([t,del]).people.length===0,'tenant delete')
 mustFail([...inputs,del],'关联过合同')
 mustFail([t,ev(7,'file',{target:t.id,name:'test.pdf',content:'JVBERi0xLjQK'}),del],'关联过合同')
}
{
 const pdf={name:'lease.pdf',content:'JVBERi0xLjQK'}
 const oldPerson={...t,pdf12:pdf}
 const first={...l,book:'',pdf12:pdf}
 const renewal={...first,id:'next',start:'2027-12-14',end:'2028-12-13',pdf12:undefined}
 const rev={...first,type:'amend',target:l.id,id:'fix',pdf12:{...pdf,name:'change.pdf'}}
 const docs=[h,oldPerson,first,renewal,rev]
 const link={...base,id:'link',type:'fileLease',fileId:t.id,lease:l.id}
 const linked=replay([...docs,link])
 check(linked.files.length===3&&linked.files.every(f=>f.target===l.id),'no lost revision or transfer to renewal')
 check(replay(docs).files[0].target===t.id,'retained legacy attachment')
 check(replay([...docs,link,{...link,id:'undo',lease:''}]).files[0].target===t.id,'undo refile')
 mustFail([...docs,link,{...link,id:'bad',lease:'missing'}],'租期')
 const payments=[h,t,{...first,openDay:'2026-12-12',openHeld:10000,openRent:20000},p,
   ev(7,'refund',{source:'held',lease:l.id,amount:1000,reason:'r'}),
   ev(8,'refund',{source:'rent',lease:l.id,amount:2000,reason:'r'})]
 const data=replay(payments),items=cashRows(data.cash)
 check(items.length===6&&items.filter(r=>r.category==='押金').length===3&&items.filter(r=>r.category==='租金').length===3,'category consistency')
 check(items.filter(r=>r.origin==='期初补录').length===2&&totals(items).net===827000&&totals(items).rent===618000,'opening and refund rollup')
 check(items.filter(r=>ledgerMatch(r,2,'押金'))[0].amount===-1000,'deposit refund amount')
 check(cashRows(replay([...moveout,payOut]).cash)[0].category==='退租结算','settlement classification')
}

{
 const bad=extra=>{let caught=false;try{replay([...seq,extra])}catch{caught=true}check(caught,'invalid cash')}
 bad({...p,id:'negative',rent:1,security:0,utilPaid:-1,surplus:10})
 bad({...p,id:'negative2',rent:1,security:0,surplus:-1})
 const a=replay([...seq,{...q,id:'same'}])
 check(inspectBooks(a).length===1,'duplicate flag')
 const v=replay([...seq,{...q,id:'same'},{...base,id:'undo',type:'void',target:'same',reason:'test'}])
 check(inspectBooks(v).length===0,'void not duplicate')
}

// Cross-record links, including two tenants with the same display name.
{
 const home2={...h,id:'home2',city:'另一城市'},tenant2={...t,id:'tenant2'}
 const other={...l,id:'lease2',unit:home2.id,who:tenant2.id,book:''}
 const group=[h,t,b,l,home2,tenant2,other]
 const pdf12={name:'legacy.pdf',content:'JVBERi0xLjQK'}
 const profile={...h,id:'oldDoc',type:'profile',target:h.id,pdf12}
 const move={...base,type:'fileLease',id:'move',fileId:profile.id,lease:l.id}
 mustFail([h,profile,{...base,id:'del',type:'deleteHome',target:h.id}],'附件')
 mustFail([...group,profile,{...move,lease:other.id}],'租期')
 mustFail([...group,{...l,type:'amend',id:'swap',target:l.id,who:tenant2.id}],'关联对象')
 mustFail([...group,{...p,lease:'missing'}],'合同')
 mustFail([h,t,home2,tenant2,b,{...other,book:b.id}],'定金')
 mustFail([h,t,{...l,book:'',bookRent:100}],'定金')
 const updated=replay([...group,profile,move,{...move,id:'unlink',lease:''},
   {...move,id:'relink'},p,{...t,id:'rename',target:t.id,type:'profile',name:'新姓名'}])
 inspectBooks(updated)
 check(updated.files[0].target===l.id&&updated.cash.find(c=>c.id===p.id).person.name==='新姓名'&&updated.leases[1].person.name===t.name,'rename and refile')
}
