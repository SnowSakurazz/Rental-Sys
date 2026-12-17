// Exercise the real inspector mount code without touching the native ledger.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
function element(name=''){
 const attrs=new Set,classes=new Set
 return {name,children:[],classList:{add:x=>classes.add(x),remove:x=>classes.delete(x),contains:x=>classes.has(x)},
  matches(query){return query.split(',').includes(name)},
  append(...nodes){for(const n of nodes){n.remove();n.parentElement=this;this.children.push(n)}},
  remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(n=>n!==this);this.parentElement=null},
  replaceChildren(){this.children=[]},
  get firstElementChild(){return this.children[0]},
  insertCell(){this.append(element('cell'));return this.firstElementChild},
  after(n){n.previousElementSibling=this;this.host=n},cells:[1,2,3,4,5,6],
  hasAttribute:k=>attrs.has(k),setAttribute:k=>attrs.add(k),removeAttribute:k=>attrs.delete(k),
  querySelector(q){return this.children.find(c=>c.matches(q))},
  getBoundingClientRect(){return {top:100,bottom:800}},closest(){return {}},
  animate(){return this.effect={cancel(){this.cancelled=true}}}
 }
}
const rows=[element(),element()],pane=element(),workspace=element(),list=element()
list.querySelector=s=>rows[+s.match(/\d+/)[0]]
const ctx={document:{createElement:element},requestAnimationFrame:cb=>cb(),matchMedia:()=>({matches:false}),$:key=>({pane,workspace,list})[key]}
const code=fs.readFileSync('desktop/flow.js','utf8')
vm.runInNewContext(code.slice(code.indexOf('let inlineHost=')),ctx)
function open(i,header=true){
 pane.replaceChildren()
 if(header)pane.append(element('.paneHead'))
 pane.append(...['.profileHead','.detailTabs','.line','.choices'].map(element))
 ctx.inlineInspector(i,true,true)
 assert.equal(rows[i].host.firstElementChild.colSpan,6)
 assert.equal(pane.children[+header].children.length,2)
 assert.equal(pane.children[1+header].children.length,2)
}
open(0,false)
const first=rows[0].host
open(0);assert.equal(rows[0].host,first)
open(1);assert.equal(first.firstElementChild.firstElementChild.children.length,0)
ctx.parkInspector(true)
const closing=pane.parentElement.effect
open(0);assert(closing.cancelled);assert(!pane.hasAttribute('inert'))
ctx.parkInspector(true);pane.parentElement.effect.onfinish()
assert.equal(pane.parentElement,workspace);assert.equal(pane.children.length,0)
console.log('PASS: inline mount, columns, tab redraw, switch, interrupted close and restore')
