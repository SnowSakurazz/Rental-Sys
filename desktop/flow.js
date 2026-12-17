// Each work item identifies its source record and, for payments, the intended component.
function tasks(){
 const items=[],d=today()
 function task(r,group,label,date,amount,title,action,priority){
   items.push({r,group,title,action,priority,date,key:r.id+':'+label,
     cells:[label,r.home.name,r.person.name,date||'—',amount==null?'—':money(amount)]})
 }
 for(const l of db.leases){
   if(l.cancelled)continue
   const editFor=(type,part='')=>"edit('"+type+"','"+l.id+"',0,'"+part+"')"
   if(l.pendingClose){
     task(l,2,'待核算',l.end,null,'退租核算',editFor('close'),2)
   }else if(l.closed){
     if(!l.settled)task(l,2,l.balance>0?'退租待退':'退租待补',l.end,Math.abs(l.balance),l.balance>0?'登记退款':'登记补收',editFor('settle'),1)
   }else{
     const due=l.next?.due
     if(due&&lead(l)!=='未到期'){
       const cutoff=due<d?d:due,amount=total(l.bills.filter(b=>b.due<=cutoff).map(b=>b.left))
       task(l,1,due<d?'租金逾期':due===d?'今日租金':'近期租金',due,amount,'收租金',editFor('pay','rent'),due<d?0:due===d?2:5)
     }
     if(depositDue(l)>0)task(l,1,'押金待补',l.start,depositDue(l),'收押金',editFor('pay','security'),3)
     if(l.utilities)task(l,1,'杂费待收',null,l.utilities,'收杂费',editFor('pay','utilPaid'),3)
     if(l.end<=plus(d,+(db.prefs.expire||30))){
       const expired=l.end<d
       task(l,3,expired?'到期待确认':l.end===d?'今日到期':'即将到期',l.end,null,expired?'确认退租':'查看合同',expired?editFor('depart'):'',expired?2:5)
     }
     if(l.start>d&&l.start<=plus(d,+(db.prefs.arrival||3)))task(l,3,'即将入住',l.start,null,'查看合同','',5)
   }
   if(payable(l))task(l,2,'佣金待付',l.signedOn===''?null:l.day,payable(l),'登记支付',editFor('expense'),4)
 }
 for(const b of db.bookings)if(!b.used)task(b,3,'定金待分配',b.arrival,b.balance,'登记签约',"edit('lease','"+b.id+"')",b.arrival&&b.arrival<=plus(d,+(db.prefs.arrival||3))?2:6)
 return items.sort((a,b)=>a.priority-b.priority||(a.date||'z').localeCompare(b.date||'z'))
}
function matches({r,cells}){
 const h=r.home||r,s=st()
 return (!s.owner||h.owner===s.owner)&&(!s.city||h.city===s.city)&&
 [...cells,h.city,r.number,r.note,r.agent,r.contact].join(' ').toLowerCase().includes(s.q.trim().toLowerCase())
}
const openDebt=l=>!l.closed&&(l.next||depositDue(l)>0||l.utilities)
const collection=l=>openDebt(l)?'登记收款':'查看合同'
const rowKey=x=>x?.key||x?.r.id||''
function rowButton(x,i){
 const {r}=x
 if(r.type==='home'||r.type==='person'){
   return '<div class="flex rowActions">'+
     button('编辑',"edit('profile','"+r.id+"')",'act editAction')+moreActions(archiveControl(r)+button('删除',"requestDelete('"+r.id+"')",'quiet warn removeHome'))+'</div>'
 }
 let title=x.title,action=x.action
 if(page===4&&x.settlement){title=r.balance>0?'登记退款':'登记补收';action="edit('settle','"+r.id+"')"}
 else if(page===4&&st().tab===7){title='登记佣金';action="edit('expense','"+r.id+"')"}
 else if(page===4&&openDebt(r)){
   const part=st().tab===3?'utilPaid':st().tab===4?'security':st().tab===1?'late':st().tab>=5?'rent':''
   title=({utilPaid:'收杂费',security:'收押金',late:'收逾期租金',rent:'收租金'})[part]||collection(r)
   action="edit('pay','"+r.id+"',0,'"+part+"')"
 }
 if(page===6&&!r.used){title='登记签约';action="edit('lease','"+r.id+"')"}
 const extra=page===3&&!r.closed?button('编辑',"edit('amend','"+r.id+"')",'act editAction'):''
 return extra+(action?button(title,''+action,'act do'):'')
}
function toggleRecord(i){
 const same=st().selected===rowKey(rows[i])&&st().trail?.length
 selectRow(same?-1:i)
}
function selectRow(i){
 if(page===5)cashDesk.reveal(i)
 const x=rows[i]
 if(x)ledgerState.visit(x.r.id)
 Object.assign(st(),{selected:rowKey(x),trail:x?[{id:x.r.id,tab:0}]:[],receipt:''})
 drawPane()
}
function follow(id,tab=0){
 ledgerState.visit(id)
 const trail=st().trail||=[]
 trail.push({id,tab})
 st().receipt=''
 drawPane()
}
function drawPane(){pane(true);$('pane').scrollTop=0}
function stepBack(){
 if(st().trail?.length>1){st().trail.pop();st().receipt='';drawPane()}
 else selectRow(-1)
}
function detailTab(tab){st().trail.at(-1).tab=tab;drawPane()}
function linkTo(id,text,tab=0){
 return button(esc(text)+'　›',"follow('"+id+"',"+tab+")",'relation')
}
function record(id){
 return [...db.homes,...db.people,...db.leases,...db.cash,...db.bookings,...db.voids].find(x=>x.id===id)
}
function requestDelete(id){
 if(record(id).type==='person'){
   if(linkedPerson(id,events))popup('保留租客历史','<p>该租客关联过合同、定金或附件，不能删除。结清后可在「资料」中归档。</p>'+button('查看租客资料',"closeModal();follow('"+id+"',2)",'box'))
   else edit('deletePerson',id)
   return
 }
 if(linkedHome(id,events)){
   popup('保留房源历史','<p>'+esc(record(id).name)+' 已有关联业务或附件，不能删除。</p>'+button('查看房源与归档',"closeModal();follow('"+id+"',0)",'box'))
 }else edit('deleteHome',id)
}
function afterSave(e){
 if(['deleteHome','deletePerson'].includes(e.type))for(const state of states){
   if(state.selected===e.target)state.selected=''
   state.trail=state.trail?.filter(x=>x.id!==e.target)||[]
 }
 const cash=db.cash.find(t=>t.id===e.id)
 const id=['pay','settle','refund'].includes(e.type)?e.lease:cash?.id||e.lease||e.target||e.id
 const r=record(id),s=st()
 if(page===4&&cash&&['settle','expense','pay','refund','income'].includes(e.type)){
   Object.assign(s,{trail:[],selected:'',receipt:''})
   render()
   toast(labels[e.type]+' · 已保存　'+money(cash.amount))
   return
 }
 for(const state of states)state.receipt=''
 if(r){
   if(e.type==='profile'&&[1,2].includes(page)&&s.trail?.at(-1)?.id!==id){
     s.trail=[]
     s.selected=id
   }
   if(!s.trail?.length)s.selected=id
   const trail=s.trail||=[]
   if(trail.at(-1)?.id!==id)trail.push({id,tab:0})
   else if(e.type!=='adjust')trail.at(-1).tab=0
   s.receipt='<div class=receipt role=status>✓ '+labels[e.type]+' · 已保存'+(cash?'　'+money(cash.amount):'')+(cash&&cash.id!==id?linkTo(cash.id,'查看本笔流水'):'')+'</div>'
 }
 render();$('pane').scrollTop=0
 if(inlineHost)revealRecord(inlineHost.previousElementSibling)
 if(!r)toast(labels[e.type]+' · 已保存')
}
function timeline(r){
 const items=cashRows(db.cash).filter(t=>t.home.id===r.id||t.person?.id===r.id||t.lease===r.id||t.utilityLease===r.id)
 const header='<div class="flowColumns flowHead"><span>收付日期</span><span>分类</span><span>来源</span><span>收付金额</span></div>'
 const list=items.map(t=>button('<span>'+(t.day||'日期待补')+'</span><span>'+esc(t.category)+'</span><span>'+esc(t.origin)+'</span><strong class="'+(t.amount<0?'warn':'')+'">'+money(t.amount)+'</strong><span aria-hidden="true">›</span>',"follow('"+t.id+"')",'flowColumns flowEntry')).join('')
 return (items.length?'<div class="flowList">'+header+list+'</div>':'<p>暂无收付记录</p>')+(r.book?linkTo(r.book,'签约前定金 · 查看原收款'):'')
}
// A contract can have an unpaid installment today and another in the future.
function rentOverview(r){
 const d=today(),due=r.bills.filter(b=>b.left&&b.due<=d)
 const future=r.bills.find(b=>b.left&&b.due>d)
 const overdue=due.some(b=>b.due<d)
 let title=due.length?'到期待收租金':future?'下次应收 · '+future.due:'租金已收齐'
 let note=''
 if(due.length){
   note=overdue?'最早逾期 '+due[0].due:'今天到期'
   if(due.length>1)note+=' · 共 '+due.length+' 期'
   if(future)note+='<br>下次应收 '+future.due+'　'+money(future.left)
 }else if(future)note='租期 '+future.from+' 至 '+future.end
 return '<div class="rentFocus"><b class="'+(overdue?'warn':'')+'">'+title+'</b>'+(note?'<p>'+note+'</p>':'')+'</div>'
}
const planButton=r=>button('收租计划 ↗',"openPlan('"+r.id+"')",'planBtn')
function billState(b,d,closed){
 if(closed)return ['已退租','muted']
 if(!b.amount)return ['免租','good']
 if(!b.left)return ['已收齐','good']
 if(b.due<d)return [b.paid?'部分收款 · 逾期':'已逾期','warn']
 if(b.due===d)return [b.paid?'部分收款 · 今日到期':'今日到期','']
 return [b.paid?'部分收款':'未到期','']
}
function openPlan(id,changed=-1){
 const r=db.leases.find(l=>l.id===id)
 if(!r||r.cancelled)return
 const sheet=$('planSheet'),d=today(),feesDue=total(r.bills.map(b=>b.amount))
 const openNow=total(r.bills.filter(b=>b.due<=d).map(b=>b.left))
 const metrics=[['应计租金',feesDue],['已分配租金',total(r.bills.map(b=>b.paid))]]
 if(!r.closed)metrics.push(['到期待收',openNow],['未来待收',feesDue-r.rent-openNow])
 const body=r.bills.map((b,i)=>{
   const [label,style]=billState(b,d,r.closed)
   const action=!r.closed&&b.left?button('调整',"edit('adjust','"+id+"',"+i+")",'box'):'—'
   const notes=b.changes.map(c=>'原应收日 '+c.due+'　原金额 '+money(c.amount)+'　'+esc(c.reason))
   if(!i&&r.discount)notes.unshift('首期减免 '+money(r.discount))
   if(r.closed&&!r.pendingClose&&b.beforeClose!==b.amount)notes.push('退租核算前 '+money(b.beforeClose))
   return '<tr id="inst-'+i+'" class="'+(i===changed?'changed':b===r.next?'nearest':'')+'"><td>'+(i+1)+'</td><td>'+b.from+' 至 '+b.end+'</td><td>'+b.due+'</td><td>'+money(b.amount)+'</td><td>'+money(b.paid)+'</td><td><b>'+(r.closed?'—':money(b.left))+'</b></td><td class="'+style+'">'+label+'</td><td>'+action+'</td></tr>'+
    (notes.length?'<tr class=adjustNotes><td></td><td colspan=7>'+notes.join('<br>')+'</td></tr>':'')
 }).join('')
 sheet.innerHTML='<div class="flex between planHead"><h2 id=planTitle>收租计划</h2>'+button('关闭 ×',"closePlan()",'')+'</div>'+
  '<div class="planUnit flex between"><b>'+esc(r.home.name)+'　·　'+esc(r.person.name)+'</b><span>'+r.start+' 至 '+r.end+'</span></div>'+
  '<div class=planTotals>'+metrics.map(([name,value])=>'<div>'+name+'<strong>'+money(value)+'</strong></div>').join('')+'</div>'+
  '<div class=planScroll><table class=rentTable><thead><tr>'+['期次','租金覆盖日期','应收日','应收','已分配','待收','状态','操作'].map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>'+
  '<p role=status>'+(changed>=0?'第 '+(changed+1)+' 期已更新。':'')+(r.closed?'已退租，按最终应计租金分配。实际补缴或退还请查看合同流水。':'已分配含期初租金和定金抵租。调整只修改应收日或金额，不产生流水。')+'</p>'
 if(!sheet.open)sheet.showModal()
 const index=changed>=0?changed:r.bills.indexOf(r.next)
 const row=sheet.querySelector?.('#inst-'+Math.max(index,0))
 if(row)sheet.querySelector('.planScroll').scrollTop=Math.max(0,row.offsetTop-92)
}
function leaseAction(r,type,label,cls='box',part=''){
 return button(label,"edit('"+type+"','"+r.id+"',0,'"+part+"')",cls)
}
const noticeAction=r=>r.next?button('生成催租图',"reminder('"+r.id+"')",'box'):''
const actionGrid=actions=>actions?'<div class="leaseActions">'+actions+'</div>':''
function commissionSummary(r){
 if(!r.agent)return ''
 const quarters=r.commissionPlan==='quarters'
 const progress=quarters?Math.min(4,r.rentReceipts.filter(d=>d).length)+' / 4 次':'一次支付'
 return '<details class="agentSummary"><summary><span>中介 · '+esc(r.agent)+'</span><b>'+
   ('佣金 '+money(r.commission))+'</b></summary>'+
   (r.mode==='percent'?line('计算方式',money(r.amount)+' × '+r.fee/100+'%'):'')+
   line(quarters?'有效收租次数':'付款方式',progress)+line('已付佣金',money(r.agentPaid))+'</details>'
}
// Contract terms and end-of-lease settlement live here. All regular payments
// use the same collection view, reached by stable lease ID, never by tenant name.
function openSettlement(id){
 const l=db.leases.find(x=>x.id===id)
 if(!l?.closed||l.settled)return
 Object.assign(states[4],{tab:l.balance>0?7:0,q:'',owner:'',city:'',scroll:0,selected:l.balance>0?id+'/return':id,trail:[{id,tab:0}],receipt:''})
 go(4)
 if(inlineHost)revealRecord(inlineHost.previousElementSibling)
}
function openCollection(id,commission=false){
 const l=db.leases.find(x=>x.id===id)
 if(!l||l.cancelled||(l.closed&&!payable(l)))return
 Object.assign(states[4],{tab:l.closed||commission?7:openDebt(l)?0:2,q:'',owner:'',city:'',scroll:0,selected:id,trail:[{id,tab:0}],receipt:''})
 go(4)
 if(inlineHost)revealRecord(inlineHost.previousElementSibling)
}
function leaseStage(l){
 return l.cancelled?'已作废':l.closed?lead(l):l.start>today()?'未起租':l.end<today()?'到期待确认':'履行中'
}
function contractIntro(r){
 const signed=r.signedOn===undefined?r.day:r.signedOn
 const field=(key,value)=>'<dt>'+key+'</dt><dd>'+value+'</dd>'
 return '<div class="contractIntro"><div class="contractHeading">'+linkTo(r.home.id,r.home.name)+
   statusBadge(leaseStage(r))+'</div><dl>'+
   field('租客',linkTo(r.person.id,r.person.name))+
   field('租期','<time>'+esc(r.start)+'</time> 至 <time>'+esc(r.end)+'</time>')+
   (signed?field('签约日','<time>'+esc(signed)+'</time>'):'')+
   field('合同编号','<span class="contractRef"><span class="leaseNumber">'+esc(r.number)+'</span>'+copyField(r.id,'number')+'</span>')+
   '</dl>'+'</div>'
}
const contractTools=html=>'<div class="leaseActions contractTools" role="group" aria-label="合同操作">'+html+'</div>'
function contractSummary(r){
 const files=contractFilesLink(r)
 if(r.cancelled)return (files||contractFilesLink(r,true))+line('已作废',r.reason)
 const action=(type,label,cls)=>leaseAction(r,type,label,cls)
 const rate={month:'月租',year:'年租',day:'日租',fixed:'整期租金'}[r.basis||(+r.cycle?'month':'fixed')]
 const cycle={0:'一次付清',1:'月付',3:'季付',6:'半年付',12:'年付'}[r.cycle]
 let h='',actions='',extra=''
 if(r.sentDeposit)h+=line('已转至续约合同',money(r.sentDeposit))
 if(r.transfer)h+=line('原合同转入押金',money(r.transfer.amount))
 if(r.pendingClose){
   h+=line('实际退租日',r.end)+line('原到期日',r.plannedEnd)+line('已收租金',money(r.rent))+line('押金及留抵',money(r.held+r.credit))
   if(r.depart.note)h+=line('退租说明',r.depart.note)
   return h+debtSummary(r)+contractTools(action('close','退租核算','primary')+(files||contractFilesLink(r,true)))
 }
 if(r.closed){
   h+=line(r.settled?'已结清':r.balance>0?'待退还':'待补收',money(r.settled?0:Math.abs(r.balance)))
   if(!r.settled)actions+=button(r.balance>0?'前往待付款 ↗':'前往待收款 ↗',"openSettlement('"+r.id+"')",'box')
   actions+=button('退租结算单',"issueDoc('"+r.id+"')",'box')
   h+=line('最终租金',money(r.finalDue))
   if(r.close.extension)h+=line('延期租金',money(r.close.extension))
   if(r.close.utility||r.close.damage)h+=line('额外欠费 / 损坏',money(r.close.utility)+' / '+money(r.close.damage))
   h+=utilityLines(r.close).map(x=>line(...x)).join('')
   if(r.close.returnMeter)h+=line('退表内预付',money(r.close.returnMeter))
   if(r.plannedEnd!==r.end)h+=line('原到期日',r.plannedEnd)
   if(r.close.note)h+=line('退租说明',r.close.note)
 }else{
   h+=line(rate+' · '+cycle,money(r.amount))+line('合同押金',money(r.deposit))
   if(+r.advance)h+=line('收租约定','提前 '+r.advance+' 天')
   if(r.discount)h+=line('首期减免',money(r.discount))
   if(page!==3||st().selected!==r.id)actions+=action('amend','编辑合同')
   if(!r.successor)actions+=action('lease','续签')
   if(r.start<=today())extra+=action('depart',r.end<today()?'确认退租':'结束合同')
 }
 if(r.book)h+=linkTo(r.book,'定金转押金 '+money(r.converted)+' · 转租金 '+money(r.bookRent||0))
 h+=debtSummary(r)+commissionSummary(r)
 actions+=planButton(r)
 if(!r.closed||payable(r))actions+=button(r.closed?'支付佣金 ↗':'前往待收款 ↗',"openCollection('"+r.id+"')",'box')
 return h+contractTools(actions+(files||contractFilesLink(r,true))+extra)
}
function collectionSummary(r,menu,commissionTask=false){
 if(commissionTask)return line('中介',r.agent)+line('当前应付',money(payable(r)))+actionGrid(leaseAction(r,'expense','登记佣金','primary'))+button('前往待付款 ↗',"openCollection('"+r.id+"',true)",'relation rentJump')
 if(page===4){
   const x=rows.find(t=>rowKey(t)===st().selected)
   if(x?.settlement)return line('退租日期',r.end)+line(r.balance>0?'应退租客':'应收补款',money(Math.abs(r.balance)))+actionGrid(leaseAction(r,'settle',r.balance>0?'登记退款':'登记补收','primary'))
   if(outbox())return line('中介',r.agent)+line('约定佣金',money(r.commission))+line('已付佣金',money(r.agentPaid))+line('当前应付',money(payable(r)))+(payable(r)?actionGrid(leaseAction(r,'expense','登记佣金','primary')):'')
 }
 const due=total(r.bills.filter(b=>b.due<=today()).map(b=>b.left))
 const deposit=r.closed?0:depositDue(r)
 const item=(label,value,control)=>'<div class="collectItem"><span>'+esc(label)+'</span><strong>'+money(value)+'</strong>'+control+'</div>'
 let main=true
 const pay=(part,label)=>{const primary=main;main=false;return leaseAction(r,'pay',part==='utilPaid'?'收回杂费':label,primary?'primary':'box',part)}
 let h=r.closed?line('租期状态',lead(r)):rentOverview(r)
 let actions='',extra=''
 if(!r.closed){
   if(r.next)h+=item(due?'到期租金':'可提前收取',due||r.next.left,pay('rent',due?'收租金':'提前收款'))
   if(deposit)h+=item('待补押金',deposit,pay('security','收押金'))
   if(r.utilities)h+=item('待收杂费',r.utilities,pay('utilPaid','收回 / 免收'))+debtSummary(r)
   if([r.next,deposit,r.utilities].filter(Boolean).length>1)actions+=leaseAction(r,'pay','合并收款')
   if(page===4)actions+=noticeAction(r)
   
   if(r.credit)extra+=leaseAction(r,'credit',labels.credit)
 }
 if(!r.closed){
   h+=line('实收租金',money(r.rent))
   if(r.held)h+=line('持有押金',money(r.held))
   if(r.credit)h+=line('留抵余额',money(r.credit))
 }
 if(page===0)return h+button('前往待收款 ↗',"openCollection('"+r.id+"')",'relation rentJump')
 menu.push(extra)
 return h+actionGrid(actions)
}

function contractFilesLink(l,showEmpty=false){
 const count=db.files.filter(f=>f.target===l.id&&f.category==='合同').length
 if(!count&&!showEmpty)return ''
 const inside=st().trail?.at(-1)?.id===l.id
 return button(count?'合同附件 · '+count+' 份　›':glyph('upload')+'添加合同附件',count?(inside?'detailTab(2)':"follow('"+l.id+"',2)"):"attach('"+l.id+"')",count?'relation contractFiles':'box uploadAction')
}
function contractEntry(l,forHome){
 const status=l.cancelled?'已作废':l.closed?lead(l):active(l)?'在租':l.start>today()?'待入住':'已到期'

 const title=esc(forHome?l.person.name:l.home.name)
 return '<div class="contractEntry"><button type="button" class="contractLink" data-unit="follow(&quot;'+l.id+'&quot;)">'+
   '<span class="contractName"><span class="contractTitle">'+title+'</span>'+statusBadge(status)+'</span><span class="contractDates">'+esc(l.number)+' · '+esc(l.start)+' 至 '+esc(l.end)+'</span><span class="entryArrow"><span>查看合同</span><svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16"><path d="M5 3l5 5-5 5" stroke="currentColor" stroke-width="2.5" fill="none"/></svg></span></button>'+contractFilesLink(l)+'</div>'
}
function archiveControl(r){
 const name=r.type==='home'?'房源':'租客'
 return button(glyph(r.archived?'restore':'archive')+(r.archived?'恢复':'归档')+name,"edit('archive','"+r.id+"')",'box archiveAction')
}
function archiveSummary(r,compact=false){
 const related=x=>x.unit===r.id||x.who===r.id
 const leases=db.leases.filter(related).reverse()
 const bookings=db.bookings.filter(b=>related(b)&&!b.used)
 const current=leases.find(l=>!l.cancelled&&active(l))||leases.find(l=>!l.cancelled&&!l.closed)||leases.find(l=>!l.cancelled&&!l.settled)
 let h=r.type==='home'?(compact?'':line('城市 / 类型',r.city+' · '+r.kind)):'<dl class="tenantFacts"><div><dt>联系方式</dt><dd>'+esc(r.contact||'—')+(r.contact?copyField(r.id,'contact'):'')+'</dd></div><div><dt>宠物</dt><dd>'+esc(r.pet||'—')+'</dd></div></dl>'

 if(r.type==='home'){
   const hidden=i=>viewPrefs[layoutKey()]?.[i]?.hide
   if(compact&&hidden(1))h+=line('城市',r.city)
   if(compact&&hidden(2))h+=line('类型',r.kind)
   if(!compact||hidden(4))h+=line('出租状态',homeState(r))
   if(r.defaultRent)h+=line('参考月租',money(Math.round(Number(r.defaultRent)*100)))
   if(r.defaultCycle)h+=line('默认付款',({'0':'一次付清','1':'月付','3':'季付','6':'半年付','12':'年付'})[r.defaultCycle])
   h+=moreDetails(r)
 }
 for(const b of bookings)h+=linkTo(b.id,'待分配定金 · '+b.person.name+' '+money(b.balance))
 let quick=''
 if(!r.archived&&r.paused!=='yes'){
   if(!db.people.some(p=>!p.archived))quick+=add('person','primary')
   else if(!db.homes.some(p=>!p.archived))quick+=add('home','primary')
   else if(!current&&!bookings.length)quick+=add('lease','primary',r.id)+add('book','box',r.id)
 }
 if(!r.archived&&r.type==='home')quick+=button(glyph('plus')+'记支出',"edit('expense','"+r.id+"')",'box expenseShortcut')
 if(r.type==='home')h+=attachmentBlock(r,quick)
 else if(quick)h+='<div class="profileActions">'+quick+'</div>'
 if(current)leases.unshift(...leases.splice(leases.indexOf(current),1))
 h+='<section class="relatedLeases"><h3>相关合同 <span>'+leases.length+' 份</span></h3>'+
   (leases.length?leases.map(l=>contractEntry(l,r.type==='home')).join(''):'<p>暂无合同</p>')+'</section>'
 return h
}
function transaction(r){
 const parts=cashRows([r])
 let h=line('收付日',r.day||'日期待补')+(r.recordedAt?line('录入时间',historyTime(r.recordedAt)):'')+line('来源',origin(r))+line('方式',r.method||'未记录')
 if(parts.length>1)h+=line('整笔金额',money(r.amount))+'<p>以下明细属于同一笔收款，撤销会同时撤销所有分项。</p>'
 h+=parts.map(t=>line(t.category,money(t.amount))).join('')
 let actions='',links='',files=''
 if(!r.voidDay){
   if(r.day&&(r.amount>0||['settle','refund','cancelBook'].includes(r.type)))actions+=button(documentData(r).title,"issueDoc('"+r.id+"')",'box')
   if(r.type!=='opening'){
     actions+=button('添加凭证',"proofPicker('"+r.id+"')",'box')
     files=proofFiles(r.id)
   }
 }
 if(r.repair)h+=line('维修项目',r.repair)
 if(r.repairPhone)h+=line('维修联系电话',r.repairPhone)
 if(r.vendor)h+=line('交易对象',r.vendor)
 if(r.note)h+=line('备注',r.note)

 if(r.voidDay)h+=line('撤销日',r.voidDay)+line('原因',r.reason)
 const b=db.bookings.find(x=>x.id===r.id)
 if(b){
   h+=line('未分配定金',money(b.balance))
   if(b.arrival)h+=line('预计入住',b.arrival)
   if(!b.used)actions+=add('lease','primary',r.id)+add('cancelBook','box',r.id)
   else h+=line('状态',b.cancelled?'已结束 · 约定保留 '+money(b.retained):'已分配')
   for(const l of db.leases.filter(l=>l.book===b.id))links+=linkTo(l.id,'已分配至合同 · '+l.start)
 }
 if(r.utilityLease)links+=linkTo(r.utilityLease,'查看关联合同 · '+r.home.name)
 if(r.lease)links+=linkTo(r.lease,'查看关联合同 · '+r.home.name)
 if(r.type==='expense'&&!r.lease&&!r.voidDay&&!r.home.archived&&r.category!=='中介费')actions+=button('再记一笔同类支出',"repeatExpense('"+r.id+"')",'box')
 if(r.type==='expense'&&r.lease)h+=line('关联租客',record(r.lease).person.name)
 if(r.type==='opening'&&!record(r.lease).closed)actions+=r.day?button('修改期初记录',"edit('amend','"+r.lease+"')",'box'):button('补填收款日',"dateOpening('"+r.lease+"')",'primary')
 if(r.type==='cancelBook')links+=linkTo(r.target,'原定金')
 h+=moreDetails(r)
 if(!r.voidDay&&['pay','income','expense','book'].includes(r.type)&&(!b||!b.used&&b.balance===b.amount))actions+=button('撤销错账',"edit('void','"+r.id+"')",'cashVoid')
 if(actions)h+='<div class="cashTools" role="group" aria-label="流水操作">'+actions+'</div>'
 if(files)h+='<div class="proofTools">'+files+'</div>'
 return h+links
}
function pane(interactive=false){
 const s=st(),trail=s.trail||[],focus=trail.at(-1),r=record(focus?.id),el=$('pane')
 document.querySelectorAll('#list .notice').forEach(el=>el.classList.toggle('selected',rowKey(rows[+el.dataset.index])===s.selected))
 const anchor=page>=1&&page<=6&&r?rows.findIndex(x=>rowKey(x)===s.selected):-1
 document.querySelectorAll('#list .dataRow').forEach((row,n)=>{
   const chosen=Number(row.dataset.index)===anchor
   row.classList.toggle('selected',chosen)
   row.querySelector('.recordName').setAttribute('aria-expanded',String(chosen))
 })
 if(anchor<0&&parkInspector(interactive&&!r))return
 $('workspace').classList.toggle('split',!!r&&anchor<0)
 if(!r){el.innerHTML='';return}
 const lease=r.type==='lease',profile=['home','person'].includes(r.type)
 const task=page===0&&trail.length===1&&rows.find(t=>t.key===s.selected&&t.r.id===r.id)
 const collecting=lease&&trail.length===1&&!r.cancelled&&focus.tab!==2&&(page===4||task&&(task.kind===0||task.kind===3||['租金逾期','今日租金','杂费待收','押金待补','佣金待付'].includes(task.cells[0])))
 const commissionTask=task?.cells?.[0]==='佣金待付'
 const label=collecting?(outbox()||commissionTask?'待付款':'待收款'):({home:'房源详情',person:'租客详情',lease:'合同详情',book:'定金详情'})[r.type]||'流水详情'
 const inlineProfile=profile&&anchor>=0&&trail.length===1
 const menu=profile&&!inlineProfile?[archiveControl(r)]:[]
 let h=s.receipt||''
 if(lease&&!collecting)h+=contractIntro(r)
 else if(r.home)h+='<div class=identity>'+linkTo(r.home.id,r.home.name)+(r.person?linkTo(r.person.id,r.person.name):'')+'</div>'
 else if(!(inlineProfile&&page===1&&r.type==='home'))h+='<div class="flex between profileHead"><h2>'+esc(r.name)+'</h2>'+(inlineProfile?'':button(glyph('edit')+'编辑',"edit('profile','"+r.id+"')",'act editAction'))+'</div>'
 if(collecting&&anchor>=0)h+='<div class="numberLine"><small class="leaseNumber">'+esc(r.number)+'</small>'+copyField(r.id,'number')+'</div>'
 if(collecting)h+='<div class="lease12"><strong>'+r.start+' 至 '+r.end+'</strong>'+linkTo(r.id,'查看合同')+'</div>'

 if(lease||profile){
   const tabs=collecting?['收付','流水']:r.type==='home'?['概览','流水','维修']:['概览','流水',lease?'资料与附件':'资料']
   if(lease&&!collecting&&!r.cancelled)tabs.push('费用与抄表')
   h+='<div class="group detailTabs" role="group" aria-label="详情分类">'+tabs.map((t,i)=>'<button type="button" data-unit="detailTab('+i+')" aria-pressed="'+(i===focus.tab)+'" class="'+(i===focus.tab?'on':'')+'">'+t+'</button>').join('')+'</div>'
   if(lease&&!collecting&&focus.tab===3)h+='<div id="utilityHost"></div>'
   else if(focus.tab===1)h+=timeline(r)
   else if(collecting)h+=collectionSummary(r,menu,commissionTask)
   else if(focus.tab===2&&r.type==='home')h+=serviceList(r)
   else if(focus.tab===2){
     h+=moreDetails(r)
     if(lease&&!r.cancelled&&!r.closed&&!r.sentDeposit&&!r.transfer&&!r.rent&&!r.held&&!r.book&&!r.agentPaid&&!r.utilities&&!r.credit)h+=contractTools(add('cancelLease','warn',r.id))
   }else h+=lease?contractSummary(r):archiveSummary(r,inlineProfile&&page===1)
 }else h+=transaction(r)
 const back=trail.length>1?button('‹ 返回','stepBack()',''):''
 const more=moreActions(menu.join(''),'更多')
 if(anchor>=0){
   const controls=back||more?'<div class="flex paneHead">'+back+more+'</div>':''
   el.innerHTML=controls+h
 }else{
   const close=button('关闭 ×','selectRow(-1)','')
   el.innerHTML='<div class="flex paneHead">'+back+'<small>'+label+(collecting?' · '+esc(r.number):'')+'</small>'+more+close+'</div>'+h
 }
 if(anchor>=0)inlineInspector(anchor,interactive,lease||profile)
 if(lease&&focus.tab===3&&$("utilityHost"))mountUtility($("utilityHost"),r)
}

// Long forms replace the workspace while the list and side-panel history stay mounted.
let editingPage=null
function editScreen(title,body,saveText){
 const back='返回'+(outbox()?'待付款':names[page])
 editingPage={page,dirty:false,scroll:$('list').scrollTop,pane:$('pane').scrollTop,trigger:document.activeElement}
 $('modal').innerHTML=''
 $('editor').innerHTML='<form id=form><div class="editTop flex">'+button('‹ '+back,'leaveEditor()','box')+'<h1>'+title+'</h1><span class=sp></span><small><b class=warn>＊</b> 必填</small></div>'+
 '<div class=editScroll><div class=editBody>'+body+'<div id=preview></div></div></div>'+
 '<div class="editFoot flex"><p id=err role=alert></p><output id=estimate></output><span class=sp></span>'+button('取消','leaveEditor()','box')+'<button id=save class=primary>'+saveText+'</button></div></form>'
}
function endEditor(){
 const state=editingPage
 editingPage=null
 $('editor').innerHTML=''
 $('list').scrollTop=state.scroll
 $('pane').scrollTop=state.pane
 state.trigger?.focus?.({preventScroll:true})
}
function leaveEditor(next){
 if(busy||!editingPage)return
 const exit=()=>{endEditor();next?.()}
 if(!editingPage.dirty){exit();return}
 const dialog=$('discard')
 $('pauseForm').hidden=!!pausedForm
 $('pauseForm').onclick=()=>pauseEditor(exit)
 $('abandon').onclick=()=>{dialog.close();exit()}
 dialog.showModal()
}
$('nav').addEventListener?.('click',e=>{
 const target=e.target.closest('button')
 if(!editingPage||!target)return
 e.preventDefault()
 e.stopPropagation()
 leaveEditor(()=>target.click())
},true)

function editorFields({formType,key,input,amount,options,units,day,renewal}){
 const group=(title,hint,...fields)=>'<div class=editGroup><div><h3>'+title+'</h3>'+(hint?'<p>'+hint+'</p>':'')+'</div><div class=editGrid>'+fields.join('')+'</div></div>'
 const text=(t,k)=>input(t,k,'','text','')
 const wide=field=>'<div class=across>'+field+'</div>'
 const pref=db.prefs
 const cycles=[['3','季付'],['1','月付'],['6','半年付'],['12','年付'],['0','一次付清']]
 if(formType==='home'){
   const home=db.homes.find(h=>h.id===key)
   return group('基本信息','同城房源不可重名。',
     input('房源名称','name','','text','required placeholder="例如 海棠湾 1201"'),input('城市','city','','text','required placeholder="例如 三亚"'),options('类型','kind',[...new Set(['住宅','商铺','车库',home?.kind].filter(Boolean))]),
     wide(text('详细地址','address')),text('产权人','owner'),text('面积（㎡）','area'),text('户型','layout'))+
   group('出租设置','仅用于新签合同。',
     options('出租状态','paused',[['no','可出租'],['yes','暂停出租']]),input('参考月租（元）','defaultRent','','number','min="0" step=".01"'),options('默认付款','defaultCycle',[['','沿用全局'],...cycles]))+
   group('费用设置','仅用于新签合同。',wide('<details class="urSettings"><summary>默认承担方<small>按需设置</small></summary><div id="urEditor"></div></details>'))+
   group('联系与备注','',text('物业联系方式','manager'),wide(text('备注','note')))
 }
 if(formType==='person'){
   return '<div class="editGrid tenantForm">'+
     input('姓名 / 企业名称','name')+input('手机号码','contact','','tel','autocomplete="tel"')+options('身份','identity',['个人','企业'])+
     '<div class="tenantDocs">'+options('证件类型','documentType',['护照','其他'])+input('<span id="docLabel">身份证号码</span>','documentNo','','text','autocomplete="off" spellcheck="false"')+'</div>'+
     '<div class="tenantFlags"><label><input name="foreign" type="checkbox">外籍租客</label>'+
     '<label><input name="pets12" type="checkbox" value="1" aria-controls="petFields">有宠物</label></div>'+
     '<div id="petFields" class="across" hidden>'+options('宠物类型','petKind',[['','请选择'],'猫','狗','其他请备注'])+
     input('数量（只）','petCount','','number','min="1" step="1"')+'<small>多种宠物可在备注中分别写明数量。</small></div>'+
     wide(text('备注','note'))+'</div>'
 }
 const count=(t,k,val)=>input(t,k,val,'number','min="0" max="365"')
 return group('租赁双方与租期','',
   options('房源','unit',units.slice().sort((a,b)=>Number(db.leases.some(l=>l.unit===a[0]&&!l.closed&&!l.cancelled))-Number(db.leases.some(l=>l.unit===b[0]&&!l.closed&&!l.cancelled)))),options('租客','who',db.people.filter(p=>!p.archived).map(p=>[p.id,p.name])),input('签约日（选填）','day','','date','max="'+day+'"'),
   input('起租日期','start',day,'date'),input('到期日期（含）','end',termEnd(day,12),'date'),
   '<div class="termRow" role="group" aria-label="快捷租期">'+[[1,'1个月'],[3,'3个月'],[6,'半年'],[12,'1年'],[24,'2年'],[36,'3年']].map(([n,title])=>'<button type="button" data-term="'+n+'">'+title+'</button>').join('')+'</div>',
   wide('<small id=editHint></small>'),
   wide('<label>合同 PDF（选填）<input type=file id=leasePDF accept=".pdf,application/pdf"></label><small>上限 '+(nativeApp?'8':'1')+' MB · 保留历史版本 · 仅限测试资料</small>'))+
 group('租金与押金','一次付清默认按整期总价计算。',
   (renewal&&renewal.held&&!renewal.sentDeposit?wide('<label class="transferRow"><input id="carryDeposit" type="checkbox">沿用原合同押金　'+money(renewal.held)+'</label><small>签约时转入新合同，不产生流水。原合同仍需单独结束和核算。</small>'):''),
   options('付款方式','cycle',cycles),options('计租方式','basis',[['auto','自动'],['month','月租'],['day','日租'],['year','年租'],['fixed','整期总价 · 分期按天分摊']]),amount('<span id=price>计租单价（元）</span>','amount',''),
   amount('押金总额（元）','deposit'),options('抵扣已有定金 · 先抵押金，余额抵租金','book',[]),options('是否有中介参与','broker12',[['0','无 · 直租'],['1','有']]),



   input('中介姓名','agent','','text','list="agents"')+'<datalist id=agents>'+[...new Set(db.leases.map(l=>l.agent).filter(Boolean))].map(a=>option(a,a)).join('')+'</datalist>',
   text('中介联系方式','agentContact'),options('佣金计算','mode',[['fixed','固定金额'],['percent','月租百分比']]),amount('<span id="feeLabel">佣金总额（元）</span>','fee'),options('佣金支付方式','commissionPlan',[['once','一次支付'],['quarters','每次收到租金付 ¼，共四次']]),wide('<div id="commissionPreview" role="status"></div>'))+
 group('费用与备注','承担方可单独修改。',wide('<details class="urSettings"><summary>费用约定<small>默认沿用房源设置</small></summary><div id="urEditor"></div></details>'),wide(text('合同备注','note')))+
 group('首期与收租设置','未填收款日不计入现金统计。已抵扣定金勿重复录入。',
   amount('首期租金减免','discount'),count('提前收租天数','advance',pref.advance||0),count('提前提醒天数','remind',pref.remind||7),
   amount('期初已收押金','openHeld'),amount('期初已收租金','openRent'),input('期初收款日（选填）','openDay','','date','max="'+day+'"'),amount('期初未缴杂费','openUtility'))
}

function homeState(h){
 if(h.archived)return '已归档'
 if(db.leases.some(l=>l.unit===h.id&&active(l)))return '在租'
 if(db.leases.some(l=>l.unit===h.id&&!l.closed&&l.end<today()))return '待确认'
 if(h.paused==='yes')return '暂停'
 if(db.leases.some(l=>l.unit===h.id&&!l.closed&&l.start>today())||
    db.bookings.some(b=>b.unit===h.id&&!b.used))return '已预订'
 return '空置'
}
function openHomes(tab){
 Object.assign(states[1],{tab,scroll:0,q:'',owner:'',city:'',selected:'',receipt:'',trail:[]})
 go(1)
}
function overviewFigures(homes,d){
 const monthKey=d.slice(0,7)
 const bills=db.leases.filter(l=>!l.closed).flatMap(l=>l.bills)
 const monthly=bills.filter(b=>b.due.startsWith(monthKey))
 const sum=(a,key)=>total(a.map(x=>x[key]))
 const counts={'在租':0,'空置':0,'已预订':0,'暂停':0,'待确认':0}
 for(const h of homes)counts[homeState(h)]++
 return {counts,scheduled:sum(monthly,'amount'),paid:sum(monthly,'paid'),
   due:sum(monthly.filter(b=>b.due<=d),'left'),future:sum(monthly.filter(b=>b.due>d),'left'),
   overdue:sum(bills.filter(b=>b.due<d),'left'),
   received:totals(db.cash.filter(x=>x.day.startsWith(monthKey))).rent}
}

// The calendar filters upcoming events independently of outstanding tasks.
 const eventLabels=['收租','起租','租约到期','','预计入住']
 const fmt=d=>d.toISOString().slice(0,10)
 const move=(s,n)=>fmt(new Date(Date.parse(s)+86400000*n))
 const shift=(s,n)=>{const d=new Date(s);d.setUTCMonth(d.getUTCMonth()+n);return fmt(d)}
 const cash=n=>money(n).replace(/\.00$/,'')
 let focusDay='',monthStart=''
 function resetOverview(){
   focusDay='';monthStart=''
   Object.assign(states[0],{trail:[],tab:0,selected:'',scroll:0,receipt:''})
 }
 function agenda(d){
   const events=[]
   function add(r,kind,date,n=0){
     if(!date)return
     events.push({r,date,key:r.id+'-'+kind+'-'+date,cells:[eventLabels[kind],r.home.name,r.person.name,date,n?cash(n):'—'],kind})
   }
   for(const l of db.leases){
     if(l.closed||l.cancelled)continue
     for(const b of l.bills)if(b.left&&b.due>=d)add(l,0,b.due,b.left)
     if(l.start>=d)add(l,1,l.start)
     if(l.end>=d)add(l,2,l.end)

   }
   for(const b of db.bookings)if(!b.used&&b.arrival>=d)add(b,4,b.arrival)
   return events.sort((a,b)=>a.date.localeCompare(b.date)||a.kind-b.kind)
 }
 let agendaItems=[],taskCount=0
 function queue(){
   const d=today()
   const work=tasks().filter(t=>t.priority<5||t.cells[0]==='定金待分配').map(t=>{
     if(t.cells[0]!=='租金逾期')return t
     const amount=total(t.r.bills.filter(b=>b.due<d).map(b=>b.left))
     return {...t,action:"edit('pay','"+t.r.id+"',0,'late')",cells:[...t.cells.slice(0,4),cash(amount)]}
   })
   taskCount=work.length
   agendaItems=agenda(d)
   monthStart=monthStart||d.slice(0,7)+'-01'
   const current=monthStart===d.slice(0,7)+'-01'
   return work.concat(agendaItems.filter(t=>focusDay?t.date===focusDay:current?t.date<move(d,7):t.date.startsWith(monthStart.slice(0,7))))
 }
 function unitDash(cmd,v){
   if(cmd===3){monthStart=shift(monthStart,v);focusDay=''}
   if(cmd===4)focusDay=focusDay===v?'':v
   if(cmd===5){monthStart=today().slice(0,7)+'-01';focusDay=''}
   Object.assign(st(),{selected:'',trail:[],receipt:''})
   render()
   if(cmd===4)document.querySelector?.('[data-date="'+v+'"]')?.focus?.({preventScroll:true})
 }
 function calendar(d){
   const start=(new Date(monthStart).getUTCDay()+6)%7
   const events=new Map()
   for(const t of agendaItems){
     if(!events.has(t.date))events.set(t.date,[])
     events.get(t.date).push(t)
   }
   const nav=(label,cmd,name)=>'<button type="button" aria-label="'+name+'" data-unit="unitDash('+cmd+')">'+label+'</button>'
   let h='<section class="deskCal"><div class="deskHeading"><h2>到期日历</h2>'+nav('今天','5','回到今天')+'</div><div class="calSurface"><div class="monthNav"><b>'+monthStart.slice(0,4)+' 年 '+Number(monthStart.slice(5,7))+' 月</b>'+nav('‹','3,-1','上个月')+nav('›','3,1','下个月')+'</div><div class="monthDays">'+[...'一二三四五六日'].map(s=>'<small>'+s+'</small>').join('')+'<span></span>'.repeat(start)
   for(let date=monthStart;date<shift(monthStart,1);date=move(date,1)){
     const day=events.get(date)||[],kinds=[...new Set(day.map(t=>t.kind))]
     const info=date+' '+(day.length?day.length+' 项 · '+kinds.map(k=>eventLabels[k]).join('、'):'无安排')
     h+='<button type="button" data-date="'+date+'" title="'+info+'" aria-label="'+info+'" aria-pressed="'+(focusDay===date)+'" '+(date===d?'aria-current="date"':'')+' data-unit="unitDash(4,&quot;'+date+'&quot;)">'+Number(date.slice(8))+'<span>'+kinds.map(k=>'<i class="mark'+k+'"></i>').join('')+'</span></button>'
   }
   return h+'</div><div class="calKey">'+eventLabels.flatMap((s,i)=>i===3?[]:'<span><i class="mark'+i+'"></i>'+s+'</span>').join('')+'</div></div></section>'
 }
 function monthlyBills(){
   const month=today().slice(0,7)
   const bills=db.leases.filter(l=>!l.closed).flatMap(l=>l.bills.filter(b=>b.due.startsWith(month)).map(b=>({l,b}))).sort((a,z)=>a.b.due.localeCompare(z.b.due))
   popup('本月应收租金',bills.length?grid(['应收日','房源','应收','已收','待收'],bills.map(({l,b})=>[b.due,reportLink(l,l.home.name),money(b.amount),money(b.paid),money(b.left)])):'本月暂无应收租金',true)
 }
 function deskMetrics(homes,d){
   const x=overviewFigures(homes,d),n=homes.length
   const pct=x.scheduled?Math.min(100,100*x.paid/x.scheduled):0
   const paidLabel=x.scheduled?(x.paid===x.scheduled?100:Math.min(99,Math.round(pct)))+'%':'—'
   const ring='<span class="rentRing" style="--paid:'+pct+'%"><b>'+paidLabel+'</b></span>'
   const rent=button(ring+'<span class="deskRentText"><span class="metricTitle">本月已收租金 ↗</span><strong>'+cash(x.paid)+'</strong><small>本月应收 '+cash(x.scheduled)+'</small></span>','monthlyBills()','rentBlock')
   const units=homes.map(h=>{
     const state=homeState(h),l=db.leases.find(l=>l.unit===h.id&&active(l))
     const title=esc([h.city,h.name,state,l?.person.name,l?.end].filter(Boolean).join(' · '))
     return '<button type="button" class="unitTile" data-state="'+state+'" aria-label="'+title+'" title="'+title+'" data-unit="follow(&quot;'+h.id+'&quot;)"></button>'
   }).join('')
   const legend=Object.entries(x.counts).filter(([,v])=>v).map(([k,v])=>button('<i data-state="'+k+'"></i>'+k+' '+v,'openHomes('+({'在租':1,'空置':2,'已预订':4,'暂停':5,'待确认':6})[k]+')','unitKey')).join('')
   const columns=n?Math.ceil(n/Math.ceil(n/8)):1
   const matrix='<div class="homesBlock" role="group" aria-label="房源概况"><div class="deskHomes">'+button('<span class="metricTitle">在租房源 ↗</span><strong>'+x.counts['在租']+' <em>/ '+n+' 套</em></strong>','openHomes(0)','homesTotal')+'<div class="unitMatrix" style="--cols:'+columns+'">'+units+'</div></div><div class="metricFoot">'+(legend||'暂无房源')+'</div></div>'
   const late=button('<span class="metricTitle">逾期租金 ↗</span><strong>'+cash(x.overdue)+'</strong><small>'+(x.overdue?'含往期欠款':'暂无逾期')+'</small>',"financeView(4);clearAll();filter('tab',1)",'deskLate'+(x.overdue?' hasLate':''))
   return '<div class="deskMetrics">'+rent+matrix+late+'</div>'
 }
 function deskRow(t,i,d){
   const [what,name,who,date,value]=t.cells
   const late=what==='租金逾期'
   const stamp=late?'逾期 '+Math.round((Date.parse(d)-Date.parse(date))/86400000)+' 天':date==='—'||what==='佣金待付'?'':date===d?'今天':date.slice(5)
   const caption='<span class="jobName">'+esc(name)+'<small>'+esc(who)+'</small></span><span class="jobKind'+(late?' warn':'')+'">'+esc(what)+'<small>'+stamp+'</small></span><b>'+(value==='—'?'':esc(value.replace(/\.00$/,'')))+'</b>'
   return '<div class="notice deskRow" data-index="'+i+'">'+button(caption,'selectRow('+i+')','jobOpen')+(t.action?rowButton(t,i):button('查看 ›','selectRow('+i+')','jobView'))+'</div>'
 }
 function overview(homes,d){
   const upcoming=rows.slice(taskCount)
   const heading=focusDay|| (monthStart===d.slice(0,7)+'-01'?'未来 7 天':monthStart.slice(0,7)+' 安排')
   const section=(label,list,start,empty)=>'<section><div class="deskHeading"><h2>'+label+'</h2><span>'+list.length+'</span>'+(start===taskCount&&list===upcoming&&focusDay?button('清除日期 ×','unitDash(4,&quot;'+focusDay+'&quot;)','resetDay'):'')+'</div>'+
     (list.map((t,i)=>deskRow(t,i+start,d)).join('')||'<p class="deskEmpty">'+empty+'</p>')+'</section>'
   const work=section('待办事项',rows.slice(0,taskCount),0,db.leases.length?'暂无待办事项':!homes.length?'先添加第一套房源':!db.people.some(p=>!p.archived)?'下一步，新增租客':'下一步，登记签约')
   const next=section(heading,upcoming,taskCount,'暂无安排')
   return '<div class="desk">'+deskMetrics(homes,d)+'<div class="deskMain"><div class="deskLists">'+work+next+'</div>'+calendar(d)+'</div></div>'
 }
 // Ignore drags, clicks inside the dialog and clicks on its padding.
 let outside=null
 const backdrop=e=>{
   const t=e.target
   if(t.tagName!=='DIALOG'||!t.open)return false
   const b=t.getBoundingClientRect()
   return e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom
 }
 document.addEventListener?.('pointerdown',e=>{outside=backdrop(e)?e.target:null},true)
 document.addEventListener?.('click',e=>{
   if(outside!==e.target||!backdrop(e)||busy||document.body.classList.contains('locked'))return
   outside=null
   const t=e.target
   if(t.dispatchEvent(new Event('cancel',{cancelable:true}))&&t.open)t.close()
 },true)

// This export is generated locally. Deliberately exclude contact information and internal notes.
function rentNotice(l,day,selection='due'){
 const unpaid=l.bills.filter(b=>b.left>0)
 const due=unpaid.filter(b=>b.due<=day)
 const bills=selection==='due'?(due.length?due:unpaid.slice(0,1)):unpaid.slice(+selection,+selection+1)
 check(!l.closed&&bills.length,'没有可提醒的租金')
 return {name:l.home.name,day,amount:total(bills.map(b=>b.left)),date:bills[0].due,
   period:bills.length===1?bills[0].from+' 至 '+bills[0].end:bills.length+' 期待缴 · '+bills[0].from+' 起',multiple:bills.length>1}
}
function paintNotice(canvas,data){
 canvas.width=1080;canvas.height=1260
 const ctx=canvas.getContext('2d'),black='#101113'
 const rect=(c,x,y,w,h)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
 function label(t,x,y,size,weight=650,max=930,align='left'){
   ctx.fillStyle=black;ctx.textAlign=align
   ctx.font=(weight>=650?'bold':'normal')+' '+size+'px "MiSans VF","MiSans","Helvetica Neue","PingFang SC","Microsoft YaHei",sans-serif'
   ctx.fillText(t,x,y,max)
 }
 rect('#fff',0,0,1080,1260)
 rect('#10bde1',0,0,1080,326)
 rect('#ffda16',0,0,248,108)
 label('UNIT',48,75,55,900)
 label('RENT  /  NOTICE',1014,70,34,700,650,'right')
 rect(black,246,0,4,108);rect(black,0,106,1080,4)
 label('租金提醒',60,262,109,900)
 rect(black,0,324,1080,5)
 label('待付租金（元）',62,420,39)
 label(money(data.amount),54,566,130,800,968)
 const fields=[['房源',data.name],['租金所属期',data.period],[data.multiple?'最早应付日':'应付日期',data.date]]
 fields.forEach(([title,value],i)=>{
   const y=636+125*i
   rect(black,62,y,956,i===0?5:2)
   label(title,62,y+79,36,550,210)
   label(value,1018,y+79,44,750,720,'right')
 })
 rect(black,62,1011,956,4)
 label('请按合同约定支付租金。如已付款，请忽略此提醒。',62,1101,35,550,956)
 label('金额截至 '+data.day,62,1196,32,550)
 rect(black,0,0,1080,5);rect(black,0,1255,1080,5);rect(black,0,0,5,1260);rect(black,1075,0,5,1260)
}
function reminder(id){
 const l=record(id),day=today(),unpaid=l.bills.filter(b=>b.left>0)
 if(!unpaid.length||l.closed)return toast('没有可提醒的租金')
 const all=unpaid.filter(b=>b.due<=day).length>1
 popup('租金提醒','<label>选择账单<select id="noticeBill">'+(all?option('due','所有已到期未付租金'):'')+unpaid.map((b,i)=>option(i,b.due+' 到期 · '+money(b.left))).join('')+'</select></label><canvas id="rentCard" aria-label="租金提醒图片预览"></canvas><p>仅含未付租金。请核对房源和金额，保存后自行发送。</p>'+button('保存 PNG 图片','saveNotice()','primary'))
 const draw=()=>paintNotice($('rentCard'),rentNotice(l,day,$('noticeBill').value))
 $('noticeBill').onchange=draw;draw()
}
async function saveNotice(){
 try{
   const canvas=$('rentCard')
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
   check(blob,'图片生成失败，请重试')
   const ok=await download('UNIT-'+($('modal').querySelector('h2')?.textContent||'单据')+'-'+today()+'.png',new Uint8Array(await blob.arrayBuffer()))
   if(ok)$('modal').close()
 }catch(e){$('err').textContent=String(e)}
}

// Keep one inspector, including its history and event handlers. Detach before replacing the list.
let inlineHost=null,foldEffect=null
// WebKit can pause its animation timeline in an occluded window.
function finishFold(effect,delay,done){
 const finish=()=>{
   if(effect!==foldEffect)return
   foldEffect=null
   effect.cancel()
   done()
 }
 effect.onfinish=finish
 if(typeof setTimeout==='function')setTimeout(finish,delay+100)
}
function parkInspector(collapse=false){
 if(!inlineHost)return false
 const host=inlineHost,el=$('pane'),clip=host.firstElementChild.firstElementChild
 foldEffect?.cancel()
 foldEffect=null
 if(collapse){
   host.previousElementSibling?.querySelector('.recordName')?.focus({preventScroll:true})
   if(!document.hidden&&clip.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
     el.setAttribute('inert','')
     foldEffect=clip.animate([{height:clip.offsetHeight+'px'},{height:'0px'}],{duration:165,easing:'ease-in'})
     finishFold(foldEffect,165,()=>{
       if(inlineHost!==host)return
       parkInspector()
       el.replaceChildren()
     })
     return true
   }
 }
 el.removeAttribute('inert')
 el.classList.remove('inlineInspector')
 $('workspace').append(el)
 host.remove()
 inlineHost=null
 return false
}
function revealRecord(row){
 const list=$('list'),box=list.getBoundingClientRect(),rect=row.getBoundingClientRect()
 const top=box.top+(row.closest('table').tHead?.offsetHeight||0)
 if(rect.top<top||rect.bottom+Math.min(280,list.clientHeight*.55)>box.bottom)
   list.scrollTop+=rect.top-top
}
function inlineInspector(index,interactive,hasTabs){
 const row=$('list').querySelector?.('tr.dataRow[data-index="'+index+'"]')
 if(!row)return
 const el=$('pane')
 const entering=inlineHost?.previousElementSibling!==row||el.hasAttribute('inert')
 if(entering){
   parkInspector()
   inlineHost=document.createElement('tr')
   inlineHost.className='detailRow'
   const cell=inlineHost.insertCell()
   cell.colSpan=row.cells.length
   const clip=document.createElement('div')
   clip.className='detailClip'
   cell.append(clip)
   row.after(inlineHost)
   el.classList.add('inlineInspector')
   clip.append(el)
 }
 const head=el.querySelector('.paneHead')
 const left=document.createElement('div'),right=document.createElement('div')
 left.className='recordIntro';right.className='recordBody'
 let intro=true
 for(const child of [...el.children]){
   if(child===head)continue
   if(child.matches('.receipt')){left.append(child);continue}
   if(!hasTabs&&!child.matches('.identity,.profileHead'))intro=false
   ;(intro?left:right).append(child)
   if(child.matches('.detailTabs'))intro=false
 }
 el.append(left,right)
 if(!entering&&interactive&&foldEffect){foldEffect.cancel();foldEffect=null}
 if(entering&&interactive){
   const clip=el.parentElement
   if(!document.hidden&&clip.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
     foldEffect=clip.animate([{height:'0px'},{height:clip.scrollHeight+'px'}],{duration:245,easing:'cubic-bezier(.2,.72,.22,1)'})
     finishFold(foldEffect,245,()=>{if(inlineHost?.previousElementSibling===row)revealRecord(row)})
   }
   revealRecord(row)
   requestAnimationFrame(()=>{if(inlineHost?.previousElementSibling===row)revealRecord(row)})
 }
}
