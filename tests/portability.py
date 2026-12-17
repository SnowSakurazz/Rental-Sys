from pathlib import Path
import json,xml.etree.ElementTree as ET, zipfile,sys
if '--verify' in sys.argv:
    with zipfile.ZipFile('build/ledger.xlsx') as f:
        assert not f.testzip()
        for item in f.namelist(): ET.fromstring(f.read(item))
        sheet=f.read('xl/worksheets/sheet1.xml').decode()
        assert '<v>-200.50</v>' in sheet and '<v>6000.00</v>' in sheet and '甲&amp;乙' in sheet
        print('PASS: Excel archive, cell text and numerical values')
    exit()
src=Path('desktop/rules.js').read_text()+'\n'+Path('tests/flow.js').read_text()+'\n'+Path('legacy/browser.js').read_text()+'\n'+Path('desktop/io.js').read_text().replace('return vaultSave([e])','return testCommit(e)').split('// UNIT boot')[0]
src=next(x for x in Path("desktop/features.js").read_text().splitlines() if x.startswith("const extraAmounts="))+"\n"+src
Path('build/portability.mjs').write_text("""
import {writeFileSync} from 'node:fs'
import {webcrypto as crypto} from 'node:crypto'
const localStorage={getItem:()=> 'Web-test'},nativeApp=false
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;')
""" +src +"""
t.pdf12={name:"tenant.pdf",content:"JVBERi0xLjQK"}
l.pdf12={name:'signed.pdf',content:'JVBERi0xLjQK'}
const events=[...seq,ev(8,'fileLease',{fileId:t.id,lease:l.id}),ev(9,'file',{name:'test.pdf',category:'合同',target:l.id,content:'JVBERi0xLjQK'})],db=replay(events)
const backup=await pack()
const {records}=await unpack(backup)
check(replay(records).files.length===3&&replay(records).files.every(x=>x.target===l.id)&&replay(records).files[0].original===t.id&&replay(records).files[0].content==='JVBERi0xLjQK','attachment')
// Recompute checksums so rejection must come from link validation.
const missing='00000000-0000-4000-8000-000000000000'
for(const [index,patch,reason] of [[3,{who:missing},'租客'],[4,{lease:missing},'合同'],[6,{fileId:missing},'附件'],[7,{target:missing},'附件']]){
 const bad=records.map((r,i)=>i===index?{...r,...patch}:r)
 let msg=''
 try{await unpack(await pack(bad,3))}catch(e){msg=e.message}
 check(msg.includes(reason),'bad reference not rejected: '+index+' '+msg)
}
check(JSON.stringify(replay(records))===JSON.stringify(db),'backup round trip')
console.log('PASS: backup round trip and four invalid references with valid checksums')
const out=exportCells(['分类','来源','收付金额'],[{cells:['租金','期初补录','¥100'],r:{direction:'流入',day:''}},{cells:['租金','登记退款','−¥100'],r:{direction:'流出',voidDay:'2026-12-14'}}],true)
check(out[1][4]==='日期待补'&&out[2][3]==='流出'&&out[2][4]==='已撤销','export classification')
let damaged=false
try{await unpack(backup.replace('test.pdf','other.pdf'))}catch{damaged=true}
check(damaged,'damaged backup')
check(await keyHash('example123','test')!==await keyHash('example456','test'),'lock')
writeFileSync(new URL('./ledger.xlsx',import.meta.url),workbook([['房源','收付金额'],['甲&乙','−¥200.50'],['示例','¥6,000.00']]))
export default 'PASS: backup with attachment, corrupted backup refused, password derivation'
""")
