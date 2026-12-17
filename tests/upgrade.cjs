// Supply an archived dev.4 source zip. Create synthetic data in memory only.
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto').webcrypto
const archive=process.argv[2]
const read=(n,old)=>old?require('node:child_process').execFileSync('unzip',['-p',archive,'UNIT-0.4.1-dev.4/desktop/'+n],{encoding:'utf8'}):fs.readFileSync('desktop/'+n,'utf8')
function engine(old){
 const get=n=>read(n,old)
 const io=get('io.js')
 const source=[get('ledger.js'),get('rules.js'),io.slice(0,io.indexOf('async function download')),io.slice(io.indexOf('function safeFile'),io.indexOf('async function saveAttachment')),get('vault.js').split('// Platform adapter')[0],get('security.js'),get('sample.txt').split('const sampleStore')[0]].join('\n')
 return new Function('crypto',source+";const today=()=>'2026-12-17',uuid=()=>crypto.randomUUID();return {vCreate,vLoad,vBackup,vRestore,financialSignature,vValidate,sampleData,vAppend,"+(old?'':'vVerifiedCopy')+"}")(crypto)
}
async function run(){
 const old=engine(true),now=engine(false),pw='dev4-only-test'
 const input=old.sampleData().map(JSON.parse)
 const folder=()=>{
   const m=new Map()
   return {m,lazy:true,read:async n=>m.get(n),write:async(n,x)=>{assert(!m.has(n));m.set(n,x)},list:async()=>[...m.keys()]}
 }
 const io=folder(),{v,recovery}=await old.vCreate(io,pw,input)
 const file={id:crypto.randomUUID(),target:input.find(e=>e.type==='lease').id,v:1,type:'file',name:'fake.pdf',content:'JVBERi0xLjQK',category:'合同'}
 await old.vAppend(v,[file])
 const bytes=[...io.m],backup=await old.vBackup(v)
 const opened=await now.vLoad(io,pw)
 assert.deepEqual(opened.records,(await now.vLoad(io,recovery,'recovery')).records)
 assert.deepEqual(await now.vRestore(backup,pw),v.records)
 const upgraded=await now.vVerifiedCopy(opened,opened.records,folder(),'future-example-key')
 assert.deepEqual(await now.vRestore(await now.vBackup(upgraded.v),upgraded.recovery,'recovery'),v.records)
 assert.equal(now.financialSignature(now.vValidate(upgraded.v.records)),old.financialSignature(old.vValidate(v.records)))
 assert.deepEqual(bytes,[...io.m])
 console.log('PASS archived dev.4 data, password, recovery, backup, financials, encrypted document and unchanged source')
}
run().catch(e=>{console.error(e.message,e.stack.slice(0,370));process.exitCode=1})
