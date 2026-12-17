const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto').webcrypto
const read=name=>fs.readFileSync('desktop/'+name,'utf8')
const io=read('io.js')
const src=read('ledger.js')+'\n'+read('rules.js')+'\n'+io.slice(0,io.indexOf('async function download'))+io.slice(io.indexOf('function safeFile'),io.indexOf('async function saveAttachment'))+read('vault.js').split('// Platform adapter')[0]+read('security.js')
new Function('crypto','assert',src+';return (async()=>{'+String.raw`
 const folder=()=>{const m=new Map();return {m,list:async()=>[...m.keys()],read:async n=>m.get(n),write:async(n,t)=>{assert(!m.has(n));m.set(n,t)}}}
 const input=[],pw='private-example',id=()=>crypto.randomUUID()
 const add=(type,values)=>{const e={v:1,id:id(),type,...values};input.push(e);return e.id}
 for(let i=0;i<50;i++){
   const unit=add('home',{name:'测试'+i,city:'三亚',kind:'住宅'})
   const who=add('person',{name:'匿名测试'+i,documentNo:'fake-id-'+i,contact:'test-phone-'+i})
   for(let y=2016;y<=2025;y++){
     const start=y+'-01-01',end=y+'-12-31'
     const lease=add('lease',{unit,who,start,end,day:start,cycle:'1',basis:'month',amount:100000,deposit:0})
     for(let j=1;j<=12;j++){
       const day=y+'-'+String(j).padStart(2,'0')+'-01'
       const pay=add('pay',{lease,day,security:0,rent:100000})
       if(i===0&&j===1)add('file',{target:pay,name:'test-phone-0.pdf',category:'收付凭证',content:'JVBERi0xLjQK'})
       for(let k=0;k<(j<=4?8:7);k++)add('expense',{unit,day,amount:100+k,category:['维修维护','保洁','物业费','其他'][k%4]})
     }
     add('close',{lease,day:end,earned:1200000,damage:0,utility:0,returnMeter:0})
   }
   add('archive',{target:who,day:'2026-01-01'})
 }
 const data=vValidate(input)
 assert.equal(data.cash.length,50000)
 const anon=Ledger.anonymize(input,data.people[0].id)
 assert.equal(financialSignature(data),financialSignature(vValidate(anon)))
 assert(!JSON.stringify(anon).includes('test-phone-0'))
 const io=folder()
 const {v,recovery}=await vCreate(io,pw,input)
 assert.equal(io.m.size,11)
 assert(![...io.m.values()].join('').includes('test-phone'))
 const restored=await vLoad(io,recovery,'recovery')
 assert.deepEqual(restored.records,input)
 await assert.rejects(vLoad(io,recovery+'bad','recovery'))
 assert.deepEqual((await vLoad(io,pw)).records,input)
 const other=folder()
 await vCreate(other,'new-test-secret',anon)
 await assert.rejects(vLoad(other,pw))
 assert.equal(canonicalRecords((await vLoad(other,'new-test-secret')).records),canonicalRecords(anon))
 await assert.rejects(vLoad(io,pw,'touch'),/解锁方式无效/)
 const copy=await vBackup(v)
 await assert.rejects(vRestore(JSON.stringify({...JSON.parse(copy),schema:99}),pw))
 assert.deepEqual(await vRestore(copy,recovery,'recovery'),input)
 assert.equal((await vManagedFiles(v)).size,11)
 const file=[...io.m.keys()].find(n=>n.endsWith('.u4a'))
 io.m.set(file,'corrupt')
 await assert.rejects(vLoad(io,pw))
 const prefix='UNIT-0123456789ab-'
 const names=Array.from({length:70},(_,i)=>prefix+plus('2025-01-01',i)+'.unit4')
 const pruned=Ledger.rotate([...names,'other.unit4'],prefix)
 assert(pruned.length>=59&&pruned.every(n=>names.slice(0,-7).includes(n)))
 console.log('PASS: 50 homes, 500 leases, 50000 transactions over 10 years, anonymization, recovery, attachments, rotation')
`+'})()')(crypto,assert).catch(e=>{console.error(e.message,e.stack.slice(0,430));process.exitCode=1})
