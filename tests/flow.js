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
