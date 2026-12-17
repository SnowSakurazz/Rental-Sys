const fs=require('node:fs'),assert=require('node:assert/strict')
const html=fs.readFileSync('build/UNIT-Secure.html','utf8')
assert(!html.includes('unit.browser.finance1')&&!html.includes('<script src='))
const source=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]).join('\n')
const mock=fs.readFileSync('tests/forms.py','utf8').split('stub=r"""')[1].split('"""')[0].replace(/^const crypto=.*$/m,"const crypto=require('node:crypto').webcrypto").replace('contains:()=>false','add(){},remove(){},contains:()=>false')
const environment=`
const setInterval=()=>{}
let dest=new Map()
const window={addEventListener(){},showDirectoryPicker:async()=>{const dir=dest;return ({
 keys:()=>dir.keys(),getFileHandle:async n=>({getFile:async()=>({text:async()=>dir.get(n)}),createWritable:async()=>({write:async t=>dir.set(n,t),close:async()=>{}})})
})}}
`
const test=`
 const boot=async(mode,password='correct-example')=>{
  $('vMode').value=mode;$('vMode').onchange()
  $('vPass').value=$('vConfirm').value=password
  await $('unlock').onsubmit({preventDefault(){}})
 }
 await new Promise(resolve=>setImmediate(resolve))
 assert($('modal').open)
 await boot('create')
 assert(vault&&db&&!$('modal').open,$('vError').textContent)
 apply(await commitRecord(parseImport('home','虚构住房\\t三亚')[0]))
 const save=dest
 assert.equal(save.size,2)
 const originalKeys=vault.keys
 dest=new Map()
 vBackupIO=await vFolder(true)
 await vaultSnapshot()
 const backup=[...dest.values()][0]
 assert.equal((await vRestore(backup,'correct-example')).length,1)
 dest=save
 vault=null;await vaultGate()
 await boot('open','wrong')
 assert(!vault&&$('modal').open)
 await boot('open')
 assert.equal(db.homes[0].name,'虚构住房')
 assert(!JSON.stringify(store).includes('虚构住房'))
 assert(![...save.values()].join('').includes('虚构住房'))
 const data={format:'UNIT-1',time:new Date().toISOString(),records:events,count:events.length,files:db.files.length}
 const legacy=JSON.stringify({data,checksum:await digest(JSON.stringify(data))})
 const original=[...save.entries()]
 let approved=false
 vApprove=async(data,n)=>{assert.equal(n,1);assert.equal(data.homes[0].name,'虚构住房');return approved}
 vault=null;vBackupIO=null;await vaultGate()
 $('vSource').files=[{text:async()=>backup}]
 await boot('restore')
 assert(!vault&&$('modal').open)
 assert.deepEqual([...save.entries()],original)
 dest=new Map()
 await boot('restore','wrong')
 assert.equal(dest.size,0)
 await boot('restore')
 assert(!vault&&dest.size===0)
 approved=true
 await boot('restore')
 assert(vault&&dest.size===1,$('vError').textContent)
 assert.equal(db.homes[0].name,'虚构住房')
 const recovered=await vLoad(vault.io,'correct-example')
 assert.deepEqual(recovered.records,events)
 vault=null;await vaultGate();dest=new Map()
 $('vSource').files=[{text:async()=>legacy}]
 await boot('legacy','a-new-example-password')
 assert(vault&&dest.size===1,$('vError').textContent)
 assert.deepEqual((await vLoad(vault.io,'a-new-example-password')).records,recovered.records)
 assert(![...dest.values()].join('').includes('虚构住房'))
 assert.deepEqual([...save.entries()],original)
 assert.equal(historyTime(new Date(2026,11,16,0,5,6)),'2026-12-16 00:05:06')
 assert.equal(historyTime(new Date(2026,11,16,22,7,8)),'2026-12-16 22:07:08')
 const latest=dest
 let picks=0,recentLocation
 browserRecent=async x=>x?(recentLocation=x):recentLocation
 const choose=window.showDirectoryPicker
 window.showDirectoryPicker=async()=>{picks++;return {...await choose(),requestPermission:async()=>'granted'}}
 vault=null;await vaultGate();await boot('open','a-new-example-password')
 assert(recentLocation&&picks===1)
 assert.deepEqual(Object.keys(recentLocation).sort(),['first','handle'])
 vault=null;await vaultGate()
 assert.equal($('vMode').value,'recent')
 assert($('vOptions').hidden)
 await boot('recent','wrong')
 assert(!vault&&picks===1)
 await boot('recent','a-new-example-password')
 assert(vault&&picks===1)
 vault=null;await vaultGate()
 const root=recentLocation.first,head=latest.get(root)
 latest.delete(root)
 await boot('recent','a-new-example-password')
 assert(!vault&&picks===1&&$('vError').textContent.includes('不可用'))
 latest.set(root,head)
 $('vOther').onclick()
 assert.equal($('vMode').value,'open')
 assert(!$('vOptions').hidden)
 console.log('PASS: password-only resume, failed password, missing root, switch account, 24-hour clock')
 console.log('PASS: restore empty folder, reject occupied folder, wrong key, cancel, reopen and migrate legacy backup')
 console.log('PASS: standalone encrypted HTML bootstrap, mock folder I/O, write, backup, wrong password and reopen')
`
new Function('require','assert','return (async()=>{'+mock+environment+source+'\n'+test+'})()')(require,assert).catch(e=>{console.error(e);process.exitCode=1})
