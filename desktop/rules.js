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
  for(let i=0;;i++){
    const from=month(e.start,i)
    if(from>e.end)break
    let next=month(e.start,i+1),until=plus(next,-1)
    if(!cycle||i%cycle===0)bills.push({due:from,amount:0})
    let b=bills[bills.length-1]
    b.end=until>e.end?e.end:until
    b.amount+=cycle?Math.round(e.amount*((Date.parse(b.end)-Date.parse(from))/86400000+1)/((Date.parse(next)-Date.parse(from))/86400000)):e.amount
    if(!cycle){b.end=e.end;break}
  }
  return bills
}
const total=arr=>arr.reduce((s,x)=>s+x,0)
const remaining=l=>total(l.bills.map(b=>b.amount))-l.rent
function replay(events){
  const homes=[],people=[],leases=[],cash=[],bookings=[],seen=new Set()
  for(const e of events){
    check(e.v===1&&!seen.has(e.id),'数据版本不兼容或操作重复')
    seen.add(e.id)
    if(e.type==='home'||e.type==='person'){
      check(e.name,'请填写名称')
      if(e.type==='home'){
        check(e.city&&!homes.some(h=>h.city===e.city&&h.name===e.name),'请填写城市和同城唯一的房源名称')
        homes.push(e)
      }else{check(e.contact,'请填写电话或微信');people.push(e)}
      continue
    }
    if(e.type==='lease'||e.type==='book'){
      const home=homes.find(h=>h.id===e.unit),person=people.find(h=>h.id===e.who)
      check(home&&person,'请先建立房源和租客')
      if(e.type==='book'){
        check(e.amount>0,'定金须大于 0')
        bookings.push({...e,home,person,used:false})
        cash.push({...e,home,person,category:'定金'})
      }else{
        const bills=plan(e)
        check(!leases.some(l=>l.unit===e.unit&&l.start<=e.end&&l.end>=e.start),'该房源的租期重叠')
        let held=0
        if(e.book){
          const b=bookings.find(b=>b.id===e.book&&!b.used&&b.unit===e.unit&&b.who===e.who)
          check(b&&b.day<=e.day,'请核对定金所属房源、租客及日期')
          check(b.amount<=e.deposit,'此版本仅支持定金全额转入押金，定金不能超过合同押金')
          b.used=true;held=b.amount
        }
        leases.push({...e,home,person,bills,rent:0,held})
      }
      continue
    }
    check(e.type==='pay','无法识别操作')
    const l=leases.find(l=>l.id===e.lease)
    check(l&&e.day>=l.day,'收款日期不能早于签约日')
    check(e.rent>=0&&e.security>=0&&e.rent+e.security>0,'请输入收款金额')
    check(e.rent<=remaining(l)&&e.security<=l.deposit-l.held,'收款超过剩余租金或待补押金')
    l.held+=e.security;l.rent+=e.rent
    cash.push({...e,home:l.home,person:l.person,category:[e.rent?'租金':'',e.security?'押金':''].filter(Boolean).join(' + '),amount:e.rent+e.security})
  }
  for(const l of leases){
    let credit=l.rent
    for(const b of l.bills){b.paid=Math.min(credit,b.amount);credit-=b.paid;b.left=b.amount-b.paid}
    l.next=l.bills.find(b=>b.left)
  }
  return {homes,people,leases,cash:cash.reverse().sort((a,b)=>b.day.localeCompare(a.day)),bookings}
}
