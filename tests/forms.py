"""Exercise the form handlers with a minimal DOM substitute on macOS."""
from pathlib import Path
import subprocess,re
js='\n'.join(re.findall('<script>(.*?)</script>',Path('build/UNIT-Browser.html').read_text(),re.S))
stub=r"""
const store={}, localStorage={getItem:k=>store[k],setItem:(k,v)=>store[k]=v}
const crypto={getRandomValues:arr=>[Math.random()*255|0]}
const fields={},nodes={}
function node(id){
 if(!nodes[id]) nodes[id]={
 classList:{toggle(){}},showModal(){this.open=true},close(){this.open=false},
 value:'',elements:{namedItem:k=>fields[k]||null},scrollTop:0,
 set innerHTML(x){
 this.html=x
 if(id==='modal'){
 Object.keys(fields).forEach(k=>delete fields[k])
 for(const m of x.matchAll(/<(input|select) name="([^"]+)"[^>]*>(?:([\s\S]*?)<\/select>)?/g)){
   fields[m[2]]={name:m[2],value:(m[0].match(/value="([^"]*)"/)||['',''])[1]}
 }
 }
 }}
 return nodes[id]
}
const document={getElementById:node,querySelectorAll:()=>[]}
function FormData(){return Object.entries(fields).map(([k,v])=>[k,String(v.value)])}
const matchMedia=()=>({matches:true}),setTimeout=()=>{},clearTimeout=()=>{}
"""
stub=stub.replace('for(const m of x.matchAll(/<(input|select) name="([^"]+)"[^>]*>(?:([\\s\\S]*?)<\\/select>)?/g))','for(const m of x.matchAll(/<(input|select) name="([^"]+)"[^>]*>(?:<option[^>]*>)?/g))')
test="""
function fill(t,x){
 edit(t)
 for(const [k,v] of Object.entries(x)){fields[k].value=v;$('form').oninput({target:fields[k]})}
 $('form').onsubmit({preventDefault(){}})
 check(!$('modal').open,t+' '+$('err').textContent)
}
fill('home',{name:'海景 1201',city:'示例市'})
fill('person',{name:'Alex',contact:'wx'})
fill('book',{amount:'3000',day:'2026-11-25'})
fill('lease',{start:'2026-12-14',end:'2027-12-13',day:'2026-12-14',amount:'4000',deposit:'5000',book:db.bookings[0].id})
fill('pay',{day:'2026-12-14',rent:'6000'})
apply(call({}))
check(db.leases[0].held===500000&&db.leases[0].next.left===600000,'lease')
for(let i=0;i<7;i++){go(i);if(rows.length)selectRow(0)}
go(5);check(rows.length===2,'cash')
return 'PASS: form handlers and reload in DOM substitute'
"""
path=Path('build/forms.js')
path.write_text('(function(){'+stub+js.replace('async ','').replace('await ','')+test+'})()')
subprocess.run(['osascript','-l','JavaScript',str(path)],check=True)
