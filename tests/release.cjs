const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto').webcrypto
const read=name=>fs.readFileSync('desktop/'+name,'utf8')
const io=read('io.js')
const src=read('ledger.js')+'\n'+read('rules.js')+'\n'+io.slice(0,io.indexOf('async function download'))+io.slice(io.indexOf('function safeFile'),io.indexOf('async function saveAttachment'))+read('vault.js')+read('security.js')
new Function('crypto','assert',src+";const today=()=>'2026-12-17';let recoveryNote='';"+';return (async()=>{'+String.raw`
 const dir=()=>{
   const m=new Map()
   return {m,lazy:true,login:true,reads:0,list:async()=>[...m.keys()],async read(n){this.reads++;assert(m.has(n));return m.get(n)},async write(n,t){m.set(n,t)},async remove(n){m.delete(n)},async cache(n,text){if(text)this.cached=text;return this.cached}}
 }
 const today=()=>'2026-12-17'
 let recoveryNote=''
 const io=dir(),pw='only-fake-password'
 const home={id:crypto.randomUUID(),type:'home',name:'测试',city:'三亚',v:1}
 const person={id:crypto.randomUUID(),type:'person',name:'合成租客',v:1,pdf12:{name:'demo.pdf',content:'JVBERi0xLjQK'}}
 const lease=crypto.randomUUID(),day='2026-12-10'
 const input=[home,person,{id:lease,v:1,type:'lease',unit:home.id,who:person.id,day,start:day,end:'2026-12-31',amount:200000,deposit:0,cycle:'0',basis:'fixed'}]
 const {v,recovery}=await vVerifiedCopy(null,input,io,pw)
 const root=v.chain[0]
 assert(!v.records[1].pdf12.content)
 assert.equal(await vFetch(v,person.id,v.records[1].pdf12),person.pdf12.content)
 const first=await vLoad(io,v.session,'local')
 assert.equal(first.chain[0],root)
 await assert.rejects(vLoad(io,base64(vRand(32)),'local'))
 assert(![...io.m.values()].join('').includes(v.session))
 for(let i=0;i<16;i++)await vAppend(v,[{...home,id:crypto.randomUUID(),name:'房'+i}])
 io.reads=0
 const fast=await vLoad(io,v.session,'local')
 assert.equal(io.reads,2)
 assert.deepEqual(fast.records,v.records)
 io.cached='damaged'
 assert.deepEqual((await vLoad(io,pw)).records,v.records)
 await vAppend(v,[{id:crypto.randomUUID(),v:1,type:'utility',utilityVersion:1,lease,day,readings:[{day,type:'入住',values:[15000,null,null]}]},
 {id:crypto.randomUUID(),v:1,type:'depart',lease,day:'2026-12-15'}])
 const reopened=vValidate((await vLoad(io,pw)).records).leases[0]
 assert(reopened.pendingClose)
 assert.equal(reopened.readings[0].values[0],15000)
 const backup=dir()
 vault=v
 await vaultSnapshot(false,backup)
 const n=[...backup.m.keys()].find(n=>n.endsWith('.unit4'))
 const file=vBlob(v.records[1])
 const unmodified=backup.m.get(file)
 assert(unmodified)
 await vAppend(v,[{...home,id:crypto.randomUUID(),name:'追加'}])
 await vaultSnapshot(false,backup)
 assert.equal(unmodified,backup.m.get(file))
 const source={choose:async()=>backup}
 const records=await vRestore(backup.m.get(n),recovery,'recovery',source)
 assert.deepEqual(records,v.records)
 const fresh=await vVerifiedCopy(source,records,dir(),'new-secret-example')
 assert.deepEqual(await vRestore(await vBackup(fresh.v),fresh.recovery,'recovery'),await vRestore(await vBackup(v),pw))
 io.m.delete(file)
 const damaged=await vLoad(io,pw)
 assert.equal(damaged.missing,1)
 assert.equal(damaged.records.length,v.records.length)
 await assert.rejects(vFetch(damaged,person.id,v.records[1].pdf12))
 await assert.rejects(vBackup(damaged))
 backup.m.set(file,'corrupt')
 await assert.rejects(vRestore(backup.m.get(n),pw,'password',source))
 const legacy=dir(),salt=base64(vRand(16))
 await vAppend({io:legacy,key:await vKey(pw,salt),salt,chain:[],records:[]},[home])
 const old=await vLoad(legacy,pw)
 assert.deepEqual((await vLoad(legacy,old.session,'local')).records,[home])
 console.log('PASS session material, bad key, lazy attachment, verified copy, incremental backup and recovery, damaged cache and attachment, legacy')
`+'})()')(crypto,assert).catch(e=>{console.error(e.message,e.stack.slice(0,450));process.exitCode=1})
