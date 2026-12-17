from pathlib import Path
import subprocess
def src(f): return Path('desktop/'+f).read_text()
features=src('features.js')
js="""import {writeFileSync} from 'node:fs'
let counter=0
const uuid=()=> 'example-'+ (++counter),today=()=> '2026-12-16'
"""+ next(x for x in src('app.js').splitlines() if x.startswith('const esc='))+'\n'+src('rules.js')+'\n'+src('sample.txt').split('const sampleStore')[0]+'\n'+features[features.index('function reportData'):features.index('let currentReport')]+'\n'+src('io.js').split('function workbook(')[0]+src('io.js').split('// Report worksheets')[1].split('\n',1)[1].split('// UNIT boot')[0]+"""
const detail=['流水明细',['日期','房源','金额'],'dtm',[['','未定日期',5000],[today(),'=SUM(A1)',-12050]]]
writeFileSync('build/cash.csv',cashCSV(detail))
writeFileSync('build/cash.xlsx',tableWorkbook([detail,['分组小计',['分组','项数','净额'],'tnm',[['测试',2,-12050]]]]))
const data=replay(sampleData().map(x=>JSON.parse(x)))
for(const [key,area] of [['reports',''],['blank','没有房源']]){
 const r=reportData(data,{from:'2026-07-01',until:today(),area},today())
 writeFileSync('build/'+key+'.xlsx',reportWorkbook(r))
 if(!area){
   const previous=reportData(data,{from:'2026-01-01',until:'2026-06-30'},today())
   writeFileSync('build/comparison.xlsx',reportWorkbook({...r,previous}))
   const late=data.leases.filter(l=>!l.closed&&!l.cancelled).flatMap(l=>l.bills.filter(b=>b.left&&b.due<=today()).map(b=>({l,day:b.due,left:b.left})))
   writeFileSync('build/forecast.xlsx',reportWorkbook({...r,forecast:true,late}))
   writeFileSync('build/expected.json',JSON.stringify([r.t,previous.t,total(r.future.map(x=>x.left)),total(late.map(x=>x.left))]))
 }
}
"""
Path('build/reports.mjs').write_text(js)
subprocess.run(['node','build/reports.mjs'],check=True)
import zipfile,xml.etree.ElementTree as ET
import json
from decimal import Decimal
current,previous,future,late=json.loads(Path('build/expected.json').read_text())
for k,count in [('blank',5),('reports',5),('comparison',6),('forecast',2)]:
 with zipfile.ZipFile('build/'+k+'.xlsx') as z:
  assert z.testzip() is None
  assert len([n for n in z.namelist() if n.startswith('xl/tables/')])==count
  for n in z.namelist():ET.fromstring(z.read(n))
  def fen_column(i,col):
   doc=ET.fromstring(z.read('xl/worksheets/sheet%d.xml'%i))
   return [Decimal(c.findtext('{*}v'))*100 for c in doc.findall('.//{*}c') if c.get('r').startswith(col) and c.find('{*}v') is not None]
  if k=='comparison':
   for c,key in zip('DEFG',('incoming','outgoing','net','rent')):
    assert fen_column(6,c)==[current[key],previous[key]]
   for sheet,col in [(1,'D'),(2,'E'),(3,'D'),(4,'I')]:
    assert sum(fen_column(sheet,col))==current['net']
  if k=='forecast':
   assert sum(fen_column(1,'F'))==future and sum(fen_column(2,'F'))==late
print('PASS: empty, cash, comparison and forecast workbook tables and amounts')

import csv
with open('build/cash.csv', encoding='utf-8-sig', newline='') as f:
 rows=list(csv.reader(f))
 assert rows[2][1]=="'=SUM(A1)" and rows[2][2]=='-120.50'
with zipfile.ZipFile('build/cash.xlsx') as z:
 for name in z.namelist(): ET.fromstring(z.read(name))
 detail=z.read('xl/worksheets/sheet1.xml')
 assert b'<v>-120.5</v>' in detail and b'<f>' not in detail and b'NaN' not in detail
 assert b'<v>-120.5</v>' in z.read('xl/worksheets/sheet2.xml')
print('PASS: cash CSV, text escaping, numeric workbook and undated entries')
