// Commands are data. Only explicitly registered functions and scalar arguments are allowed.
function vBusySafe(){return typeof vBusy!=='undefined'&&vBusy}
function quickEntry(){
 if(!db||busy||vBusySafe()||editingPage||document.querySelector('dialog[open]'))return
 if(!db.homes.some(h=>!h.archived))return toast('请先添加房源')
 const choice=(label,incoming)=>button(label+'<span aria-hidden="true">↗</span>','entryPicker('+incoming+')','entryOption')
 popup('快捷记账','<div class=entryOptions>'+choice('收入',true)+choice('支出',false)+'</div>')
}
function closeModal(){$('modal').close()}
function resetPageCols(){delete viewPrefs[layoutKey()];saveColumns();closeModal();render()}
function clearPaused(){pausedForm=null;$('resumeForm').hidden=true;closeModal()}
function copyValue(id,key){if(['number','contact','address'].includes(key))copyUnit(record(id)?.[key]||'')}
function dispatchUnit(command,el){
 const actions={funds:(op,i)=>cashDesk.action(op,i,el),forecastDesk,monthCash:()=>{cashDesk.reset();go(5)},blankDemo:()=>window.open(location.href.split("#")[0]+"#empty","_blank","noopener"),go,settings,agents,openReports,openRecord,exportReport,entryPicker,quickEntry,
  openHomes,openPlan,unitDash,monthlyBills,financeView,selectRow,toggleRecord,stepBack,follow,detailTab,
  edit,leaveEditor,resumeEditor,requestDelete,clearAll,sortBy,filter,excel,findAll,repeatExpense,repairDefaults,
  dateOpening,openCollection,openSettlement,reminder,saveNotice,issueDoc,attach,upload,filePreview,saveAttachment,
  proofPicker,chooseFileLease,assignFileLease,layoutMenu,changeCol,resetLayout,historyDesk,healthReport,
  importDesk,previewImport,jumpTo,copyValue,resetPageCols,clearPaused,closeModal,
  copyDoc:()=>copyUnit(documentText),closePlan:()=>$('planSheet').close(),closeDiscard:()=>$('discard').close(),
  toggleSidebar:()=>document.body.classList.toggle('mini'),toggleMenu:()=>toggleActions(el)}
 if(typeof vaultGate==='function')Object.assign(actions,{vaultCheck,vaultLock,vaultAuto,exportBackup,exportDirectory,rewriteDesk,verifyRecovery})
 for(const fn of Ledger.commands(command,el,actions))fn()
}
function routeUnit(e){
 const key=e.type==='change'?'data-change':'data-unit'
 const el=e.target.closest?.('['+key+']')
 if(!el||el.disabled||document.body.classList.contains('locked'))return
 const command=el.getAttribute(key)
 try{dispatchUnit(command,el)}catch(err){console.error(err);toast('操作未完成，请核对当前记录')}
}
document.addEventListener('click',routeUnit)
document.addEventListener('change',routeUnit)
document.addEventListener('keydown',e=>{
 const menu=e.target.closest?.('.moreToggle')
 if(menu&&['ArrowDown','ArrowUp'].includes(e.key)){
   e.preventDefault();e.stopImmediatePropagation();toggleActions(menu,e.key==='ArrowUp')
 }
},true)
function dropTarget(){
 const field=$('leasePDF')||($('modal').open?$('pick'):null)
 if(field?.isConnected&&!field.disabled)return field
 const r=record(st().trail?.at(-1)?.id)
 if(!editingPage&&!$('modal').open&&r&&['person','home','lease'].includes(r.type))return r
}
for(const type of ['dragover','drop','dragleave'])document.addEventListener(type,e=>{
 if(type==='dragleave'){document.body.classList.remove('dropReady');return}
 if(!e.dataTransfer?.types.includes('Files'))return
 e.preventDefault()
 if(!db||busy||document.body.classList.contains('locked'))return
 const target=dropTarget()
 document.body.classList.toggle('dropReady',!!target&&type==='dragover')
 if(!target||type!=='drop')return
 const files=e.dataTransfer.files
 if(files.length!==1)return toast('每次请拖入一份文件')
 if(target.id==='leasePDF'&&!/\.pdf$/i.test(files[0].name))return toast('签约页仅接受 PDF')
 if(!target.tagName)attach(target.id)
 const input=target.tagName?target:$('pick')
 input.files=files
 input.dispatchEvent(new Event('input',{bubbles:true}))
 input.dispatchEvent(new Event('change',{bubbles:true}))
})
document.addEventListener('toggle',e=>{
 const el=e.target
 if(el.matches?.('details.privateId'))el.querySelector('output').textContent=el.open?record(el.dataset.owner)?.documentNo||'':''
},true)
