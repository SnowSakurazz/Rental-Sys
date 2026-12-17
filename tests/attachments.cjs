// Opt-in: disk-backed multi-gigabyte stress test. Only generated files inside mkdtemp.
const fs=require('node:fs'),api=fs.promises,assert=require('node:assert/strict'),crypto=require('node:crypto').webcrypto
const read=name=>fs.readFileSync('desktop/'+name,'utf8')
const io=read('io.js')
const src=read('ledger.js')+'\n'+read('rules.js')+'\n'+io.slice(0,io.indexOf('async function download'))+io.slice(io.indexOf('function safeFile'),io.indexOf('async function saveAttachment'))+read('vault.js')+read('security.js')
const root=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'unit-stress-'))
function disk(name){
 const base=root+'/'+name+'/'
 fs.mkdirSync(base)
 return {lazy:true,reads:0,list:()=>api.readdir(base),write:(name,text)=>api.writeFile(base+name,text),read(name){this.reads++;return api.readFile(base+name,'utf8')}}
}
new Function('crypto','assert','disk',src+";const today=()=>'2026-12-17';let recoveryNote='';return (async()=>{"+String.raw`
 const io=disk('vault'),backup=disk('copy')
 const home={id:crypto.randomUUID(),type:'home',name:'测试',city:'三亚',v:1}
 const pw='synthetic-example'
 const {v,recovery}=await vCreate(io,pw,[home])
 const content='JVBERi0xLjQK'+'A'.repeat(4*2621440-12)
 for(let i=0;i<137;i++){
   await vAppend(v,[{id:crypto.randomUUID(),v:1,type:'file',name:i+'.pdf',category:'其他',target:home.id,content}])
 }
 io.reads=0
 vault=await vLoad(io,pw)
 assert.equal(io.reads,138)
 assert.equal(vault.records.length,138)
 assert.equal(vValidate(vault.records).files.length,137)
 console.log('PASS lazy open with '+137*content.length*3/4+' synthetic bytes')
 await vaultSnapshot(false,backup)
 const file=(await backup.list()).find(n=>n.endsWith('.unit4'))
 const restored=await vRestore(await backup.read(file),recovery,'recovery',{choose:async()=>backup})
 assert.deepEqual(restored,vault.records)
 console.log('PASS directory backup and full decryption of 137 synthetic attachments')
`+'})()')(crypto,assert,disk).catch(e=>{console.error(e.message,e.stack.slice(0,450));process.exitCode=1}).finally(()=>fs.rmSync(root,{recursive:true,force:true}))
