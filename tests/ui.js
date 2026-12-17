;(async()=>{
const wait=async fn=>{for(let i=0;i<150;i++){if(fn())return;await new Promise(r=>setTimeout(r,40))}throw Error('timeout '+document.body.innerText.slice(0,350))}
try{
 await wait(()=>db&&$('nav').children.length)
 async function fill(t,fields){
   edit(t)
   const f=$('form')
   for(const [k,v] of Object.entries(fields)){
     const x=f.elements.namedItem(k);if(k==='pets12')x.checked=v==='1';else x.value=v;x.dispatchEvent(new Event('input',{bubbles:true}))
   }
   if(t==='lease'){
     const transfer=new DataTransfer()
     transfer.items.add(new File(['%PDF-1.4\n%%EOF'], 'test.pdf',{type:'application/pdf'}))
     $('leasePDF').files=transfer.files
   }
   if(t==='lease'){
     const field=k=>f.elements.namedItem(k)
     check(!field('day').required&&!field('day').value&&field('agent').disabled,'optional')
     field('broker12').value='1';field('broker12').dispatchEvent(new Event('input',{bubbles:true}))
     check(!field('agent').disabled,'show agent')
     field('agent').value='Agent'
     field('broker12').value='0';field('broker12').dispatchEvent(new Event('input',{bubbles:true}))
     check($('urEditor'),'fee settings')
   }
   f.requestSubmit()
   await wait(()=>!busy)
   check(!editingPage&&!$('modal').open,'form failed '+t+' '+$('err')?.textContent)
 }
 if(!events.length){
   await fill('home',{name:'海景公寓 1201',city:'示例市'})
   await fill('person',{name:'Alex',contact:'test',pets12:'1',petKind:'猫',petCount:'2'})
   await fill('book',{amount:'3000',day:'2026-11-25'})
   await fill('lease',{amount:'4000',start:'2026-12-14',end:'2027-12-13',deposit:'5000',book:db.bookings[0].id})
   await fill('pay',{day:'2026-12-14',rent:'6000'})
 }
 check(db.leases[0].held===500000&&db.leases[0].next.left===(db.leases[0].openRent?590000:600000),'lease')
 for(let i=0;i<7;i++){go(i);if(rows.length)selectRow(0)}
 for(const pg of [1,2]){
   go(pg);clearAll()
   const row=document.querySelector('#list tr.dataRow')
   row.click()
   const pane=$('pane'),contract=pane.querySelector('.contractLink')
   check(!pane.querySelector('.paneHead')&&contract,'compact profile '+pg)
   check(!contract.title&&contract.querySelector('.entryArrow svg'),'contract arrow')
   if(pg===1){
     const a=pane.querySelector('.expenseShortcut'),b=pane.querySelector('.uploadAction')
     check(a.classList.contains('box')&&b.classList.contains('box'),'equal actions')
     a.click()
     check($('modal').open&&$('form').elements.namedItem('unit').value===db.homes[0].id,'linked expense')
     $('modal').close()
   }
   contract.click()
   check(pane.querySelector('.leaseNumber')?.textContent===db.leases[0].number,'contract number')
   pane.querySelector('.paneHead button').click()
   check(pane.querySelector('.contractLink'),'return to profile')
   row.click()
   check(!st().trail.length,'row closes profile')
 }
 go(5);clearAll();check(rows.length===(db.leases[0].openRent?5:3),'cash')
 sortBy(5)
 const th=document.querySelector('#list .amountHead'),td=document.querySelector('#list td.num')
 const right=el=>el.getBoundingClientRect().right-parseFloat(getComputedStyle(el).paddingRight)
 check(Math.abs(right(th)-right(td))<1,'money alignment')
 filter('ledgerCategory','押金');check(rows.length===1&&rows[0].r.amount===200000,'category')
 clearAll()
 go(2);selectRow(0);check($('pane').innerText.includes('合同附件'),'tenant files')
 follow(db.leases[0].id,2);check($('pane').innerText.includes('test.pdf'),'lease files')
 check(db.people[0].pet==='猫 × 2'&&db.files[0].name==='test.pdf'&&db.files[0].target===db.leases[0].id,'pdf and pet')
 check(db.leases[0].signedOn===''&&!db.leases[0].agent&&utilityFor(db.leases[0]).fees[0].payer==='租客付','contract')
 findAll()
 check($('hits').innerText.includes('最近'),'recent')
 $('finder').value='签约';$('finder').oninput()
 $('hits').querySelector('button.chosen').click()
 check(editingPage&&$('leasePDF'),'quick lease')
 endEditor()
 go(4);filter('tab',5);filter('tab',6);clearAll()
 const lease=db.leases[0]
 if(!lease.openRent){
   const {pdf12,...old}=events.find(e=>e.type==='lease')
   const amend={...old,id:uuid(),type:'amend',target:lease.id,openRent:10000,openDay:''}
   checkTransaction(amend,replay([...events,amend]))
   apply(await commitRecord(amend))
   go(5);filter('tab',3)
   check(rows.length===1,'find opening')
   selectRow(0);dateOpening(lease.id)
   $('openDate').value='2026-12-14'
   $('modal').querySelector('button.primary').click()
   await wait(()=>!busy)
   check(!$('modal').open&&db.files.length===1&&db.cash.length===3&&db.leases[0].openDay==='2026-12-14','date saved '+($('err')?.textContent||''))
   await fill('expense',{unit:lease.unit,category:'物业费',amount:'110',vendor:'甲'})
 }
 const x=db.cash.find(r=>r.type==='expense')
 repeatExpense(x.id)
 const fields=$('form').elements
 check(!fields.namedItem('amount').value&&fields.namedItem('vendor').value==='甲'&&fields.namedItem('category').value==='物业费','repeat expense')
 $('modal').close()
 edit('expense')
 check($('urButton')&&$('urParent'),'utility menu')
 await call({result:'PASS'})
}catch(e){await call({result:String(e)+' '+e.stack})}
})()
