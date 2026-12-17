"""Run with python3 tests/reliability.py after browser.py, Node 20+."""
from pathlib import Path
import re,subprocess
scripts='\n'.join(re.findall(r'<script>(.*?)</script>',Path('build/UNIT-Browser.html').read_text(),re.S))
storage="""
const map=new Map(),localStorage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)}
const document={getElementById:id=>({}),querySelectorAll:()=>[],addEventListener(){}}
"""
# Exercise actual adapter and backup functions using isolated memory and a synthetic clock.
s=storage+Path('desktop/rules.js').read_text()+'\n'+scripts.split("const call=async")[1].split("let storedRows")[0].join(['const call=async',''])+"""
const window={},sampleStore=new Map(),nativeApp=false,today=()=>'2026-12-15',uuid=()=>crypto.randomUUID(),extraAmounts=[],status={},$=()=>status
let events=[],db=replay(events),storedRows=[]
const money=String
"""+Path('legacy/browser.js').read_text()+'\n'+Path('desktop/io.js').read_text().replace('return vaultSave([e])','return testCommit(e)').split("// UNIT boot")[0]+"""
const start={id:uuid(),type:'home',v:1,name:'测试',city:'三亚'}
const a=await commitRecord(start)
check(a.length===1&&sampleStore.size===2,'save')
check((await unpack(sampleStore.get('s:day-2026-12-15'))).records[0].name==='测试','saved backup')
const original=JSON.stringify(a)
storedRows=a.slice()
const replace=[JSON.stringify({...start,name:'异机副本'})]
await call({replace,expected:a,revision:1})
let stale=false
try{await commitRecord({id:uuid(),type:'home',v:1,name:'测试2'})}catch{stale=true}
check(stale&&JSON.stringify(await call({}))===JSON.stringify(replace),'same count changed')
await saveRecovery(replace)
check(!await saveRecovery(a),'stale snapshot rejected')
check(JSON.parse(sampleStore.get('s:day-2026-12-15')).data.records[0].name==='异机副本','snapshot preserved')
for(let d=0;d<60;d++)for(const k of backupSlots(plus('2026-12-15',d)))await webRecovery(k,'v')
check(sampleStore.size===11,'7 daily 4 weekly')
const before=webRecovery
webRecovery=()=>{throw Error('full')}
storedRows=replace
const saved=await commitRecord({id:uuid(),type:'home',v:1,name:'空间不足',city:'三亚'})
check(saved.length===2&&status.textContent.includes('备份失败'),'do not retry a successful write')
webRecovery=before
const txn={id:'x',type:'pay',day:'2026-12-14',home:{id:'u',name:'测试'},amount:300,category:'租金'}
db.cash=[txn]
const form={addEventListener(){}},copy={...txn,id:'y'},next={cash:[copy]}
check(!confirmSimilar(copy,next,form)&&confirmSimilar(copy,next,form),'confirm twice')
const v=(type,fields)=>({v:1,id:uuid(),day:'2026-12-10',type,...fields})
const who=v('person',{name:'A'})
const lease=v('lease',{unit:start.id,who:who.id,start:'2026-12-10',end:'2027-12-09',cycle:'1',deposit:300000,amount:300000,agent:'J',commissionPlan:'quarters',mode:'percent',fee:5000,openRent:300000,openHeld:100000})
const base=[start,who,lease]
db=replay(base)
check(payable(db.leases[0])===0,'undated cannot release commission')
const fee=v('expense',{unit:start.id,lease:lease.id,category:'中介费',amount:37500})
const prior=replay([...base,fee])
check(commissionConflicts(prior).length===1,'legacy readable and flagged')
function rejectWrite(fn){let failed=false;try{fn()}catch{failed=true}check(failed,'expected rejection')}
rejectWrite(()=>checkTransaction(fee,prior))
const dated=[start,who,{...lease,openDay:'2026-12-10'}]
db=replay(dated)
check(payable(db.leases[0])===37500,'release quarter')
checkTransaction(fee,replay([...dated,fee]))
const refund=v('refund',{lease:lease.id,amount:10000,reason:'test',source:'held',day:'2026-12-09'})
rejectWrite(()=>checkTransaction(refund,replay([...dated,refund])))
refund.day='2026-12-10'
checkTransaction(refund,replay([...dated,refund]))
check(totals(replay([...dated,refund]).cash).net===390000,'refund totals')
console.log('PASS: financial checks and stale snapshots')
console.log('PASS: stale ledger, latest backup, retention, failed backups, duplicate confirmation')
"""
Path('build/reliability.mjs').write_text(s)
subprocess.run(['node','build/reliability.mjs'],check=True)
