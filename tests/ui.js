;(async()=>{
const wait=async fn=>{for(let i=0;i<150;i++){if(fn())return;await new Promise(r=>setTimeout(r,40))}throw Error('timeout '+document.body.innerText.slice(0,350))}
try{
 await wait(()=>db&&$('nav').children.length)
 async function fill(t,fields){
   edit(t)
   const f=$('form')
   for(const [k,v] of Object.entries(fields)){
     const x=f.elements.namedItem(k);x.value=v;x.dispatchEvent(new Event('input',{bubbles:true}))
   }
   f.requestSubmit()
   await wait(()=>!busy)
   check(!$('modal').open,'form failed '+t+' '+$('err').textContent)
 }
 if(!events.length){
   await fill('home',{name:'海景公寓 1201',city:'示例市'})
   await fill('person',{name:'Alex',contact:'test',cats:'2'})
   await fill('book',{amount:'3000',day:'2026-11-25'})
   await fill('lease',{amount:'4000',day:'2026-12-14',start:'2026-12-14',end:'2027-12-13',deposit:'5000',book:db.bookings[0].id})
   await fill('pay',{day:'2026-12-14',rent:'6000'})
 }
 check(db.leases[0].held===500000&&db.leases[0].next.left===600000,'lease')
 for(let i=0;i<7;i++){go(i);if(rows.length)selectRow(0)}
 go(5);check(rows.length===2,'cash')
 await call({result:'PASS'})
}catch(e){await call({result:String(e)+' '+e.stack})}
})()
