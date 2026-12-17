function utilityFor(lease){
 return {id:lease.id,unit:lease.unit,start:lease.start,end:lease.end,home:lease.home.name,
  person:lease.person.name,no:lease.number,fees:lease.rules||utilityDefaults(),log:lease.readings||[]}
}
async function saveUtility(lease,updates){
 check(!busy,'正在保存，请稍候')
 busy=true
 try{
  const e={v:1,type:'utility',utilityVersion:1,id:uuid(),lease:lease.id,day:today(),...updates}
  replay([...events,e])
  apply(await commitRecord(e))
 }finally{busy=false}
}
function ruleEditor(node,source,changed=()=>{}){
 const copy=()=>source.map(x=>({...x}))
 let items=copy(),more=false
 node.values=()=>items.map(x=>({...x}))
 function draw(){
 const row=(x,i)=>'<div class="urLine"><span>'+esc(x.name)+'</span><div>'+['租客付','房东付','不涉及'].map(p=>'<button type="button" data-row="'+i+'" aria-pressed="'+(x.payer===p)+'">'+p+'</button>').join('')+'</div></div>'+(i<3&&x.payer!=='不涉及'?'<label class="rateEdit">参考单价（元 / '+['吨','度','立方米'][i]+'）<input inputmode="decimal" placeholder="选填" data-price="'+i+'" value="'+esc(x.rate||'')+'"></label>':'')
 node.innerHTML=items.slice(0,2).map(row).join('')+'<button type="button" class="urMore" aria-expanded="'+more+'">'+(more?'−':'＋')+' 其他费用</button>'+(more?items.slice(2).map((x,i)=>row(x,i+2)).join('')+'<div class="urLine"><input maxlength="24" placeholder="自定义费用名称" aria-label="自定义费用名称"><button class="urAdd" type="button">＋ 添加</button></div><small role="alert"></small>':'')
 }
 node.oninput=e=>{const i=e.target.dataset.price;if(i!=null){items[i].rate=e.target.value.trim();changed()}}
 node.onclick=e=>{
 const b=e.target.closest('button')
 if(!b)return
 if(b.classList.contains('urMore'))more=!more
 else if(b.classList.contains('urAdd')){
 const name=node.querySelector('input').value.trim()
 if(!name||items.some(x=>x.name===name)){node.querySelector('small').textContent='请填写不重复的费用名称';return}
 items.push({name,payer:'不涉及'});changed()
 }else{items[+b.dataset.row].payer=b.textContent;changed()}
 draw()
 }
 node.onkeydown=e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT'&&e.target.dataset.price==null){e.preventDefault();node.querySelector('.urAdd').click()}}
 draw()
}
function initRules(type,key,lease,modifying,el){
 const area=$('urEditor')
 if(!area||!['lease','home'].includes(type))return
 const source=type==='home'?db.homes.find(x=>x.id===key)?.rules:modifying?utilityFor(lease).fees:db.homes.find(x=>x.id===el('unit').value)?.rules
 ruleEditor(area,source||utilityDefaults(),()=>{editingPage.dirty=true})
}
function expenseCategory(){
 const group=['维修维护','保洁','家具家电','装修','水电及杂费','中介费','其他']
 const names=utilityDefaults().map(x=>x.name)
 const opt=x=>'<button type="button" data-cat="'+x+'">'+x+'</button>'
 return '<div class="urPick">分类<input type="hidden" name="category" value="维修维护"><button type="button" id="urButton" aria-expanded="false">维修维护</button><div hidden id="urMenu">'+group.map(x=>x==='水电及杂费'?'<div id="urParent"><button type="button" aria-expanded="false">水电及杂费　›</button><div hidden id="urSub">'+names.map(opt).join('')+opt('自定义费用')+'</div></div>':opt(x)).join('')+'</div></div>'
}
function expenseSetup(el){
 const unit=el('unit'),cat=el('category'),menu=$('urMenu'),sub=$('urSub'),bar=$('urButton'),parent=$('urParent'),extra=$('urExtra'),who=$('urWho')
 const utilityNames=utilityDefaults().map(x=>x.name)
 function expand(open){
 sub.hidden=!open;parent.firstElementChild.setAttribute('aria-expanded',String(open))
 }
 function open(on){
 menu.hidden=!on;bar.setAttribute('aria-expanded',String(on));expand(false)
 }
 function sync(){
 const u=utilityNames.includes(cat.value)||['自定义费用','水电燃气'].includes(cat.value)
 bar.textContent=(u?'水电及杂费 / ':'')+cat.value
 extra.hidden=!u
 $('urName').parentElement.hidden=cat.value!=='自定义费用'
 const live=db.leases.filter(l=>(!l.closed||l.pendingClose)&&l.unit===unit.value).sort((a,b)=>Number(!!a.pendingClose)-Number(!!b.pendingClose))
 who.innerHTML=live.map(l=>option(l.id,l.person.name+' · '+l.number+(l.pendingClose?' · 待核算':''))).join('')
 $('urRecover').checked=false
 $('urLink').hidden=!live.length
 who.hidden=true
 }
 $('urRecover').onchange=()=>who.hidden=!$('urRecover').checked
 unit.addEventListener('change',sync)
 cat.addEventListener('input',sync)
 bar.onclick=()=>{open(menu.hidden);if(!menu.hidden)menu.querySelector('button').focus()}
 parent.onmouseenter=()=>expand(true)
 parent.firstElementChild.onclick=()=>{expand(true);sub.querySelector('button').focus()}
 for(const b of menu.children)if(b!==parent)b.onmouseenter=()=>expand(false)
 menu.onclick=e=>{
 const v=e.target.dataset.cat
 if(!v)return
 cat.value=v;cat.dispatchEvent(new Event('input',{bubbles:true}));open(false);bar.focus()
 }
 menu.onkeydown=e=>{
 if(e.key==='Escape'){e.preventDefault();e.stopPropagation();open(false);bar.focus();return}
 if(e.key==='ArrowRight'&&e.target===parent.firstElementChild){parent.firstElementChild.click();return}
 if(e.key==='ArrowLeft'){expand(false);parent.firstElementChild.focus();return}
 if(!['ArrowDown','ArrowUp'].includes(e.key))return
 e.preventDefault()
 const opts=[...(sub.contains(e.target)?sub:menu).querySelectorAll('button')].filter(x=>sub.contains(e.target)===sub.contains(x))
 opts[(opts.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)+opts.length)%opts.length].focus()
 }
 $('form').addEventListener('pointerdown',e=>{if(!e.target.closest('.urPick'))open(false)})
 bar.parentElement.onfocusout=e=>{if(e.relatedTarget&&!bar.parentElement.contains(e.relatedTarget))open(false)}
 sync()
}
function expenseRead(e){
 if($('urExtra').hidden)return
 const name=e.category==='自定义费用'?$('urName').value.trim():e.category
 check(name,'请填写费用名称')
 e.utilityLabel=name;e.category='水电及杂费';e.utilityMode='房东支出'
 if($('urRecover').checked){
 check($('urWho').value,'请选择关联合同')
 e.utilityLease=$('urWho').value;e.utilityMode='房东代付'
 }
}
function debtSummary(l,close=false){
 const rows=debtRows(l)
 if(!rows.length)return ''
 return '<details class="dueTable" ><summary>已有杂费 · '+(l.closed&&!l.pendingClose?'已纳入退租结算':'待收 '+money(l.utilities)+(close?'（已计入）':''))+'</summary>'+
 rows.map(x=>'<div class="dueItem"><b>'+esc(x.name)+'　'+money(x.amount)+'</b><small>'+esc(x.day)+'　已收 '+money(x.paid)+(x.free?'　免收 '+money(x.free):'')+'　'+(l.closed&&!l.pendingClose?'并入结算 ':'剩余 ')+money(outstanding(x))+'</small></div>').join('')+(close?'<small>待收部分已计入退租金额。下方仅填未覆盖的费用。</small>':'')+'</details>'
}
function paymentItems(l,on){
 const items=debtRows(l).filter(x=>outstanding(x)>0)
 $('shares').innerHTML=items.map((x,i)=>'<details class="shareRow"><summary><span>'+esc(x.name)+'<small>'+esc(x.day)+'</small></span><b id="shareValue'+i+'"></b></summary><div class="pair"><label>本次收回<input type="number" min="0" step="0.01" id="sp'+i+'" value="'+(on?outstanding(x)/100:0)+'"></label><label>免收金额<input type="number" min="0" step="0.01" id="sf'+i+'" placeholder="选填"></label></div><small>待收 '+money(outstanding(x))+' · 未收部分保留在待收款中</small></details>').join('')
}
function readShares(e){
 const items=debtRows(db.leases.find(l=>l.id===e.lease)).filter(x=>outstanding(x)>0)
 e.shares=items.map((x,i)=>{
  const paid=fen($('sp'+i).value||'0'),free=fen($('sf'+i).value||'0')
  $('shareValue'+i).textContent=(paid===outstanding(x)?'全额收回 ':paid?'收回 ':'')+(paid||!free?money(paid):'')+(free?'　免收 '+money(free):'')
  check(paid+free<=outstanding(x),x.name+'收回和免收合计超过待收金额')
  return {id:x.id,paid,free}
 }).filter(x=>x.paid||x.free)
 e.utilPaid=total(e.shares.map(x=>x.paid))
 const waived=total(e.shares.map(x=>x.free))
 $('save').textContent=(e.rent+e.security+e.surplus+e.utilPaid?'确认收款 '+money(e.rent+e.security+e.surplus+e.utilPaid):'确认')+(waived?' · 免收 '+money(waived):'')
}
function showExpenseReference(l,name,i,day){
 const box=$('ucHistory'+i)
 const key=JSON.stringify([day,name])
 if(box.lastKey===key)return
 box.lastKey=key
 const rows=db.cash.filter(r=>r.type==='expense'&&r.unit===l.unit&&r.day>=l.start&&(r.day<=day||r.utilityLease===l.id)&&
   (!r.utilityLease||r.utilityLease===l.id)&&(r.utilityLabel||r.category)===name).sort((a,b)=>b.day.localeCompare(a.day))
 box.innerHTML=''
 if(!name||!rows.length)return
 const items=rows.map(r=>{
   const d=debtRows(l).find(x=>x.id===r.id)
   const status=!d?'房东支付':[
    d.paid?'已收回 '+money(d.paid):'',d.free?'已免收 '+money(d.free):'',outstanding(d)?'待收 '+money(outstanding(d)):''
   ].filter(Boolean).join(' · ')
   return '<tr class="refLine"><td><time>'+esc(r.day)+'</time></td><td>'+esc(status)+'</td><td>'+money(-r.amount)+'</td></tr>'
 }).join('')
 box.innerHTML='<table><caption>本租期'+esc(name)+'支出 · '+rows.length+' 笔</caption><thead><tr><th>支付日</th><th>收回情况</th><th>支出金额</th></tr></thead><tbody>'+items+'</tbody></table><small>仅供核对，不计入本次差额。</small>'
}
function recordsCount(l,i){return l.log.filter(x=>x.type!=='退租'&&x.values[i]!=null).length}
function utilitySwitch(lease){
 const l=utilityFor(lease)
 const items=l.fees.map((x,i)=>x.payer==='租客付'?ucItem(l,x.name,i):'').join('')
 return '<section class="uc"><div class="ucBar" id="ucSummary">水电及其他费用<button type="button" id="ucLaunch">＋ 核算 ›</button></div>'+
 '<div hidden id="ucBody"><div class="ucBar"><h2>费用核算</h2><button type="button" id="ucBack">取消 ×</button></div><p>'+esc(l.home)+' · '+esc(l.person)+'</p>'+debtSummary(lease,true)+
 '<div id="ucItems">'+items+'</div><button type="button" id="ucAdd">＋ 添加其他费用</button><p id="ucError" role="alert"></p><div id="ucTotal" aria-live="polite"></div><div class="urButtons"><button type="button" id="ucClear">不核算费用</button><button type="button" class="primary" id="ucDone">完成核算</button></div></div></section>'
}
function ucItem(l,name,i){
 const meter=i<3,unit=['吨','度','立方米'][i],records=meter?l.log.filter(x=>x.values[i]!=null):[]
 const last=records.at(-1),end=last?.type==='退租'?records.pop():null
 const base=records.findLast(x=>x.settled?.[i])||records.find(x=>x.type==='入住')||records[0]
 const rate=l.fees[i]?.rate||''
 const field=(label,key,value='',hint='选填')=>'<label>'+label+'<input inputmode="decimal" autocomplete="off" id="uc'+key+i+'" value="'+esc(String(value))+'" placeholder="'+hint+'"></label>'
 const modes=base?'<label class="ucCheck"><input type="checkbox" id="ucHand'+i+'">手填金额</label>':''
 return '<div class="ucRow" data-fee="'+i+'"><div class="ucBar"><b>'+(name?esc(name):'<input maxlength="24" placeholder="费用名称" id="ucName'+i+'">')+'</b>'+modes+'</div>'+
 (base?'<div id="ucAuto'+i+'"><details class="ucStart"><summary id="ucStart'+i+'">计费起点</summary><label>选择起始读数<select id="ucBase'+i+'">'+[base,...records.filter(x=>x!==base)].map(x=>option(String(l.log.indexOf(x)),x.day+' · '+(x.settled?.[i]?'已结清':x.type)+' · '+x.values[i]/1000+' '+unit)).join('')+'</select></label></details>'+
 '<div class="ucFields">'+field('退租读数（'+unit+'）','End',end?end.values[i]/1000:'')+field('单价（元 / '+unit+'）','Rate',rate)+'</div><div class="math" id="ucMath'+i+'"></div></div>':meter?'<small>没有起始读数，可直接填写账单。</small>':'')+
 '<div id="ucManual'+i+'">'+field('本期应付（元）','Cost','','按账单填写')+'</div>'+
 '<div class="ucFields ucAdjust">'+field('已预付房东（元）','Paid','')+'<label class="ucCheck"><input type="checkbox" disabled id="ucWaive'+i+'">免收差额</label></div>'+
 '<div class="refBox" id="ucHistory'+i+'"></div>'+
 '<div id="ucOverlap'+i+'" hidden><label class="ucCheck"><input type="checkbox" id="ucCheck'+i+'">确认本次金额不含上方已有费用</label></div>'+
 '<div class="ucBar"><span id="ucResult'+i+'"></span></div><small class="problem" role="alert" id="ucProblem'+i+'"></small></div>'
}
function utilityDiff(n){return n?(n>0?'补收 ':'退还 ')+money(Math.abs(n)):'已结清'}
function utilityRead(lease,e){
 if(!$('ucBody').active)return
 const l=utilityFor(lease),items=[],errors=[],seen=new Set()
 e.exitValues=[null,null,null]
 for(const row of $('ucItems').querySelectorAll('[data-fee]')){
  const i=+row.dataset.fee,get=k=>$('uc'+k+i),cost=get('Cost'),paid=get('Paid'),hand=get('Hand'),waive=get('Waive'),auto=hand&&!hand.checked
  const name=l.fees[i]?.name||get('Name')?.value.trim()
  get('Problem').textContent=get('Result').textContent=''
  get('Overlap').hidden=true;waive.disabled=true
  showExpenseReference(lease,name,i,e.day)
  get('Manual').hidden=!!auto
  cost.readOnly=!!auto
  let basis=''
  try{
   if(hand){get('Auto').hidden=!auto;get('Math').textContent=''}
   if(auto){
    cost.value=''
    const raw=get('End').value.trim(),price=get('Rate').value.trim()
    const start=l.log[+get('Base').value],last=l.log.filter(x=>x.values[i]!=null).at(-1)
    get('Start').textContent='起点 '+start.values[i]/1000+' '+['吨','度','立方米'][i]+' · '+start.day+(recordsCount(l,i)>1?'　调整':'')
    get('Start').parentElement.hidden=recordsCount(l,i)<2
    if(!raw&&!paid.value){get('Math').textContent='起始读数 '+start.values[i]/1000+' '+['吨','度','立方米'][i];continue}
    const end=Math.round(+raw*1000)
    check(/^\d{1,9}(\.\d{1,3})?$/.test(raw),'请填写退租读数')
    check(last.day<=e.day,'退租日期早于记录，请核对日期或手填金额')
    const prev=l.log.filter(x=>x.type!=='退租'&&x.values[i]!=null).at(-1)
    check(end>=prev.values[i],'读数低于上次的 '+prev.values[i]/1000+'，换表可手填金额')
    const usage=end-start.values[i],unit=['吨','度','立方米'][i]
    basis=usage/1000+' '+unit
    get('Math').textContent='用量 '+basis
    if(last.type!=='退租'||end!==last.values[i])e.exitValues[i]=end
    if(!price&&!paid.value)continue
    check(/^\d{1,7}(\.\d{1,4})?$/.test(price),'请核对单价，最多四位小数')
    const cents=Number((BigInt(usage)*BigInt(Math.round(+price*10000))+50000n)/100000n)
    cost.value=(cents/100).toFixed(2)
    basis+=' × '+price+' 元'
    get('Math').textContent=start.values[i]/1000+' → '+end/1000+'　'+basis+' = '+money(cents)
   }
   if(!cost.value&&!paid.value)continue
   check(name&&!seen.has(name),'请填写不重复的费用名称')
   seen.add(name)
   check(cost.value!=='','请填写应付金额，无需支付请填 0')
   const due=fen(cost.value),advance=fen(paid.value||'0'),diff=due-advance
   if(diff<=0)waive.checked=false
   waive.disabled=diff<=0
   const waived=diff>0&&waive.checked,amount=waived?0:diff
   if(amount&&debtRows(lease).some(x=>x.name===name||x.opening)){
    get('Overlap').hidden=false
    check(get('Check').checked,'请核对已有费用。重复项目请留空。')
   }
   get('Result').textContent=waived?'已免收 '+money(diff):utilityDiff(amount)
   items.push({name,due,advance,waived,amount,basis})
  }catch(err){get('Problem').textContent=err.message;errors.push(err.message)}
 }
 e.utilityItems=items
 e.utilityNet=total(items.map(x=>x.amount))
 $('ucBody').result=items.length?utilityDiff(e.utilityNet):e.exitValues.some(x=>x!=null)?'已抄表':''
 $('ucTotal').textContent=(errors.length?'有效项目小计　':'本次差额　')+(e.utilityNet?utilityDiff(e.utilityNet):money(0))
 check(!errors.length,'还有 '+errors.length+' 项需要核对')
}
function setupStep(f,lease,preview){
 const body=$('ucBody'),launch=$('ucLaunch'),l=utilityFor(lease)
 let snapshot,oldCount,wasOn
 function show(on){
 f.classList.toggle('urStep',on);body.hidden=!on;$('ucSummary').hidden=on
 $('modal').scrollTop=0
 if(on)$('ucBack').focus();else launch.focus()
 }
 launch.onclick=()=>{
 snapshot=[...body.querySelectorAll('input,select')].map(x=>[x,x.value,x.checked]);oldCount=$('ucItems').children.length;wasOn=body.active
 body.active=true;show(true);preview()
 }
 $('ucBack').onclick=()=>{
 while($('ucItems').children.length>oldCount)$('ucItems').lastElementChild.remove()
 for(const [x,value,checked] of snapshot){x.value=value;x.checked=checked}
 body.active=wasOn;show(false);preview()
 }
 $('ucClear').onclick=()=>{body.active=false;launch.textContent='＋ 核算 ›';show(false);preview()}
 $('ucAdd').onclick=()=>{
 const i=l.fees.length+$('ucItems').children.length
 $('ucItems').insertAdjacentHTML('beforeend',ucItem(l,'',i));$('ucName'+i).focus()
 }
 $('ucDone').onclick=()=>{
 preview()
 if($('err').textContent)return
 launch.textContent=body.result?body.result+'  ›':'＋ 核算 ›'
 body.active=!!body.result;show(false);preview()
 }
}
function utilityLines(e){
 return (e.utilityItems||[]).map(x=>[x.name+(x.basis?' · '+x.basis:'')+' · 应付 '+money(x.due)+' / 预付 '+money(x.advance),x.waived?'免收 '+money(x.due-x.advance):utilityDiff(x.amount)])
}
function mountUtility(host,lease){
 const l=utilityFor(lease)

 const document=host.attachShadow({mode:'open'})
 document.innerHTML=`<style>
*{box-sizing:border-box}:host{display:block;min-width:0;white-space:normal;cursor:default;container-type:inline-size;--m:"MiSans VF",MiSans,"PingFang SC",sans-serif;--r:"WenYuan Rounded SC VF","文渊圆体 VF","PingFang SC",sans-serif;--ink:#101113;--line:#d6dfda;--soft:#eff4f1;--sub:#52615b;--green:#005534;--leaf:#05bf46;--yellow:#ffda16;margin:0;background:white;color:var(--ink);font:400 15px/1.55 var(--r);font-variant-numeric:tabular-nums}
button,input,select{font:inherit;background:white;color:inherit;border:1px solid #9baa9f;min-height:36px;border-radius:0;padding:6px 13px;max-width:100%;min-width:0}
button{font-weight:700;color:var(--green);cursor:pointer;white-space:nowrap;font-size:14px}button:hover{background:var(--soft);border-color:var(--ink);color:var(--ink)}
button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid #008047;outline-offset:2px;z-index:2}
select{appearance:none;padding-right:35px;cursor:pointer}.sel{display:inline-flex;position:relative}.sel:after{content:"";position:absolute;right:14px;top:calc(50% - 5px);width:6px;height:6px;border:solid currentColor;border-width:0 1.7px 1.7px 0;transform:rotate(45deg);pointer-events:none}
.primary{background:var(--ink);color:white;border-color:var(--ink);padding-inline:21px}.primary:hover{background:var(--green);color:white}.plain{border:0;background:transparent;color:var(--ink);padding-inline:7px}.link{border:none;background:transparent;text-decoration:underline;text-underline-offset:4px;padding-inline:3px}
[hidden]{display:none!important}.flex,header,.actions{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.grow{flex:1}
header{height:55px;background:var(--ink);color:white;padding-inline:3.4vw;gap:20px}
.logo{font:700 28px/1 var(--m);letter-spacing:-1.5px}.logo i{font-style:normal;color:var(--leaf);margin-left:5px}header span{padding-left:20px;border-left:1px solid #747976}header small{color:#d8e5de}
main{max-width:1500px;margin:auto;padding:24px 3.4vw 36px}h1,h2,h3,p{margin:0}h1{font:700 32px/1.25 var(--m);letter-spacing:-1px}h2{font:630 21px/1.35 var(--m)}h3{font:520 15px var(--m)}
small,.muted{font-size:13px;color:var(--sub)}.num,time,input[type=date],input[type=number]{font:400 14px var(--m)}
.workspace{display:grid;grid-template-columns:minmax(217px,23%) 1fr;gap:clamp(20px,3vw,54px);border-top:2px solid var(--ink);margin-top:18px}
aside{border-right:1px solid var(--line);padding-right:18px}aside h3{margin:20px 0 13px}mark{color:var(--ink);font:520 13px var(--m);padding:1px 6px;background:var(--yellow);margin-left:6px}
#leases button{width:100%;border:none;border-top:1px solid var(--line);text-align:left;display:block;padding:16px 12px 16px 16px;color:var(--ink)}
#leases button[aria-pressed=true]{background:#e4f1e9;box-shadow:inset 4px 0 var(--leaf)}
#leases strong{font-size:18px;display:block}#leases small{display:block;margin-top:5px;font-weight:450}#leases button:last-child{border-bottom:1px solid var(--line)}
article{min-width:0}.identity{padding:19px 0 14px}.identity strong{font-size:24px}.status{font-weight:750;font-size:13px;background:#d6f5e4;color:#005134;padding:3px 8px}.intro{color:var(--sub);margin-top:3px;font-size:14px}.intro span{margin-right:13px}
.tabs{border-bottom:2px solid var(--ink);gap:0}.tabs button{font:520 15px var(--m);color:var(--ink);border:0;padding:10px 19px}.tabs [aria-pressed=true]{background:var(--ink);color:white}.tabs .link{font:700 14px var(--r);color:var(--green);padding-right:0}
.tip{margin:16px 0;color:#40594d;font-size:14px}
.fee{display:grid;grid-template-columns:minmax(100px,1fr) minmax(325px,2.2fr) 106px;align-items:center;gap:18px;padding:10px 8px;border-bottom:1px solid var(--line);min-height:57px}
.fee.head{min-height:0;padding-block:8px;color:var(--sub);font:450 13px var(--m);background:#f1f5f3}
.fee .last{text-align:center}.fee b{font-size:16px;overflow-wrap:anywhere}.fee .choice{display:flex;gap:3px;align-items:center}
.choice button{flex:1;min-height:32px;padding:4px 7px;background:white;border:1px solid transparent;font-weight:500;color:#49564f}
.choice button:hover{border-color:#9baa9f}
.choice button[aria-pressed=true]{background:#dbf3e6;color:#005134;font-weight:750}
.choice button[data-v="房东付"][aria-pressed=true]{background:#d7f1f9;color:#0c4759}
.choice button[data-v="不涉及"][aria-pressed=true],.choice button[data-v="待协商"][aria-pressed=true]{background:#e7ebe9;color:#3e4943}
.fee.na>b{color:#77847d}.tick{display:flex;align-items:center;justify-content:center;min-height:32px;cursor:pointer}.tick input{min-height:0;width:18px;height:18px;accent-color:var(--green);cursor:pointer}
.other{padding:10px 0;border-bottom:1px solid var(--line)}.other button{padding-left:8px}
.foot{position:sticky;bottom:0;background:white;border-top:2px solid var(--ink);margin-top:18px;padding:14px 0;z-index:2}.foot b{font-weight:700}
.note{margin-top:6px;font-size:13px;color:var(--sub)}.terms{background:var(--soft);padding:16px 18px;border-left:4px solid var(--leaf);line-height:1.9;margin:12px 0;overflow-wrap:anywhere}
.dialoghead{margin-bottom:16px}dialog{color:var(--ink);width:min(540px,94vw);padding:24px;border:2px solid var(--ink);max-height:90dvh;overflow:auto}dialog::backdrop{background:#10111355}dialog .actions{justify-content:end;margin-top:20px}
#err{color:#a22712;font-weight:600;margin-top:9px}#msg{color:var(--green);font-weight:600}#msg:empty,#err:empty{display:none}.field{display:grid;gap:6px;margin-bottom:14px}
.meter{display:grid;grid-template-columns:1fr 1.4fr 1.45fr 1fr;align-items:center;gap:12px;padding:14px 0;border-bottom:1px solid var(--line)}
.meter input{width:100%;padding:8px 7px}.meter small{display:block;font-size:12px}.meter.head{font-size:13px;color:var(--sub);padding:9px 0}.meter output{text-align:right;font-weight:700}.meter.head span:last-child{text-align:right}
.empty{padding:45px 15px;text-align:center;background:var(--soft)}.empty p{margin:8px 0 19px;color:var(--sub)}table{width:100%;border-collapse:collapse;font-size:14px;white-space:nowrap}td,th{text-align:right;padding:12px 10px;border-bottom:1px solid var(--line)}th{font:450 13px var(--m);background:var(--soft);color:var(--sub)}th:first-child,td:first-child,th:nth-child(2),td:nth-child(2){text-align:left}.scroll{overflow:auto}
@media(max-width:940px){.workspace{display:block}aside{border:0;padding:0}aside h3{display:none}#leases{display:flex;overflow:auto;margin-top:14px}#leases button{padding:10px 13px;border-bottom:1px solid var(--line)}#leases strong{font-size:16px}}
@container(max-width:585px){header{gap:8px}header span{font-size:13px;padding-left:9px}header small{font-size:11px}.logo{font-size:22px}main{padding:15px 4vw}h1{font-size:26px}.fee{grid-template-columns:1fr auto;gap:4px;padding:10px 0}.fee .choice{grid-row:2;grid-column:1/-1}.fee.head{display:none}.tick:before{content:'写入合同';margin-right:6px;font-size:13px}.choice button{padding-inline:3px}.tabs button{padding:10px}.identity strong{font-size:21px}.intro .num{display:block;margin-top:5px;font-size:12px}.foot{gap:8px}.foot b{font-size:13px}.foot button{padding-inline:8px}dialog{padding:16px}.meter{gap:6px;font-size:13px}.meter input{font-size:14px}}
.payrow{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere}
.sub{margin-top:25px;border-top:2px solid var(--ink);padding:14px 0 3px}
.end{margin-top:20px;justify-content:flex-end}
.tabs button{padding:10px 14px}
.status{white-space:nowrap}
.terms.flex{gap:15px}
.field input,.field select,.field .sel{width:100%}
@media(max-width:720px){.tabs button{padding:8px 6px;font-size:13px}.payrow{gap:7px}.payrow button{padding-inline:8px}#reset{font-size:12px}.tabs{row-gap:4px}}
#tabs{padding:5px 0 9px}#tabs h2{font-size:18px}.feeName{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.feeName b{font-size:16px;overflow-wrap:anywhere}.feeName .link{padding:0;min-height:24px;font-size:13px}.fee.na b{color:#79837d}.foot{position:static;margin-top:0;border-top:0;padding:14px 0 22px}.disclose{display:flex;align-items:center;text-align:left;width:100%;font:520 16px var(--m);color:var(--ink);gap:14px;padding:11px 8px;border:0;border-top:1px solid var(--line)}.disclose b{font:630 19px var(--m);color:var(--green)}.disclose[aria-expanded=true]{background:var(--soft)}#folds .end{margin-bottom:15px}#msg{margin-top:12px}.other{padding:5px 0}
 .tabs button{font-size:14px;padding:9px 12px}.fee{grid-template-columns:minmax(80px,1fr) minmax(240px,2fr) 85px;gap:8px}.foot{flex-wrap:wrap}summary{cursor:pointer;color:#005534;margin-top:10px} #msg{font-size:13px}.tabs{padding:0!important}.toprow{padding-bottom:10px} @container(max-width:560px){.fee{grid-template-columns:1fr auto}.fee .choice{grid-column:1/-1}.tabs button{padding:8px;font-size:13px}.foot{gap:6px}}:host{background:transparent;--line:#cedcd4;--r:var(--face);--m:var(--display)}
#tabs{border-bottom:1px solid var(--line);gap:18px;align-items:center;padding-bottom:5px!important}
#tabs [data-action=tab]{font:700 14px var(--r);padding:9px 1px;background:transparent;color:#495e52;border-bottom:3px solid transparent;margin-bottom:-6px;min-height:40px}
#tabs [aria-pressed=true],#tabs [data-action=tab]:hover{color:#101113;border-color:#005534}
#tabs [data-action=read]{margin-left:auto;border:1px solid #97ac9e;color:#005534;background:white;min-height:32px;padding:4px 11px;font:700 14px var(--r)}
.fee,.fee.head,.other,.payrow{padding-inline:0}
.fee{min-height:49px;padding-block:8px}
.fee.head,.foot,.empty,.choice button,.other button,#summary .plain,#summary .link,.payrow .link,.sub .link,th{background:transparent}
.fee.head,.tip,.foot b{font:400 13px/1.5 var(--r);color:#495e52}
.fee b{font-size:15px;font-weight:600}
.fee .choice{gap:6px;flex-wrap:wrap}
.choice button{flex:0 1 auto;padding:3px 10px;min-height:29px;font-size:14px}
.fee .choice button[aria-pressed=true]{background:#d4f5e4;color:#005534}
.fee .choice button:is([data-v="待协商"],[data-v="不涉及"])[aria-pressed=true]{background:#dfe7e2;color:#36473f}
.foot,.sub{position:static;border-top:0;margin-top:0}
.foot button,.other button{font-size:14px;min-height:32px}
.other button:first-child{padding-left:0}
#msg:not(:empty){padding-top:12px}
@container(max-width:460px){#tabs{gap:9px}#tabs [data-action=tab]{font-size:13px}#tabs [data-action=read]{padding-inline:5px}}
.urLine,.urTitle{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 0;border-bottom:1px solid #cedcd4;color:#495e52;font:400 15px var(--face);overflow-wrap:anywhere}
.urLine b{color:#101113;text-align:right;font-weight:600}
.urTitle{color:#101113;font:650 17px var(--display);padding-top:2px}
.urTitle.records{margin-top:22px}
.urTitle .link{background:none}
.urLine button,.urMore{background:transparent;color:#495e52;font:500 14px var(--face);border:0;padding:6px 9px;cursor:pointer;min-height:30px}
.urLine button[aria-pressed=true]{color:#005534;background:#d4f5e4;font-weight:700}
.urLine button:hover,.urMore:hover{color:#005534;text-decoration:underline}
.urLine>div{flex-shrink:0}
.urMore{padding-left:0;margin-top:6px}
.urLine input{flex:1;min-width:0}
.urLine .urAdd{color:#005534}
.urLine>div{display:flex;flex-direction:row;align-items:center;gap:5px}.urLine>div button{white-space:nowrap}
.urLine input[type=checkbox]{min-height:0;width:16px;height:16px;accent-color:#005534}.rateEdit input{width:116px}.rateEdit{display:flex;align-items:center;gap:12px;margin:8px 0;font-size:13px}table button.link{padding:2px 3px;min-height:24px}</style><div id="msg" role="status"></div><div id="content"></div><dialog id="modal" aria-labelledby="dialogTitle"></dialog>`

 'use strict'
const $=id=>document.getElementById(id),esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const own='房东付',tenant='租客付',na='不涉及'
const standard=['水费','电费','燃气费','宽带费','取暖费','物业费','停车费','垃圾清运费']
const units=['吨','度','立方米']
const defaults=()=>standard.map((name,i)=>({name,payer:i<2?tenant:na,include:false}))
const clone=x=>JSON.parse(JSON.stringify(x))



const bt=(action,label,cls='',v='')=>'<button type="button" class="'+cls+'" data-action="'+action+'" data-id="'+v+'">'+label+'</button>'
const modal=$('modal')
let onSave
function popup(title,body,label,save,alt=''){
 onSave=save
 modal.innerHTML='<div class="flex dialoghead"><h2 id="dialogTitle">'+title+'</h2><span class="grow"></span>'+bt('close','关闭 ×','plain')+'</div>'+body+'<div id="err" role="alert"></div><div class="actions">'+alt+bt('apply',label,'primary')+'</div>'
 modal.showModal()
}
const meterName=i=>['水表','电表','燃气表'][i],fmt=n=>(n/1000).toLocaleString('zh-CN',{useGrouping:false,maximumFractionDigits:3})

function historyTable(){
 const rows=[]
 l.log.forEach((x,k)=>x.values.forEach((v,i)=>{
 if(v==null)return
 const prev=l.log.slice(0,k).filter(y=>y.values[i]!=null).at(-1)
 rows.unshift('<tr><td>'+esc(x.day)+'</td><td>'+meterName(i)+'</td><td>'+x.type+(x.settled?.[i]?' · 已结清':'')+'</td><td>'+fmt(v)+'</td><td>'+(prev?fmt(v-prev.values[i])+' '+units[i]:'—')+'</td><td>'+(lease.closed&&!lease.pendingClose?'':bt('fix','编辑','link',k+'-'+i))+'</td></tr>')
 }))
 return '<div class="scroll"><table><thead><tr><th>日期</th><th>表具</th><th>阶段</th><th>读数</th><th>用量</th><th></th></tr></thead><tbody>'+rows.join('')+'</tbody></table></div>'
}
function read(key){
 if(lease.closed&&!lease.pendingClose)return
 const [k,j]=key?key.split('-').map(Number):[-1,-1],old=l.log[k]
 const ids=old?[j]:[0,1,2].filter(i=>l.fees[i].payer!==na)
 if(!ids.length)return popup('抄表','请先在费用约定中选择表具。','知道了',()=>modal.close())
 const day=old?.day||(lease.pendingClose?lease.end:today())
 const fields=ids.map(i=>'<div class="urLine"><label for="m'+i+'">'+meterName(i)+'（'+units[i]+'）</label><input style="width:40%" id="m'+i+'" inputmode="decimal" placeholder="选填" value="'+(old?old.values[i]/1000:'')+'"><label><input type="checkbox" id="set'+i+'" '+(old?.settled?.[i]?'checked':'')+'> 已结清</label></div>').join('')
 popup(old?'修改读数':'记录表数','<div class="flex"><label class="field grow">抄表日期<input id="day" type="date" min="'+l.start+'" max="'+today()+'" value="'+day+'"></label><label class="field">阶段<select id="phase">'+['租期中','入住','退租'].map(x=>'<option value="'+x+'">'+x+'</option>').join('')+'</select></label></div>'+fields+'<p class="note">仅在费用已结清到该读数时勾选。之后从这里起算，不会生成流水。</p>','保存读数',()=>{
 const date=$('day').value,type=$('phase').value
 if(!date||date<l.start||date>today()||(lease.pendingClose&&date>l.end))return fail('请核对抄表日期')
 const fresh={day:date,type,values:[null,null,null],settled:[]}
 for(const i of ids){
  const s=$('m'+i).value.trim()
  if(!s)continue
  if(!/^\d{1,9}(\.\d{1,3})?$/.test(s))return fail('请填写非负读数，最多三位小数')
  fresh.values[i]=Math.round(+s*1000);fresh.settled[i]=$('set'+i).checked
 }
 if(fresh.values.every(x=>x==null))return fail('请填写至少一项读数')
 const next=clone(l.log)
 if(old)next[k].values[j]=null
 next.splice(old?k:next.length,0,fresh);next.sort((a,b)=>a.day.localeCompare(b.day))
 for(const i of ids){
 const list=next.filter(x=>x.values[i]!=null)
 if(list.some((x,n)=>n&&(x.type==='入住'||list[n-1].type==='退租'||x.values[i]<list[n-1].values[i])))return fail(meterName(i)+'的阶段或读数顺序有误。换表请在退租时手填金额。')
 }
 return persist({readings:next.filter(x=>x.values.some(n=>n!=null))},'读数已保存')
 },old?bt('removeReading','删除','link',key):'')
 $('phase').value=old?.type||(lease.pendingClose?'退租':'租期中')
 $('phase').onchange=()=>{if(!old)$('day').value=$('phase').value==='入住'?l.start:lease.pendingClose?lease.end:today()}
}
function removeReading(key){
 const [k,i]=key.split('-').map(Number),x=l.log[k]
 modal.close()
 popup('删除读数',x.day+' · '+meterName(i)+' '+fmt(x.values[i])+' '+units[i]+'。删除后将重新确定计费起点。','确认删除',()=>{
 const next=clone(l.log);next[k].values[i]=null;return persist({readings:next.filter(y=>y.values.some(v=>v!=null))},'已删除读数')
 })
}
async function persist(updates,msg){
 try{
  await saveUtility(lease,updates)
  lease=db.leases.find(x=>x.id===l.id)
  Object.assign(l,utilityFor(lease))
  modal.close();render(msg)
 }catch(error){fail(error.message)}
}
function fail(t){$('err').textContent=t}
function render(msg=''){
 const by=p=>l.fees.filter(x=>x.payer===p).map(x=>esc(x.name)).join('、')||'—'
 $('content').innerHTML='<div class="urTitle">费用约定<span class="grow"></span>'+(lease.closed?'':bt('edit','编辑 ›','link'))+'</div>'+
 '<div class="urLine">租客承担<b>'+by(tenant)+'</b></div><div class="urLine">房东承担<b>'+by(own)+'</b></div>'+
 '<div class="urTitle records">抄表记录<span class="grow"></span>'+(lease.closed&&!lease.pendingClose?'':bt('read','＋ 抄表'))+'</div>'+
 (l.log.length?historyTable():'<p class="muted">暂无读数</p>')
 $('msg').textContent=msg
}
document.addEventListener('click',e=>{
 const a=e.target.closest('[data-action]')?.dataset.action
 if(a==='read')read()
 if(a==='fix')read(e.target.closest('button').dataset.id)
 if(a==='removeReading')removeReading(e.target.closest('button').dataset.id)
 if(a==='apply')onSave()
 if(a==='close')modal.close()
 if(a==='edit'){
 popup('费用约定','<div id="rules"></div>','保存约定',()=>{
 return persist({rules:$('rules').values()},'已更新本合同的费用约定。')
 })
 ruleEditor($('rules'),l.fees)
 }
})

 render()
}

