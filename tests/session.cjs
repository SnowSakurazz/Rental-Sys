// Exercise the Mac JS login/restore/logout sequence with an isolated bridge.
const fs=require('node:fs'),assert=require('node:assert/strict')
const html=fs.readFileSync('desktop/index.html','utf8')
const source=[...html.matchAll(/<script src="(.+?)"><\/script>/g)].map(x=>fs.readFileSync('desktop/'+x[1],'utf8')).join('\n')
const mock=fs.readFileSync('tests/forms.py','utf8').split('stub=r"""')[1].split('"""')[0].replace(/^const crypto=.*$/m,"const crypto=require('node:crypto').webcrypto").replace('contains:()=>false','add(){},remove(){},contains:()=>false')
const environment=`
let first='',ticket='',restart=false
const location={reload:()=>{restart=true}}
document.body.replaceChildren=()=>{}
const files=new Map()
const window={addEventListener(){},webkit:{messageHandlers:{unit:{postMessage:async({vault:op,name,data,backup})=>{
 if(backup)return ''
 switch(op){
 case 'recent':return first
 case 'choose':case 'resume':case 'witness':return true
 case 'remember':first=name;return true
 case 'login':ticket=data;return true
 case 'session':return ticket
 case 'logout':ticket='';return true
 case 'cache':return ''
 case 'list':return [...files.keys()]
 case 'read':return files.get(name)
 case 'write':files.set(name,data);return true
 default:throw Error(op)
 }
}}}}}
`
const test=`
 await new Promise(resolve=>setImmediate(resolve))
 $('vMode').value='create';$('vMode').onchange()
 $('vPass').value=$('vConfirm').value='fake-secret-only'
 await $('unlock').onsubmit({preventDefault(){}})
 assert(ticket&&first&&vault,$('vError').textContent)
 assert.notEqual(ticket,'fake-secret-only')
 assert(!vault.session)
 vault=null
 await vaultGate()
 assert(vault&&!$('modal').open,'did not reopen')
 await vaultLock()
 assert(!ticket&&restart)
 vault=null
 await vaultGate()
 assert(!vault&&$('modal').open)
 console.log('PASS simulated native session on restart and explicit logout')
`
new Function('require','assert','return (async()=>{'+mock+environment+source+'\n'+test+'})()')(require,assert).catch(e=>{console.error(e.message,e.stack.slice(0,420));process.exitCode=1})
