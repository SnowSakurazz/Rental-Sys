const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto').webcrypto
const read=name=>fs.readFileSync('desktop/'+name,'utf8')
const io=read('io.js')
const src=read('ledger.js')+'\n'+read('rules.js')+'\n'+io.slice(0,io.indexOf('async function download'))+io.slice(io.indexOf('function safeFile'),io.indexOf('async function saveAttachment'))+read('vault.js').split('// Platform adapter')[0]
const samples=read('sample.txt').split('const sampleStore')[0]
const run=new Function('crypto','assert',src+';const today=()=>"2026-12-16",uuid=()=>crypto.randomUUID();'+samples+';return (async()=>{'+String.raw`
 const sample=sampleData().map(s=>JSON.parse(s))
 assert(vValidate(sample).leases.length)
 const m=new Map()
 const io={list:async()=>[...m.keys()],read:async n=>m.get(n),write:async(n,t)=>{assert(!m.has(n));m.set(n,t)}}
 const salt=base64(vRand(16)),pw='test-fake-secret'
 const key=await vKey(pw,salt),v={io,salt,key,chain:[],records:[]}
 const make=i=>({v:1,type:'home',city:'海拉尔',name:'测试公寓'+i,id:crypto.randomUUID()})
 const homes=Array.from({length:50},(_,i)=>make(i))
 await vAppend(v,homes)
 const stale=await vLoad(io,pw)
 const income={id:crypto.randomUUID(),v:1,day:'2026-12-12',unit:homes[0].id,type:'income',category:'其他收入',note:'秘密',amount:40000}
 await vAppend(v,[income])
 const proof={id:crypto.randomUUID(),v:1,type:'file',name:'凭证.pdf',category:'收付凭证',content:'JVBERi0xLjQK',target:income.id}
 await vAppend(v,[proof])
 await vAppend(v,[{v:1,type:'void',day:'2026-12-14',reason:'测试',id:crypto.randomUUID(),target:income.id}])
 assert.deepEqual((await vLoad(io,pw)).records,v.records)
 await assert.rejects(vAppend(stale,[make(52)]))
 const backup=await vBackup(v)
 assert.deepEqual(await vRestore(backup,pw),v.records)
 assert(!/测试公寓|凭证|秘密|JVBER/.test(backup+[...m.values()].join()))
 await assert.rejects(vRestore(backup,'wrong'))
 await assert.rejects(vLoad(io,'wrong'))
 const last=v.chain.at(-1),saved=m.get(last)
 m.set(last,saved+'x');await assert.rejects(vLoad(io,pw));m.set(last,saved)
 const fork='00000003-'+('0'.repeat(64))+'.u4'
 m.set(fork,saved);await assert.rejects(vLoad(io,pw));m.delete(fork)
 m.delete(v.chain[1]);await assert.rejects(vLoad(io,pw))
 console.log('PASS: 50 homes, encrypted proof after reversal, reopen, restore, wrong key, stale writer, corruption, fork and gap')
`+'})()')
run(crypto,assert).catch(e=>{console.error(e);process.exitCode=1})
