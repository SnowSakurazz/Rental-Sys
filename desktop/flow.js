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
   if(l.closed){
     if(!l.settled)task(l,2,l.balance>0?'退租待退':'退租待补',l.end,Math.abs(l.balance),l.balance>0?'登记退款':'登记补收',editFor('settle'),1)
   }else{
     const due=l.next?.due
     if(due&&lead(l)!=='未到期'){
       const cutoff=due<d?d:due,amount=total(l.bills.filter(b=>b.due<=cutoff).map(b=>b.left))
       task(l,1,due<d?'租金逾期':due===d?'今日租金':'近期租金',due,amount,'收租金',editFor('pay','rent'),due<d?0:due===d?2:5)
     }
     if(l.deposit>l.held)task(l,1,'押金待补',l.start,l.deposit-l.held,'收押金',editFor('pay','security'),3)
     const feeDate=feeReminder(l,d)
     if(feeDate)task(l,1,'核对杂费',feeDate,null,'录入杂费',editFor('charge'),5)
     if(l.utilities)task(l,1,'杂费待收',null,l.utilities,'收杂费',editFor('pay','utilPaid'),3)
     if(l.end<=plus(d,+(db.prefs.expire||30))){
       const expired=l.end<=d
       task(l,3,expired?'到期未退':'即将到期',l.end,null,expired?'退租核算':'查看合同',expired?editFor('close'):'',expired?2:5)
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
 [...cells,h.city,r.note,r.agent,r.contact].join(' ').toLowerCase().includes(s.q.trim().toLowerCase())
}
const openDebt=l=>!l.closed&&(l.next||l.deposit>l.held||l.utilities)
const collection=l=>openDebt(l)?'登记收款':'查看合同'
const rowKey=x=>x?.key||x?.r.id||''
function rowButton(x,i){
 const {r}=x
 if(r.type==='home'||r.type==='person'){
   return '<div class="flex rowActions">'+
     button('编辑',"event.stopPropagation();edit('profile','"+r.id+"')",'act editAction')+button('删除',"event.stopPropagation();requestDelete('"+r.id+"')",'quiet warn removeHome')+'</div>'
 }
 let title=x.title,action=x.action
 if(page===4&&openDebt(r)){
   const part=st().tab===3?'utilPaid':st().tab===4?'security':st().tab===1?'late':st().tab>=5?'rent':''
   title=({utilPaid:'收杂费',security:'收押金',late:'收逾期租金',rent:'收租金'})[part]||collection(r)
   action="edit('pay','"+r.id+"',0,'"+part+"')"
 }
 if(page===3){
   if(st().tab===3){title='登记佣金';action="edit('expense','"+r.id+"')"}
   else if(r.closed&&!r.settled){title=r.balance>0?'登记退款':'登记补收';action="edit('settle','"+r.id+"')"}
   else if(openDebt(r)&&lead(r)!=='未到期'){title='登记收款';action="edit('pay','"+r.id+"')"}
 }
 if(page===6&&!r.used){title='登记签约';action="edit('lease','"+r.id+"')"}
 const extra=page===3&&!r.closed?button('编辑',"event.stopPropagation();edit('amend','"+r.id+"')",'act editAction'):page===4&&r.next?button('催租图',"event.stopPropagation();reminder('"+r.id+"')",'act'):''
 return extra+(action?button(title,'event.stopPropagation();'+action,'act do'):'')
}
function toggleRecord(i){
 const same=st().selected===rowKey(rows[i])&&st().trail?.length
 selectRow(same?-1:i)
}
function selectRow(i){
 const x=rows[i]
 Object.assign(st(),{selected:rowKey(x),trail:x?[{id:x.r.id,tab:0}]:[],receipt:''})
 drawPane()
}
function follow(id,tab=0){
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
   if(linkedPerson(id,events))popup('保留租客历史','<p>该租客关联过合同、定金或附件，不能删除。结清后可在「资料」中归档。</p>'+button('查看租客资料',"$('modal').close();follow('"+id+"',2)",'box'))
   else edit('deletePerson',id)
   return
 }
 if(linkedHome(id,events)){
   popup('保留房源历史','<p>'+esc(record(id).name)+' 已有关联业务或附件，不能删除。</p>'+button('查看房源与归档',"$('modal').close();follow('"+id+"',0)",'box'))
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
 const items=cashRows(db.cash).filter(t=>t.home.id===r.id||t.person?.id===r.id||t.lease===r.id)
 return '<p>按实际收付日期排列 · '+items.length+' 笔</p>'+items.map(t=>linkTo(t.id,(t.day||'日期待补')+'　'+t.category+' · '+t.origin+'　'+money(t.amount))).join('')+(r.book?linkTo(r.book,'签约前定金 · 查看原收款'):'')
}
// A contract can have an unpaid installment today and another in the future.
function rentOverview(r){
 const d=today(),due=r.bills.filter(b=>b.left&&b.due<=d)
 const future=r.bills.find(b=>b.left&&b.due>d)
 const overdue=due.some(b=>b.due<d)
 const primary=due.length?total(due.map(b=>b.left)):future?.left
 let title=due.length?'到期待收租金':future?'下次应收 · '+future.due:'租金已收齐'
 let note=''
 if(due.length){
   note=overdue?'最早逾期 '+due[0].due:'今天到期'
   if(due.length>1)note+=' · 共 '+due.length+' 期'
   if(future)note+='<br>下次应收 '+future.due+'　'+money(future.left)
 }else if(future)note='租期 '+future.from+' 至 '+future.end
 return '<div class=rentFocus><div class="flex between"><b>'+title+'</b>'+planButton(r)+'</div>'+
   (primary?'<strong class="'+(overdue?'warn':'')+'">'+money(primary)+'</strong>':'')+
   (note?'<p>'+note+'</p>':'')+'</div>'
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
   if(r.closed&&b.beforeClose!==b.amount)notes.push('退租核算前 '+money(b.beforeClose))
   return '<tr id="inst-'+i+'" class="'+(i===changed?'changed':b===r.next?'nearest':'')+'"><td>'+(i+1)+'</td><td>'+b.from+' 至 '+b.end+'</td><td>'+b.due+'</td><td>'+money(b.amount)+'</td><td>'+money(b.paid)+'</td><td><b>'+(r.closed?'—':money(b.left))+'</b></td><td class="'+style+'">'+label+'</td><td>'+action+'</td></tr>'+
    (notes.length?'<tr class=adjustNotes><td></td><td colspan=7>'+notes.join('<br>')+'</td></tr>':'')
 }).join('')
 sheet.innerHTML='<div class="flex between planHead"><h2 id=planTitle>收租计划</h2>'+button('关闭 ×',"$('planSheet').close()",'')+'</div>'+
  '<div class="planUnit flex between"><b>'+esc(r.home.name)+'　·　'+esc(r.person.name)+'</b><span>'+r.start+' 至 '+r.end+'</span></div>'+
  '<div class=planTotals>'+metrics.map(([name,value])=>'<div>'+name+'<strong>'+money(value)+'</strong></div>').join('')+'</div>'+
  '<div class=planScroll><table class=rentTable><thead><tr>'+['期次','租金覆盖日期','应收日','应收','已分配','待收','状态','操作'].map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>'+
  '<p role=status>'+(changed>=0?'第 '+(changed+1)+' 期已更新。':'')+(r.closed?'已退租，按最终应计租金分配。实际补缴或退还请查看合同流水。':'已分配含期初租金和定金抵租。调整只修改应收日或金额，不产生流水。')+'</p>'
 if(!sheet.open)sheet.showModal()
 const index=changed>=0?changed:r.bills.indexOf(r.next)
 const row=sheet.querySelector?.('#inst-'+Math.max(index,0))
 if(row)sheet.querySelector('.planScroll').scrollTop=Math.max(0,row.offsetTop-92)
}
function contractSummary(r){
 if(r.cancelled)return line('已作废',r.reason)
 const task=page===0&&st().trail.length===1&&rows.find(t=>t.key===st().selected&&t.r.id===r.id)
 const contextual=task?.action&&!st().receipt
 const action=(t,label=labels[t],cls='box')=>button(label,"edit('"+t+"','"+r.id+"')",cls)
 let h=''
 if(r.closed){
   h+=line(r.settled?'已结清':r.balance>0?'待退还':'待补收',money(r.settled?0:Math.abs(r.balance)))
   if(!r.settled)h+=action('settle',r.balance>0?'登记实际退款':'登记实际补收','primary')
   h+=line('最终租金',money(r.finalDue))+line('额外欠费 / 损坏',money(r.close.utility)+' / '+money(r.close.damage))+line('退表内预付',money(r.close.returnMeter))
   if(r.close.note)h+=line('退租说明',r.close.note)
   h+=planButton(r)
 }else{
   h+=rentOverview(r)
   h+='<div class=choices>'+action('amend','编辑合同')+(r.next?button('生成催租图',"reminder('"+r.id+"')",'box'):'')+button('查看流水','detailTab(1)','box')+'</div>'
   if(r.deposit>r.held)h+=line('待补押金',money(r.deposit-r.held))
   if(r.utilities)h+=line('待收杂费',money(r.utilities))
   if(contextual)h+=button(task.title+'　'+(task.cells[4]==='—'?'':task.cells[4]),task.action,'primary')
   if(openDebt(r)){
     const future=r.next?.due>today()&&r.held===r.deposit&&!r.utilities
     h+=action('pay',contextual?'合并收款':future?'提前收款':'登记收款',contextual||future?'box':'primary')
   }
   h+='<div class=choices>'+(chargeItems(r).length?action('charge','录入杂费'):'')+(r.start<=today()&&!(contextual&&task.title==='退租核算')?action('close','退租核算'):'')+action('lease','续签')+(r.held||r.rent||r.credit?action('refund','登记退款'):'')+(r.credit?action('credit'):'')+'</div>'
 }
 h+=line('实收租金',money(r.rent))+line('持有 / 合同押金',money(r.held)+' / '+money(r.deposit))+line('留抵',money(r.credit))
 if(r.book)h+=linkTo(r.book,'定金转押金 '+money(r.converted)+' · 转租金 '+money(r.bookRent||0))
 if(r.agent){
   if(r.mode==='percent')h+=line('佣金计算',money(r.amount)+' × '+r.fee/100+'%')
   h+=line('中介 · '+r.agent,money(r.commission))+line(r.commissionPlan==='quarters'?'按收租分四次 · 已付':'已付佣金',money(r.agentPaid))+line('当前应付',money(payable(r)))
   if(r.commissionPlan==='quarters')h+=line('收租进度',Math.min(4,r.rentReceipts.length)+' / 4 次')
   if(payable(r)&&!(contextual&&task.title==='登记支付'))h+=action('expense','登记已付佣金')
 }
 if(r.discount)h+=line('首期减免',money(r.discount))
 return h
}

function feeDisclosure(l){
 const items=chargeItems(l)
 return items.length?'<details class="feeDisclosure"><summary>代收项目 · '+items.length+' 项</summary><p>'+esc(items.join('、'))+'</p></details>':'<p class="noFees">无代收项目</p>'
}
function contractFilesLink(l,showEmpty=false){
 const count=db.files.filter(f=>f.target===l.id&&f.category==='合同').length
 if(!count&&!showEmpty)return ''
 const inside=st().trail?.at(-1)?.id===l.id
 return button(count?'合同附件 · '+count+' 份　›':glyph('upload')+'添加合同附件',count?(inside?'detailTab(2)':"follow('"+l.id+"',2)"):"attach('"+l.id+"')",count?'relation contractFiles':'box uploadAction')
}
function contractEntry(l,forHome){
 const status=l.cancelled?'已作废':l.closed?lead(l):active(l)?'在租':l.start>today()?'待入住':'已到期'
 const color=status==='在租'?'green':status==='待结算'||status==='已到期'?'amber':''
 const title=esc(forHome?l.person.name:l.home.name)
 return '<div class="contractEntry"><button type="button" class="contractLink" onclick="follow(&quot;'+l.id+'&quot;)" title="查看合同">'+
   '<span class="contractName"><span class="contractTitle">'+title+'</span><span class="status12 '+color+'">'+status+'</span></span><span class="contractDates">'+esc(l.start)+' 至 '+esc(l.end)+'</span><span class="entryArrow">查看合同 <span aria-hidden="true">›</span></span></button>'+contractFilesLink(l)+feeDisclosure(l)+'</div>'
}
function archiveControl(r){
 const name=r.type==='home'?'房源':'租客'
 return '<div class="archiveFooter">'+button(glyph(r.archived?'restore':'archive')+(r.archived?'恢复':'归档')+name,"edit('archive','"+r.id+"')",'box archiveAction')+'</div>'
}
function archiveSummary(r){
 const related=x=>x.unit===r.id||x.who===r.id
 const leases=db.leases.filter(related).reverse()
 const bookings=db.bookings.filter(b=>related(b)&&!b.used)
 const current=leases.find(l=>!l.cancelled&&active(l))||leases.find(l=>!l.cancelled&&!l.closed)||leases.find(l=>!l.cancelled&&!l.settled)
 let h=r.type==='home'?line('城市 / 类型',r.city+' · '+r.kind):'<dl class="tenantFacts"><div><dt>联系方式</dt><dd>'+esc(r.contact||'—')+'</dd></div><div><dt>宠物</dt><dd>'+esc(r.pet||'—')+'</dd></div></dl>'

 if(r.type==='home'){
   h+=line('出租状态',homeState(r))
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
 if(!r.archived&&r.type==='home')quick+=add('expense','box',r.id)
 if(r.type==='home')h+=attachmentBlock(r,quick)
 else if(quick)h+='<div class="profileActions">'+quick+'</div>'
 if(current)leases.unshift(...leases.splice(leases.indexOf(current),1))
 h+='<section class="relatedLeases"><h3>相关合同 <span>'+leases.length+' 份</span></h3>'+
   (leases.length?leases.map(l=>contractEntry(l,r.type==='home')).join(''):'<p>暂无合同</p>')+'</section>'
 if(r.type==='home')h+=archiveControl(r)
 return h
}
function transaction(r){
 const parts=cashRows([r])
 let h=line('收付日',r.day||'日期待补')+(r.recordedAt?line('录入时间',new Date(r.recordedAt).toLocaleString('zh-CN')):'')+line('来源',origin(r))+line('方式',r.method||'未记录')
 if(parts.length>1)h+=line('整笔金额',money(r.amount))+'<p>以下明细属于同一笔收款，撤销会同时撤销所有分项。</p>'
 h+=parts.map(t=>line(t.category,money(t.amount))).join('')
 if(r.vendor)h+=line('交易对象',r.vendor)
 if(r.note)h+=line('备注',r.note)

 if(r.voidDay)h+=line('撤销日',r.voidDay)+line('原因',r.reason)
 const b=db.bookings.find(x=>x.id===r.id)
 if(b){
   h+=line('未分配定金',money(b.balance))
   if(b.arrival)h+=line('预计入住',b.arrival)
   if(!b.used)h+=add('lease','primary',r.id)+add('cancelBook','box',r.id)
   else h+=line('状态',b.cancelled?'已结束 · 约定保留 '+money(b.retained):'已分配')
   for(const l of db.leases.filter(l=>l.book===b.id))h+=linkTo(l.id,'已分配至合同 · '+l.start)
 }
 if(r.lease)h+=linkTo(r.lease,'查看关联合同 · '+r.home.name)
 if(r.type==='expense'&&!r.lease&&!r.voidDay&&!r.home.archived&&r.category!=='中介费')h+=button('再记一笔同类支出',"repeatExpense('"+r.id+"')",'box')
 if(r.type==='expense'&&r.lease)h+=line('关联租客',record(r.lease).person.name)
 if(r.type==='opening'&&!record(r.lease).closed)h+=r.day?button('修改期初记录',"edit('amend','"+r.lease+"')",'box'):button('补填收款日',"dateOpening('"+r.lease+"')",'primary')
 if(r.type==='cancelBook')h+=linkTo(r.target,'原定金')
 h+=moreDetails(r)
 if(!r.voidDay&&['pay','expense','book'].includes(r.type)&&(!b||!b.used&&b.balance===b.amount))h+='<details><summary>错账处理</summary>'+button('撤销错账',"edit('void','"+r.id+"')")+'</details>'
 return h
}
function pane(interactive=false){
 const s=st(),trail=s.trail||[],focus=trail.at(-1),r=record(focus?.id),el=$('pane')
 document.querySelectorAll('#list .notice').forEach(el=>el.classList.toggle('selected',rowKey(rows[+el.dataset.index])===s.selected))
 const anchor=page>=1&&page<=6&&r?rows.findIndex(x=>rowKey(x)===s.selected):-1
 document.querySelectorAll('#list .dataRow').forEach((row,n)=>{
   row.classList.toggle('selected',n===anchor)
   row.querySelector('.recordName').setAttribute('aria-expanded',String(n===anchor))
 })
 if(anchor<0&&parkInspector(interactive&&!r))return
 $('workspace').classList.toggle('split',!!r&&anchor<0)
 if(!r){el.innerHTML='';return}
 const lease=r.type==='lease',profile=['home','person'].includes(r.type)
 const label=({home:'房源详情',person:'租客详情',lease:'合同详情',book:'定金详情'})[r.type]||'流水详情'
 let h='<div class="flex between paneHead">'+(trail.length>1?button('‹ 返回','stepBack()',''):'')+'<small>'+label+'</small>'+button('关闭 ×','selectRow(-1)','')+'</div>'+(s.receipt||'')
 if(r.home)h+='<div class=identity>'+linkTo(r.home.id,r.home.name)+(r.person?linkTo(r.person.id,r.person.name):'')+'</div>'
 else h+='<div class="flex between profileHead"><h2>'+esc(r.name)+'</h2>'+button(glyph('edit')+'编辑',"edit('profile','"+r.id+"')",'act editAction')+'</div>'
 if(lease)h+='<div class="lease12"><strong>'+r.start+' 至 '+r.end+'</strong><p>'+ (r.cancelled?'已作废':lead(r))+' · 签约日 '+esc(r.signedOn===undefined?r.day:r.signedOn||'未填')+'</p>'+feeDisclosure(r)+'</div>'
 if(lease||profile){
   const tabs=r.type==='home'?['概览','流水']:['概览','流水',lease?'资料与附件':'资料']
   h+='<div class="group detailTabs" role="group" aria-label="详情分类">'+tabs.map((t,i)=>'<button type="button" onclick="detailTab('+i+')" aria-pressed="'+(i===focus.tab)+'" class="'+(i===focus.tab?'on':'')+'">'+t+'</button>').join('')+'</div>'
   if(focus.tab===1)h+=timeline(r)
   else if(focus.tab===2){
     h+=moreDetails(r)
     if(profile)h+=archiveControl(r)
     if(lease&&!r.closed&&!r.rent&&!r.held&&!r.book&&!r.agentPaid&&!r.utilities&&!r.credit)h+='<details><summary>错误合同处理</summary>'+add('cancelLease','box',r.id)+'</details>'
   }else h+=lease?contractFilesLink(r,true)+contractSummary(r):archiveSummary(r)
 }else h+=transaction(r)
 el.innerHTML=h
 if(anchor>=0)inlineInspector(anchor,interactive,lease||profile)
}

// Long forms replace the workspace while the list and side-panel history stay mounted.
let editingPage=null
function editScreen(title,body,saveText){
 const back='返回'+names[page]
 editingPage={dirty:false,scroll:$('list').scrollTop,pane:$('pane').scrollTop,trigger:document.activeElement}
 $('crumb').textContent=names[page]
 $('modal').innerHTML=''
 $('editor').innerHTML='<form id=form><div class="editTop flex">'+button('‹ '+back,'leaveEditor()','box')+'<h1>'+title+'</h1><span class=sp></span><small><b class=warn>＊</b> 必填</small></div>'+
 '<div class=editScroll><div class=editBody>'+body+'<div id=preview></div></div></div>'+
 '<div class="editFoot flex"><p id=err role=alert></p><output id=estimate></output><span class=sp></span>'+button('取消','leaveEditor()','box')+'<button id=save class=primary>'+saveText+'</button></div></form>'
}
function endEditor(){
 const state=editingPage
 editingPage=null
 $('editor').innerHTML=''
 $('crumb').textContent=sectionName()
 $('list').scrollTop=state.scroll
 $('pane').scrollTop=state.pane
 state.trigger?.focus?.({preventScroll:true})
}
function leaveEditor(next){
 if(busy||!editingPage)return
 const exit=()=>{endEditor();next?.()}
 if(!editingPage.dirty){exit();return}
 const dialog=$('discard')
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

function editorFields({formType,key,input,amount,options,units,day}){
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
   group('联系与备注','',text('物业联系方式','manager'),wide(text('备注','note')))
 }
 if(formType==='person'){
   return '<div class="editGrid tenantForm">'+
     input('姓名 / 企业名称','name')+input('手机号码','contact','','tel','autocomplete="tel"')+options('身份','identity',['个人','企业'])+
     '<div class="tenantDocs">'+options('证件类型','documentType',['护照','其他'])+input('<span id="docLabel">身份证号码</span>','documentNo','','text','')+'</div>'+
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
   wide('<label>合同 PDF（选填）<input type=file id=leasePDF accept=".pdf,application/pdf"></label><small>上限 '+(nativeApp?'8':'1')+' MB · 保留历史版本 · 未加密</small>'))+
 group('租金与押金','一次付清默认按整期总价计算。',
   options('付款方式','cycle',cycles),options('计租方式','basis',[['auto','自动'],['month','月租'],['day','日租'],['year','年租'],['fixed','整期总价 · 分期按天分摊']]),amount('<span id=price>计租单价（元）</span>','amount',''),
   amount('押金总额（元）','deposit'),options('抵扣已有定金 · 先抵押金，余额抵租金','book',[]),options('是否有中介参与','broker12',[['0','无 · 直租'],['1','有']]),



   input('中介姓名','agent','','text','list="agents"')+'<datalist id=agents>'+[...new Set(db.leases.map(l=>l.agent).filter(Boolean))].map(a=>option(a,a)).join('')+'</datalist>',
   text('中介联系方式','agentContact'),options('佣金计算','mode',[['fixed','固定金额'],['percent','月租百分比']]),amount('<span id="feeLabel">佣金总额（元）</span>','fee'),options('佣金支付方式','commissionPlan',[['once','一次支付'],['quarters','每次收到租金付 ¼，共四次']]),wide('<div id="commissionPreview" role="status"></div>'))+
 group('代收费用与备注','未选费用由租客自缴。',wide(billingFields({items:[]})),options('是否有特殊费用','specialOn',[['0','无'],['1','有']]),input('特殊费用名称','specialName','','text','placeholder="如停车费，金额在录入时填写"'),wide(text('合同备注','note')))+
 group('首期与收租设置','未填收款日不计入现金统计。已抵扣定金勿重复录入。',
   amount('首期租金减免','discount'),count('提前收租天数','advance',pref.advance||0),count('提前提醒天数','remind',pref.remind||7),
   amount('期初已收押金','openHeld'),amount('期初已收租金','openRent'),input('期初收款日（选填）','openDay','','date','max="'+day+'"'),amount('期初未缴杂费','openUtility'))
}

function homeState(h){
 if(h.archived)return '已归档'
 if(db.leases.some(l=>l.unit===h.id&&active(l)))return '在租'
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
 const counts={'在租':0,'空置':0,'已预订':0,'暂停':0}
 for(const h of homes)counts[homeState(h)]++
 return {counts,scheduled:sum(monthly,'amount'),paid:sum(monthly,'paid'),
   due:sum(monthly.filter(b=>b.due<=d),'left'),future:sum(monthly.filter(b=>b.due>d),'left'),
   overdue:sum(bills.filter(b=>b.due<d),'left'),
   received:totals(db.cash.filter(x=>x.day.startsWith(monthKey))).rent}
}

// Overview: only materialize detail rows for the selected panel.
 const headings=['逾期与欠缴','到期日历','待结算']
 const eventLabels=['收租','起租','租约到期','杂费核对','预计入住']
 const fmt=d=>d.toISOString().slice(0,10)
 const move=(s,n)=>fmt(new Date(Date.parse(s)+86400000*n))
 const shift=(s,n)=>{const d=new Date(s);d.setUTCMonth(d.getUTCMonth()+n);return fmt(d)}
 const cash=n=>money(n).replace(/\.00$/,'')
 let panel=-1,focusDay='',monthStart='',counts=[]
 function resetOverview(){
   panel=-1;focusDay='';monthStart=''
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
     const reminder=feeReminder(l,d)
     if(reminder)add(l,3,reminder)
   }
   for(const b of db.bookings)if(!b.used&&b.arrival>=d)add(b,4,b.arrival)
   return events.sort((a,b)=>a.date.localeCompare(b.date)||a.kind-b.kind)
 }
 let agendaItems=[]
 function queue(){
   const d=today(),pending=tasks()
   const late=pending.filter(t=>['租金逾期','杂费待收','押金待补'].includes(t.cells[0])).map(t=>{
     if(t.cells[0]!=='租金逾期')return t
     const amount=total(t.r.bills.filter(b=>b.due<d).map(b=>b.left))
     return {...t,title:'收租金',action:"edit('pay','"+t.r.id+"',0,'late')",cells:[...t.cells.slice(0,4),cash(amount)]}
   })
   const settle=pending.filter(t=>t.group===2||['到期未退','定金待分配'].includes(t.cells[0]))
   agendaItems=agenda(d)
   counts=[late.length,agendaItems.filter(t=>t.date<move(d,30)).length,settle.length]
   monthStart=monthStart||d.slice(0,7)+'-01'
   if(panel===1)return agendaItems.filter(t=>focusDay?t.date===focusDay:monthStart===d.slice(0,7)+'-01'?t.date<move(d,30):t.date.slice(0,7)===monthStart.slice(0,7))
   return panel===0?late:panel===2?settle:[]
 }
 const control=(title,cmd,cls='',description='')=>'<button type="button" class="'+cls+'" '+(description?'aria-label="'+esc(description)+'"':cls==='prev'?'aria-label="上个月"':cls==='next'?'aria-label="下个月"':cmd>=0&&cmd<=2?'aria-expanded="'+(panel===cmd)+'"':'')+' onclick="unitDash('+cmd+')">'+title+'</button>'
 function unitDash(cmd,v){
   if(cmd===3){monthStart=shift(monthStart,v);focusDay=''}
   else if(cmd===4)focusDay=focusDay===v?'':v
   else if(cmd===5){monthStart=today().slice(0,7)+'-01';focusDay=today()}
   else {panel=panel===cmd?-1:cmd;monthStart='';focusDay=''}
   Object.assign(st(),{selected:'',trail:[],receipt:''})
   render()
   if(panel>=0)document.getElementById('u11menu')?.scrollIntoView?.({block:'start'})
   else $('list').scrollTop=0
 }
 function calendar(d){
   const start=(new Date(monthStart).getUTCDay()+6)%7
   let h='<div class="u11cal"><div class="u11month">'+control('‹','3,-1','prev')+'<b>'+monthStart.slice(0,4)+' 年 '+Number(monthStart.slice(5,7))+' 月</b>'+control('›','3,1','next')+control('今天','5')+'</div><div class="u11days">'+[...'一二三四五六日'].map(s=>'<small>'+s+'</small>').join('')+'<span></span>'.repeat(start)
   for(let date=monthStart;date<shift(monthStart,1);date=move(date,1)){
     const kinds=[...new Set(agendaItems.filter(t=>t.date===date).map(t=>t.kind))]
     h+=control(Number(date.slice(8))+'<span>'+kinds.map(k=>'<i class="dot'+k+'"></i>').join('')+'</span>',"4,'"+date+"'",(date===d?'today ':'')+(focusDay===date?'picked':''),date+' '+kinds.map(k=>eventLabels[k]).join('、'))
   }
   return h+'</div><div class="u11legend">'+eventLabels.map((s,i)=>'<span><i class="dot'+i+'"></i>'+s+'</span>').join('')+'</div></div>'
 }
 function overview(homes,d){
   if(!db.leases.length){
     const steps=['新增房源','新增租客','登记签约'],ok=[homes.length,db.people.some(p=>!p.archived),false],i=ok.findIndex(v=>!v)
     return '<div class="start12"><h2>登记第一份合同</h2><p>'+steps.map((v,j)=>(ok[j]?'✓ ':j+1+' · ')+v).join('　→　')+'</p>'+add(['home','person','lease'][i],'primary')+'</div>'
   }
   const x=overviewFigures(homes,d)
   const pct=(a,b)=>b?Math.round(a*100/b)+'%':'—'
   const metric=(name,value)=>'<div><small>'+name+'</small><b>'+value+'</b></div>'
   const progress=(n,total)=>'<div class="u11track"><div style="width:'+(total?100*n/total:0)+'%"></div></div>'
   let h='<div class="u11"><div class="u11grid"><div class="u11box"><div class="u11top"><h2>本月应收租金</h2></div><div class="u11hero">'+cash(x.scheduled)+'<small>已收 '+pct(x.paid,x.scheduled)+'</small></div>'+progress(x.paid,x.scheduled)+'<div class="u11numbers">'+metric('本期已收',cash(x.paid))+metric('到期待收',cash(x.due))+metric('尚未到期',cash(x.future))+'</div></div>'
   h+='<div class="u11box"><div class="u11top"><h2>房源概况</h2>'+button('全部房源 ↗','openHomes(0)','plain')+'</div><div class="u11hero">'+homes.length+' 套<small>出租率 '+pct(x.counts.在租,homes.length)+'</small></div>'+progress(x.counts.在租,homes.length)+'<div class="u11numbers">'+Object.entries(x.counts).map(([s,n],i)=>button(metric(s,n)+glyph('arrow'),'openHomes('+[1,2,4,5][i]+')','plain')).join('')+'</div></div></div>'
   h+='<div id="u11menu">'+headings.map((t,i)=>control('<b>'+t+'</b><small>'+(i===1?'未来 30 天 · ':'')+counts[i]+' 项</small><strong>'+(i===panel?'−':'+')+'</strong>',i,i===panel?'picked':'')).join('')+'</div>'
   if(panel<0)return h+'</div>'
   const heading=panel===1?(focusDay||(monthStart===d.slice(0,7)+'-01'?'未来 30 天':monthStart.slice(0,7)))+' · 日程':''
   return h+'<div class="u11body">'+(panel===1?calendar(d):'')+'<div class="u11items">'+(heading?'<div class="u11top"><b>'+heading+'</b></div>':'')+ (rows.map((t,i)=>{
     const [what,name,who,date,value]=t.cells
     return '<div class="notice" data-index="'+i+'">'+button('<b>'+esc(name)+' · '+esc(who)+'</b><small>'+'<span class="status12 '+(/逾期/.test(what)?'late':/押金|待付/.test(what)?'amber':panel===1?'green':'')+'">'+esc(what)+'</span><time>'+ (date==='—'?'日期未定':esc(date)+(date===d?' · 今天':/逾期/.test(what)&&date<d?' · 已逾期 '+Math.round((Date.parse(d)-Date.parse(date))/86400000)+' 天':''))+'</time>'+'</small>','selectRow('+i+')','plain')+'<b>'+(value==='—'?'':esc(value))+'</b>'+rowButton(t,i)+'</div>'
   }).join('')||'<p>暂无事项</p>')+'</div></div></div>'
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
   const ok=await download('UNIT-租金提醒-'+today()+'.png',new Uint8Array(await blob.arrayBuffer()))
   if(ok)$('modal').close()
 }catch(e){$('err').textContent=String(e)}
}

// Keep one inspector, including its history and event handlers. Detach before replacing the list.
let inlineHost=null,foldEffect=null
function parkInspector(collapse=false){
 if(!inlineHost)return false
 const host=inlineHost,el=$('pane'),clip=host.firstElementChild.firstElementChild
 foldEffect?.cancel()
 foldEffect=null
 if(collapse){
   host.previousElementSibling?.querySelector('.recordName')?.focus({preventScroll:true})
   if(clip.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
     el.setAttribute('inert','')
     foldEffect=clip.animate([{height:clip.offsetHeight+'px'},{height:'0px'}],{duration:165,easing:'ease-in'})
     foldEffect.onfinish=()=>{
       if(inlineHost!==host)return
       parkInspector()
       el.replaceChildren()
     }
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
   if(clip.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
     foldEffect=clip.animate([{height:'0px'},{height:clip.scrollHeight+'px'}],{duration:245,easing:'cubic-bezier(.2,.72,.22,1)'})
     foldEffect.onfinish=()=>{if(inlineHost?.previousElementSibling===row)revealRecord(row)}
   }
   revealRecord(row)
   requestAnimationFrame(()=>{if(inlineHost?.previousElementSibling===row)revealRecord(row)})
 }
}
