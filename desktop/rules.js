'use strict';
function check(ok,msg){if(!ok)throw Error(msg)}
function fen(s){
  check(/^\d{1,9}(\.\d{1,2})?$/.test(s),'金额请填写非负数字，最多两位小数')
  const [whole,part='']=s.split('.')
  return Number(whole)*100+Number(part.padEnd(2,'0'))
}
const iso=d=>d.toISOString().slice(0,10)
const plus=(s,n)=>iso(new Date(Date.parse(s)+86400000*n))
function month(start,n){
  const d=new Date(start),y=d.getUTCFullYear(),m=d.getUTCMonth()+n
  return iso(new Date(Date.UTC(y,m,Math.min(d.getUTCDate(),new Date(Date.UTC(y,m+1,0)).getUTCDate()))))
}
function plan(e){
  check(e.start&&e.end>=e.start&&e.end<=month(e.start,50*12),'请核对租赁起止日期（最长 50 年）')
  check(e.amount>0,'租金须大于 0')
  const cycle=Number(e.cycle)
  check([0,1,3,6,12].includes(cycle),'付款周期无效')
  const bills=[]
  const basis=e.basis||(cycle?'month':'fixed')
  check(['month','year','day','fixed'].includes(basis),'计租方式错误')
  const step=+(e.raiseMonths||12)
  let rate=e.amount
  for(let i=0;i<=600;i++){
    const from=month(e.start,i)
    if(from>e.end)break
    const next=month(e.start,i+1),until=plus(next,-1)
    if(i&&e.raise&&i%step===0)rate+=e.raiseType==='percent'?Math.round(rate*e.raise/10000):e.raise
    check(rate<=99999999999,'递增金额过大')
    if(!i||(cycle&&i%cycle===0))bills.push({from,due:plus(from,-Number(e.advance||0)),amount:0})
    const b=bills[bills.length-1]
    b.end=until>e.end?e.end:until
    const days=(Date.parse(b.end)-Date.parse(from))/86400000+1
    const unit=basis==='year'?Math.round(rate*(i%12+1)/12)-Math.round(rate*(i%12)/12):rate
    b.amount+=basis==='day'?rate*days:Math.round(unit*days/((Date.parse(next)-Date.parse(from))/86400000))
  }
  if(basis==='fixed'){
    const duration=Date.parse(plus(e.end,1))-Date.parse(e.start)
    let used=0
    for(const b of bills){
      const accrued=Math.round(rate*((Date.parse(plus(b.end,1))-Date.parse(e.start))/duration))
      b.amount=accrued-used;used=accrued
    }
  }
  check(bills.length&&Number.isSafeInteger(bills.reduce((n,b)=>n+b.amount,0)),'租金超出范围')
  return bills
}
const total=arr=>arr.reduce((s,x)=>s+x,0)
const remaining=l=>total(l.bills.map(b=>b.amount))-l.rent
const categories=['水电及杂费','维修维护','物业费','水电燃气','取暖费','保洁','家具家电','装修','中介费','其他']
function commission(e){
  if(!e.agent)return 0
  if(e.mode==='percent'){
    check(e.basis?e.basis==='month':+e.cycle!==0,'整期总价合同请填写固定佣金')
    check(e.fee>=0&&e.fee<=10000,'佣金比例不能超过 100%')
    return Math.round(e.amount*e.fee/10000)
  }
  return e.fee
}
function totals(entries){
  let incoming=0,outgoing=0,rent=0
  for(const x of entries){
    if(x.voidDay||x.type==='opening'&&!x.day)continue
    if(x.amount<0)outgoing-=x.amount
    else incoming+=x.amount
    rent+=x.rent||0
  }
  return {incoming,outgoing,net:incoming-outgoing,rent}
}
function allocate(l){
  let credit=l.rent
  for(const b of l.bills){b.paid=Math.min(credit,b.amount);credit-=b.paid;b.left=b.amount-b.paid}
  l.next=l.closed?null:l.bills.find(b=>b.left)
}
function earned(l,day){
 return total(l.bills.map(b=>day<b.from?0:day>=b.end?b.amount:
   Math.round(b.amount*(Date.parse(plus(day,1))-Date.parse(b.from))/(Date.parse(plus(b.end,1))-Date.parse(b.from)))))
}
function depositDue(l){return l.sentDeposit?0:(l.deposit - l.held)}
function checkExit(l,day,leases){
 check(validBusinessDay(day)&&day>=l.start,'实际退租日须在起租日至今天之间')
 check(!leases.some(x=>x.id!==l.id&&!x.cancelled&&x.unit===l.unit&&x.start>l.start&&x.start<=day),'退租日与下一份合同重叠，请核对日期')
 if(l.pendingClose)check(day===l.end,'实际退租日已确认')
}
function settlement(l,e){
 const due=e.earned+(e.extension||0)+e.utility+e.damage+(e.utilityNet||0)+l.utilities-l.rent-l.credit-e.returnMeter
 return l.held-due
}
function linkedHome(id,history){
  return history.some(x=>x.unit===id||x.target===id&&(x.type==='file'||x.pdf12))
}
function linkedPerson(id,history){
 return history.some(x=>x.who===id||x.target===id&&(x.type==='file'||x.pdf12)||x.id===id&&x.pdf12)
}
// Amounts in cents. Rounding at each cumulative milestone preserves the total.
function payable(l,asOf='9999-12-31',legacy=false){
 if(l.cancelled||!l.commission)return 0
 const count=l.commissionPlan==='quarters'?Math.min(4,l.rentReceipts.filter(d=>(legacy||!!d)&&d<=asOf).length):4
 return Math.max(0,Math.round(l.commission*count/4)-l.agentPaid)
}
function termEnd(start,n){
 const next=month(start,n)
 return next.slice(8)===start.slice(8)?plus(next,-1):next
}
function fileReference(f){
 return f.content===undefined&&typeof f.blob==='string'&&/^[a-f0-9]{64}[.]u4a$/.test(f.blob)&&/\.(pdf|jpe?g|png)$/i.test(f.name)
}
function replay(events){
  for(const event of events) validateAmounts(event)
  // Amendments preserve the original ID. Replay all later transactions against the corrected terms.
  const terms=new Map()
  for(const x of events){
    if(x.type==='lease')terms.set(x.id,x)
    if(x.type==='amend'){
      const old=terms.get(x.target)
      check(old&&old.unit===x.unit&&old.who===x.who&&old.book===x.book,'修改合同不能改变关联对象或定金')
      terms.set(x.target,{...x,type:'lease',id:x.target})
    }
  }
  let prefs={}
  const files=[]
  const homes=[],people=[],leases=[],cash=[],voids=[],bookings=[],seen=new Set()
  for(const event of events){
    const e=event.type==='lease'?terms.get(event.id):event
    check(e.v===1&&!seen.has(e.id),'数据版本不兼容或操作重复')
    seen.add(e.id)
    if(e.rules!==undefined)validateRules(e.rules)
    if(e.type==='utility'){
      const l=leases.find(x=>x.id===e.lease)
      check(l&&(!l.closed||l.pendingClose)&&e.utilityVersion===1,'费用记录版本或关联合同无效')
      check((e.rules!==undefined)!==(e.readings!==undefined),'费用变更内容无效')
      if(e.rules){check(!l.closed,'已退租合同不能编辑约定');l.rules=e.rules}
      else{validateReadings(l,e.readings);l.readings=e.readings}
      continue
    }
    // Read each attachment from its original event exactly once, even after revisions.
    if(event.pdf12){
      const target=['amend','profile'].includes(event.type)?event.target:event.id
      const {name,content}=event.pdf12
      check(['person','profile','lease','amend'].includes(event.type)&&typeof name==='string'&&/\.pdf$/i.test(name)&&(fileReference(event.pdf12)||typeof content==='string'&&content.startsWith('JVBERi0')&&/^[A-Za-z0-9+/]+=*$/.test(content)),'请使用有效的 PDF 文件')
      files.push({id:event.id,type:'file',name,content,...(event.pdf12.blob?{blob:event.pdf12.blob}:{}),target,category:'合同'})
    }
    if(e.type==='fileLease'){
      const file=files.find(f=>f.id===e.fileId)
      check(file&&file.category==='合同','找不到合同附件')
      const original=file.original||file.target
      check(people.some(p=>p.id===original)||homes.some(h=>h.id===original),'仅可整理旧版档案中的合同')
      const l=leases.find(x=>x.id===e.lease)
      check(!e.lease||l&&(l.who===original||l.unit===original),'请核对房源、租客和租期')
      file.original=original;file.target=e.lease||original
      continue
    }
    if(e.type==='amend'){
      const l=leases.find(l=>l.id===e.target)
      check(l&&!l.closed&&!l.cancelled,'已结束合同不能修改')
      if(e.rules)l.rules=e.rules
      continue
    }
    if(e.type==='deletePerson'){
      const i=people.findIndex(x=>x.id===e.target)
      check(i>=0&&!linkedPerson(e.target,events.slice(0,events.indexOf(event))),'关联过合同、定金或附件的租客不能删除，请归档')
      people.splice(i,1);continue
    }
    if(e.type==='deleteHome'){
      const i=homes.findIndex(x=>x.id===e.target)
      check(i>=0,'找不到房源')
      check(!linkedHome(e.target,events.slice(0,events.indexOf(e))),'已有业务或附件，不能删除。请在房源概览中归档。')
      homes.splice(i,1)
      continue
    }
    if(e.type==='prefs'){prefs={...e};continue}
    if(e.type==='file'){
      check(([...homes,...people,...leases].some(x=>x.id===e.target)||e.category==='收付凭证'&&cash.some(x=>x.id===e.target))&&e.name&&(fileReference(e)||/^[a-zA-Z0-9+/]+=*$/.test(e.content)),'附件无效')
      files.push({...e});continue
    }
    if(e.type==='cancelBook'){
      const b=bookings.find(x=>x.id===e.target)
      check(b&&!b.used&&e.amount>=0&&e.amount<=b.balance&&e.reason&&e.day>=b.day,'请核对剩余定金、日期和原因')
      if(e.amount)cash.push({...e,amount:-e.amount,home:b.home,person:b.person,category:'定金'})
      b.retained=b.balance-e.amount;b.balance=0;b.used=true;b.cancelled=true;b.reason=e.reason
      continue
    }
    if(['depart','charge','credit','refund','close','settle','cancelLease'].includes(e.type)){
      const l=leases.find(x=>x.id===e.lease)
      check(l&&!l.cancelled&&!l.settled&&(!l.closed||e.type==='settle'||(l.pendingClose&&e.type==='close')),'合同已结束')
      const transfer=(amount,category,fields={})=>{
        if(amount)cash.push({...e,home:l.home,person:l.person,amount,category,...fields})
      }
      if(e.type==='depart'){
        checkExit(l,e.day,leases)
        l.plannedEnd=l.end;l.end=e.day;l.depart=e;l.pendingClose=true;l.closed=true
        continue
      }
      if(e.type==='cancelLease'){
        check(!l.sentDeposit&&!l.transfer&&!l.rent&&!l.held&&!l.credit&&!l.utilities&&!l.book&&!l.commissionPaid&&!cash.some(x=>x.lease===l.id)&&e.reason,'请先处理合同关联款项')
        l.cancelled=true;l.closed=true;l.settled=true;l.reason=e.reason
      }else if(e.type==='charge'){
        check(e.amount>0,'费用须大于零')
        l.utilities+=e.amount
        l.charges.push(e);addDue(l,e)
      }else if(e.type==='credit'){
        check(e.amount>0&&e.amount<=Math.min(l.credit,remaining(l)),'留抵余额或应收不足')
        l.credit-=e.amount;l.rent+=e.amount
      }else if(e.type==='refund'){
        check(['held','rent','credit'].includes(e.source)&&e.amount>0&&e.amount<=l[e.source]&&e.reason,'请核对退款余额与原因')
        l[e.source]-=e.amount
        transfer(-e.amount,({held:'押金',rent:'租金',credit:'留抵'})[e.source],e.source==='rent'?{rent:-e.amount}:{})
      }else if(e.type==='close'){
        checkExit(l,e.day,leases)
        check(!e.extension||e.day>(l.plannedEnd||l.end),'延期租金仅用于到期后退租')
        check(e.earned<=total(l.bills.map(b=>b.amount)),'请核对退租日及最终应计租金')
        validateCheckout(l,e)
        l.balance=settlement(l,e)
        check(Number.isSafeInteger(l.balance),'结算金额超出范围')
        l.close=e;l.closed=true;l.pendingClose=false;l.plannedEnd=l.plannedEnd||l.end;l.end=e.day
        l.finalDue=e.earned
        let unallocated=e.earned
        for(const b of l.bills){b.beforeClose=b.amount;b.amount=Math.min(unallocated,b.amount);unallocated-=b.amount}
        if(!l.balance){l.settled=true;l.held=0;l.credit=0;l.utilities=0}
      }else{
        check(l.closed&&!l.pendingClose&&l.balance&&e.day>=l.end,'请核对结算日期')
        transfer(-l.balance,'退租结算')
        l.settled=true;l.held=0;l.credit=0;l.utilities=0
      }
      continue
    }
    if(e.type==='home'||e.type==='person'){
      check(e.name,'请填写名称')
      if(e.type==='home'){
        check(e.city&&!homes.some(h=>h.city===e.city&&h.name===e.name),'请填写城市和同城唯一的房源名称')
        homes.push({...e})
      }else{people.push({contact:'',...e})}
      continue
    }
    if(e.type==='profile'||e.type==='archive'){
      const r=[...homes,...people].find(x=>x.id===e.target)
      check(r,'找不到档案')
      if(e.type==='archive'){
        check(r.archived||!leases.some(l=>(l.unit===r.id||l.who===r.id)&&
          (!l.settled&&(l.pendingClose||l.end>=e.day||remaining(l)||l.held||l.credit||l.utilities||l.balance))),'仍有有效合同、欠款或押金，不能归档')
        check(r.archived||!bookings.some(b=>!b.used&&(b.unit===r.id||b.who===r.id)),'有未处理定金')
        r.archived=!r.archived
      }else{
        for(const k of ['specialName','specialPrice','building','unitNo','floor','billing','petKind','petCount','owner','address','area','layout','manager','note','paused','defaultRent','defaultCycle','country','documentType','documentNo','wechat','identity','otherPet','policies'])if(k in e)r[k]=e[k]
        check(e.name,'请填写名称')
        if(r.type==='home'){
          check(e.city&&!homes.some(x=>x!==r&&x.name===e.name&&x.city===e.city),'请填写城市和唯一房源名称')
          Object.assign(r,{name:e.name,city:e.city,kind:e.kind})
          if(e.rules)r.rules=e.rules
        }else{

          Object.assign(r,{name:e.name,contact:e.contact,cats:e.cats,dogs:e.dogs,pet:e.pet})
        }
      }
      continue
    }
    if(e.type==='income'){
      const home=homes.find(h=>h.id===e.unit)
      check(home&&!home.archived&&!e.lease&&e.category==='其他收入'&&Number.isSafeInteger(e.amount)&&e.amount>0&&e.note,'请核对房源、收入金额和事由')
      cash.push({...e,home})
      continue
    }
    if(e.type==='expense'){
      const home=homes.find(h=>h.id===e.unit)
      check(home&&!home.archived&&categories.includes(e.category)&&Number.isSafeInteger(e.amount)&&e.amount>0,'请核对房源、分类和支出金额')
      if(e.utilityMode||e.utilityLabel||e.utilityLease)check(e.category==='水电及杂费'&&typeof e.utilityLabel==='string'&&e.utilityLabel.trim()&&e.utilityMode===(e.utilityLease?'房东代付':'房东支出'),'请检查费用分类及承担方')
      if(e.utilityLease){
        check(typeof e.utilityLabel==='string'&&e.utilityLabel.trim()&&e.category==='水电及杂费','代付必须指定费用')
        const l=leases.find(l=>l.id===e.utilityLease)
        check(l&&(!l.closed||l.pendingClose)&&l.unit===home.id,'请核对代付合同')
        l.utilities+=e.amount
        l.charges.push({...e,category:e.utilityLabel});addDue(l,e)
      }
      if(e.lease){
        const l=leases.find(l=>l.id===e.lease)
        check(!l?.commissionPaid,'佣金已支付')
        check(l&&l.unit===home.id&&e.category==='中介费'&&e.amount<=payable(l,e.day,true),'实付超出付款日可付佣金，请核对租金到账和付款日期')
        l.agentPaid+=e.amount
        l.commissionPaid=l.agentPaid===l.commission?e.id:null
      }
      cash.push({...e,home,amount:-e.amount})
      continue
    }
    if(e.type==='void'){
      const n=cash.findIndex(x=>x.id===e.target)
      check(n>=0&&e.reason,'请填写原因并选择有效流水')
      const x=cash[n]
      check(['pay','income','expense','book'].includes(x.type),'该结算不能直接撤销')
      if(x.utilityLease){
        const l=leases.find(l=>l.id===x.utilityLease)
        check((!l.closed||l.pendingClose)&&l.utilities>=-x.amount,'代付费用已收回或已结算')
        const due=debtRows(l).find(y=>y.id===x.id)
        check(due&&!due.paid&&!due.free,'已收回或免收的代付不能撤销')
        l.dues=l.dues.filter(y=>y.id!==x.id)
        l.utilities+=x.amount;l.charges=l.charges.filter(c=>c.id!==x.id)
      }
      if(x.type==='book'){
        const b=bookings.find(b=>b.id===x.id)
        check(!b.used&&b.balance===b.amount,'该定金已转为押金，不能单独撤销')
        bookings.splice(bookings.indexOf(b),1)
      }else if(x.type==='pay'){
        const l=leases.find(l=>l.id===x.lease)
        check(!l.closed&&l.rent>=x.rent&&l.held>=x.security&&l.credit>=(x.surplus||0),'已结算或已使用该笔余额')
        l.rent-=x.rent;l.held-=x.security;l.credit-=x.surplus||0;applyShares(l,x,true)
        if(x.rent)l.rentReceipts.splice(l.rentReceipts.indexOf(x.day),1)
      }else if(x.lease){
        const l=leases.find(l=>l.id===x.lease)
        l.agentPaid+=x.amount;l.commissionPaid=null
      }
      cash.splice(n,1)
      voids.push({...x,reason:e.reason,voidDay:e.day})
      continue
    }
    if(e.type==='adjust'){
      const l=leases.find(l=>l.id===e.lease)
      check(l&&!l.closed&&e.reason,'调整须注明原因')
      allocate(l)
      const i=e.index,b=l.bills[i]
      check(b&&b.left>0&&Number.isSafeInteger(e.amount)&&e.amount>=b.paid,'已结清账期不可调整，金额不能低于已收')
      check(e.due&&(!i||e.due>l.bills[i-1].due)&&(i+1===l.bills.length||e.due<l.bills[i+1].due),'应收日须按账期先后排列')
      b.changes.push({amount:b.amount,due:b.due,reason:e.reason})
      b.due=e.due;b.amount=e.amount
      continue
    }
    if(e.type==='lease'||e.type==='book'){
      const home=homes.find(h=>h.id===e.unit),person=people.find(h=>h.id===e.who)
      check(home&&person&&!home.archived&&!person.archived,'请先建立房源和租客')
      if(e.type==='book'){
        check(home.paused!=='yes','房源已暂停出租')
        check(e.amount>0,'定金须大于 0')
        bookings.push({...e,home,person,used:false,balance:e.amount})
        cash.push({...e,home,person,category:'定金'})
      }else{
        const bills=plan(e).map(b=>({...b,original:b.amount,changes:[]}))
        const charge=commission(e)
        check(Number.isSafeInteger(charge)&&charge>=0&&(!e.fee||e.agent),'请补全中介或清空佣金')
        check(!e.discount||e.discount<=bills[0].amount,'首期减免不能超过首期租金')
        bills[0].amount-=e.discount||0
        for(const [j,override] of Object.entries(e.overrides||{})){
          check(/^\d+$/.test(j),'账期号错误')
          const b=bills[j]
          check(b&&typeof override.due==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(override.due)&&Number.isSafeInteger(override.amount)&&override.amount>=0,'请核对自定义账期')
          b.due=override.due;b.amount=override.amount
        }
        check(bills.every((b,i)=>!i||b.due>bills[i-1].due),'应收日须递增')
        check(!leases.some(l=>!l.cancelled&&l.unit===e.unit&&l.start<=e.end&&l.end>=e.start),'该房源的租期重叠')
        check(home.paused!=='yes','房源已暂停出租')
        let held=e.openHeld||0,rent=e.openRent||0,converted=0
        if(e.transfer){
          const src=leases.find(x=>x.id===e.transfer.from)
          const n=e.transfer.amount
          check(src&&!src.closed&&!src.sentDeposit&&src.who===e.who&&src.unit===e.unit&&src.end<e.start,'押金仅可沿用同一租客、同一房源的未结束合同')
          check(Number.isSafeInteger(n)&&n>0&&n<=src.held&&n+held<=e.deposit,'请核对可结转押金和新合同押金')
          src.sentDeposit=n;src.held-=n;src.successor=e.id;held+=n
        }
        check(e.book||(!e.bookHeld&&!e.bookRent),'定金抵扣缺少关联定金')
        if(e.book){
          const b=bookings.find(b=>b.id===e.book&&!b.used&&b.unit===e.unit&&b.who===e.who)
          check(b&&(e.signedOn===''||b.day<=e.day),'请核对定金所属房源、租客及日期')
          const intoRent=e.bookRent||0
          converted=e.bookHeld??Math.min(b.balance-intoRent,e.deposit-held)
          check(converted>=0&&converted+intoRent>0&&converted+intoRent<=b.balance,'请核对定金分配')
          held+=converted;rent+=intoRent;b.balance-=converted+intoRent;b.used=!b.balance
        }
        check(held<=e.deposit&&rent<=total(bills.map(b=>b.amount)),'期初与转入金额超过合同金额')
        const openDay=e.openDay||''
        for(const [key,category,n] of [['rent','租金',e.openRent],['security','押金',e.openHeld]]){
          if(n)cash.push({type:'opening',id:e.id+'-'+key,lease:e.id,home,person,day:openDay,category,amount:n,[key]:n,method:'未记录'})
        }
        const rentReceipts=e.openRent?[openDay]:[]
        leases.push({...e,number:'HT-'+String(leases.length+1).padStart(5,'0'),home,person,bills,commission:charge,agentPaid:0,rentReceipts,rent,held,converted,credit:0,utilities:e.openUtility||0,charges:[]})
      }
      continue
    }
    check(e.type==='pay','无法识别操作')
    const l=leases.find(l=>l.id===e.lease)
    check(l,'收款找不到关联合同')
    check(!l.closed&&(l.signedOn===''||e.day>=l.day),'收款日期不能早于签约日')
    check(e.rent>=0&&e.security>=0&&(e.rent+e.security+(e.utilPaid||0)+(e.surplus||0)>0||e.shares?.some(x=>x.free)),'请输入收款金额')
    check(e.rent<=remaining(l)&&e.security<=depositDue(l),'收款超过剩余租金或待补押金')
    check((e.utilPaid||0)<=l.utilities,'收款金额超过待收杂费')
    applyShares(l,e);l.credit+=e.surplus||0
    if(e.rent)l.rentReceipts.push(e.day)
    l.held+=e.security;l.rent+=e.rent
    if(e.rent||e.security||e.utilPaid||e.surplus)cash.push({...e,home:l.home,person:l.person,category:paymentParts.filter(([k])=>e[k]).map(([,name])=>name).join(' + '),amount:e.rent+e.security+(e.utilPaid||0)+(e.surplus||0)})
  }
  leases.forEach(l=>{
    allocate(l)
    if(!l.closed||l.pendingClose)check(total(debtRows(l).map(outstanding))===l.utilities,'杂费余额不一致')
    if(l.commissionPlan==='quarters')check(l.agentPaid<=Math.round(l.commission*Math.min(4,l.rentReceipts.length)/4),'佣金已支付，请先核对该合同的佣金支出')
  })
  return {prefs,files,homes,people,leases,cash:cash.reverse().sort((a,b)=>b.day.localeCompare(a.day)),bookings,voids:voids.reverse()}
}

// Category is what the money represents. Origin and movement are independent.
const paymentParts=[['rent','租金'],['security','押金'],['utilPaid','杂费'],['surplus','留抵']]
const ledgerGroups=[...paymentParts.map(x=>x[1]),'定金','退租结算','其他收入',...categories]
function origin(r){
 if(r.utilityMode)return r.utilityMode
 return ({income:'登记收入',opening:'期初补录',pay:'登记收款',book:'收取定金',cancelBook:'退定金',expense:r.lease?'合同佣金':'登记支出',refund:'登记退款',settle:r.amount<0?'退租退款':'退租补缴'})[r.type]||'其他'
}
function cashRows(entries){
 return entries.flatMap(r=>{
   const meta={...r,origin:origin(r),direction:r.amount<0?'流出':'流入'}
   if(r.type!=='pay')return [r.utilityLabel?{...meta,category:'水电及杂费 / '+r.utilityLabel}:meta]
   return paymentParts.filter(([k])=>r[k]).map(([k,category])=>({...meta,rent:0,security:0,utilPaid:0,surplus:0,[k]:r[k],category,amount:r[k],partKey:r.id+'/'+k}))
 })
}
function ledgerMatch(r,k,category){
 if(category&&category!==r.category&&!(category==='水电及杂费'&&r.utilityLabel))return false
 return k===0||k===1&&r.amount>0||k===2&&r.amount<0||k===3&&r.type==='opening'||k===4&&r.type==='expense'||k===5&&!!r.voidDay||k===6&&r.amount<0&&r.type!=='expense'
}

function validateAmounts(e){
 for(const k of ['extension','amount','deposit','security','rent','fee','discount','openRent','openHeld','openUtility','bookRent','raise','surplus','utilPaid','damage','utility','earned','returnMeter','bookHeld']){
   if(e[k]!==undefined)check(Number.isSafeInteger(e[k])&&e[k]>=0,'金额必须是有效的非负数，请核对 '+k)
 }
}
function similarKey(r){
 if(!['pay','income','book','expense','refund'].includes(r.type))return ''
 return JSON.stringify([r.type,r.day,r.home.id,r.lease||r.who||'',r.amount,r.category])
}
function commissionConflicts(data){
 const conflicts=[]
 for(const l of data.leases.filter(x=>x.commissionPlan==='quarters'&&x.agentPaid)){
   let paid=0
   for(const x of data.cash.filter(x=>x.lease===l.id&&x.type==='expense').sort((a,b)=>a.day.localeCompare(b.day))){
     paid-=x.amount
     const limit=Math.round(l.commission*Math.min(4,l.rentReceipts.filter(d=>d&&d<=x.day).length)/4)
     if(paid>limit)conflicts.push(x.id)
   }
 }
 return conflicts
}
// Starting from the current balance, undo later dated movements in reverse day order.
// Refund checks use the day's closing balance so same-day receipts can fund a refund.
function refundConflicts(data){
 const conflicts=new Map()
 for(const l of data.leases){
   if(l.closed)continue
   const rows=data.cash.filter(x=>x.lease===l.id)
   for(const source of new Set(rows.filter(x=>x.type==='refund').map(x=>x.source))){
     const key={rent:'rent',held:'security',credit:'surplus'}[source]
     let balance=l[source]+(source==='held'?l.sentDeposit||0:0)
     for(const x of rows.slice().sort((a,b)=>b.day.localeCompare(a.day)||Number(b.type==='refund')-Number(a.type==='refund'))){
       if(x.type==='refund'&&x.source===source){
         if(balance<0)conflicts.set(x.id,-balance)
         balance-=x.amount
       }else if(['opening','pay'].includes(x.type))balance-=x[key]||0
     }
   }
 }
 return conflicts
}
// Audit the reconstructed ledger by stable IDs, independent of display names.
function inspectLinks(data){
 const byId=rows=>new Map(rows.map(row=>[row.id,row]))
 const homes=byId(data.homes),people=byId(data.people),leases=byId(data.leases),books=byId(data.bookings)
 for(const r of [...data.leases,...data.bookings]){
   check(homes.has(r.unit)&&homes.get(r.unit)===r.home&&people.has(r.who)&&people.get(r.who)===r.person,'房源或租客关联异常')
   if(r.type==='lease'&&r.book){
     const b=books.get(r.book)
     check(b&&b.home===r.home&&b.person===r.person,'定金与合同不匹配')
   }
 }
 for(const row of [...data.cash,...data.voids]){
   check(row.home&&homes.get(row.home.id)===row.home&&(!row.person||people.get(row.person.id)===row.person),'流水关联档案异常')
   if(row.lease){
     const l=leases.get(row.lease)
     check(l&&l.home===row.home&&(!row.person||l.person===row.person),'流水与合同不匹配')
   }
 }
 for(const file of data.files){
   const l=leases.get(file.target)
   check(l||homes.has(file.target)||people.has(file.target)||file.category==='收付凭证'&&[...data.cash,...data.voids].some(x=>x.id===file.target),'附件缺少所属档案')
   if(file.original&&file.original!==file.target)check(l&&(l.who===file.original||l.unit===file.original),'附件与合同不匹配')
 }
}
function inspectBooks(data){
 inspectLinks(data)
 const warnings=[],seen=new Set()
 for(const r of data.cash){
   const key=similarKey(r)
   if(key&&seen.has(key))warnings.push(r.home.name+' · '+r.day+' · 疑似重复'+r.category)
   if(!r.day)warnings.push(r.home.name+' · '+r.category+'收付日待补')
   if(key)seen.add(key)
 }
 for(const id of refundConflicts(data).keys()){
   const x=data.cash.find(c=>c.id===id)
   warnings.push(x.home.name+' · '+x.day+' · 退款早于对应收款，请核对')
 }
 for(const id of commissionConflicts(data)){
   const x=data.cash.find(c=>c.id===id)
   warnings.push(x.home.name+' · '+x.day+' · 已付佣金超过当日应付，请核对收款时间')
 }
 const split=cashRows(data.cash)
 check(split.every(r=>Number.isSafeInteger(r.amount)&&(ledgerGroups.includes(r.category)||(r.type==='expense'&&r.utilityLabel&&r.category==='水电及杂费 / '+r.utilityLabel))),'存在无法归类的流水')
 const a=totals(data.cash),b=totals(split)
 check(Object.keys(a).every(k=>Number.isSafeInteger(a[k])&&a[k]===b[k]),'流水与分项合计不一致')
 return warnings
}
function checkTransaction(e,next){
 if(e.type==='expense'&&e.lease){
   const l=db.leases.find(x=>x.id===e.lease)
   check(l&&e.amount<=payable(l,e.day),'请先补齐租金到账日期，并核对付款日可付佣金')
 }
 if(['refund','void','amend'].includes(e.type)){
   const prior=refundConflicts(db)
   for(const [id,short] of refundConflicts(next))check(short<=(prior.get(id)||0),'退款日期早于对应收款，请核对收款、退款日期及金额')
 }
 inspectBooks(next)
 const prior=commissionConflicts(db)
 check(commissionConflicts(next).every(id=>prior.includes(id)),'变更后佣金将超过付款当日应付，请先核对佣金记录')
 if(['pay','income','refund','book','expense','settle','cancelBook'].includes(e.type))check(e.day&&e.day<=today(),'请填写实际收付日期，不能晚于今天')
 if(e.openDay)check(e.openDay<=today(),'期初收款日期不能晚于今天')
 if(e.type==='void'){
   check(e.day<=today(),'撤销日不能晚于今天')
   const old=next.voids.find(x=>x.id===e.target)
   check(old&&e.day>=old.day,'撤销日不能早于原收付日')
 }
}

function debtRows(l){
 if(!l.dues)l.dues=l.openUtility?[{id:l.id,name:'期初杂费',amount:l.openUtility,day:l.start,opening:true,paid:0,free:0}]:[]
 return l.dues
}
function addDue(l,e){
 debtRows(l).push({id:e.id,day:e.day,name:e.utilityLabel||e.category,amount:e.amount,paid:0,free:0})
}
function outstanding(x){return x.amount-x.paid-x.free}
function applyShares(l,e,reverse=false){
 // V1.2 recorded a pooled payment. Reconstruct its allocation in posting order.
 let shares=e.shares
 if(!shares){
  if(!e.utilPaid)return
  l.legacyShares ||= new Map()
  if(reverse)shares=l.legacyShares.get(e.id)
  else{
   let left=e.utilPaid
   shares=[]
   for(const x of debtRows(l)){
    const paid=Math.min(left,outstanding(x))
    if(paid)shares.push({id:x.id,paid,free:0})
    left-=paid
   }
   l.legacyShares.set(e.id,shares)
  }
 }
 check(Array.isArray(shares)&&new Set(shares.map(x=>x.id)).size===shares.length,'杂费分项重复')
 check(total(shares.map(s=>s.paid))===(e.utilPaid||0),'请核对各项收款')
 for(const s of shares){
  const x=debtRows(l).find(y=>y.id===s.id)
  check(x&&[s.paid,s.free].every(n=>Number.isSafeInteger(n)&&n>=0),'请核对杂费明细')
  check(reverse||!e.shares||x.opening||x.day<=e.day,'收回日期不能早于代付日')
  x.paid+=reverse?-s.paid:s.paid;x.free+=reverse?-s.free:s.free
  check(outstanding(x)>=0&&x.paid>=0&&x.free>=0,'收回与免收合计不能超过剩余金额')
  l.utilities+=(reverse?1:-1)*(s.paid+s.free)
 }
}
function validBusinessDay(s){
 return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&iso(new Date(s))===s
}
function validateRules(rows){
 const standard=['水费','电费','燃气费','宽带费','取暖费','物业费','停车费','垃圾清运费']
 check(Array.isArray(rows)&&rows.length>=standard.length,'费用约定不完整')
 const seen=new Set()
 rows.forEach((x,i)=>{
  check(typeof x.name==='string'&&x.name.trim()&&x.name.length<=24&&!seen.has(x.name)&&(!standard[i]||standard[i]===x.name),'请核对费用名称')
  seen.add(x.name)
  check(['房东付','租客付','不涉及'].includes(x.payer),'请选择费用承担方')
  check(!x.rate||typeof x.rate==='string'&&/^\d{1,7}(\.\d{1,4})?$/.test(x.rate),'请核对参考单价，最多四位小数')
 })
}
function validateReadings(l,rows){
 const prev=[]
 check(Array.isArray(rows),'抄表记录无效')
 let last=l.start
 for(const row of rows){
  check(validBusinessDay(row.day)&&row.day>=last&&(!l.pendingClose||row.day<=l.end)&&['入住','租期中','退租'].includes(row.type),'抄表日期或阶段有误')
  last=row.day
  check(Array.isArray(row.values)&&row.values.length===3&&row.values.some(v=>v!=null),'读数不完整')
  row.values.forEach((n,i)=>{
   if(n===null)return
   check(Number.isSafeInteger(n)&&n>=0&&n<1e12&&(!prev[i]||row.type!=='入住'&&prev[i].type!=='退租'&&n>=prev[i].values[i]),'请核对读数顺序')
   prev[i]=row
  })
 }
}
function validateCheckout(l,e){
 const items=e.utilityItems??[]
 check(Array.isArray(items)&&new Set(items.map(x=>x.name)).size===items.length,'退租费用重复')
 for(const x of items){
  check(typeof x.name==='string'&&x.name.trim()&&[x.due,x.advance].every(n=>Number.isSafeInteger(n)&&n>=0),'退租费用无效')
  check(x.waived?x.due>x.advance&&x.amount===0:x.due-x.advance===x.amount,'退租差额不符')
 }
 check(total(items.map(x=>x.amount))===(e.utilityNet??0),'退租费用合计不符')
 if(e.exitValues?.some(x=>x!=null)){
  const rows=(l.readings||[]).map(x=>x.type!=='退租'?x:{...x,values:x.values.map((v,i)=>e.exitValues[i]==null?v:null)}).filter(x=>x.values.some(n=>n!=null))
  rows.push({day:e.day,type:'退租',values:e.exitValues})
  validateReadings(l,rows)
  l.readings=rows
 }
}

function utilityDefaults(){
 return ['水费','电费','燃气费','宽带费','取暖费','物业费','停车费','垃圾清运费'].map((name,i)=>({name,payer:i<2?'租客付':'不涉及',include:false}))
}
