// Strict core shared by Mac, Secure and Demo. Presentation never mutates the event list.
namespace Ledger {
 export interface Entry {
  id:string; type:string; target?:string; lease?:string; utilityLease?:string; who?:string; fileId?:string;
  day?:string; pdf12?:unknown; [field:string]:unknown
 }
 export class State<T> {
  private current?: {events:Entry[], db:T, rows:string[]}
  private recent:string[]=[]
  constructor(private replay:(entries:Entry[])=>T){}
  load(rows:string[]){
   const events:Entry[]=rows.map(x=>JSON.parse(x))
   const db=this.replay(events)
   return this.current={events,db,rows:rows.slice()}
  }
  visit(id:string){this.recent=[id,...this.recent.filter(x=>x!==id)].slice(0,5)}
  visited(){return this.recent.slice()}
 }
 export function rotate(names:string[],prefix:string){
  const files=names.filter(n=>n.startsWith(prefix)&&/^UNIT-[a-f0-9]{12}-\d{4}-\d\d-\d\d\.unit4$/.test(n)).sort().reverse()
  const weeks=new Set<number>()
  return files.filter((name,i)=>{
    const day=Date.parse(name.slice(-16,-6))
    if(!Number.isFinite(day))return false
    const week=Math.floor((day+3*86400000)/604800000)
    const keep=i<7||(!weeks.has(week)&&weeks.size<5)
    weeks.add(week)
    return !keep
  })
 }
 export function anonymize(input:Entry[],id:string){
  const leases=new Set(input.filter(x=>x.type==='lease'&&x.who===id).map(x=>x.id))
  const related=new Set([id,...leases])
  for(const e of input)if(e.who===id||related.has(e.target||'')||related.has(e.lease||'')||related.has(e.utilityLease||''))related.add(e.id)
  const files=new Set(input.filter(x=>(x.type==='file'&&related.has(x.target||''))||(x.pdf12&&related.has(x.id))||(x.type==='fileLease'&&related.has(x.lease||''))).map(x=>x.type==='fileLease'?x.fileId:x.id))
  return input.flatMap((event):Entry[]=>{
   const e={...event}
   if(e.type==='file'&&files.has(e.id)||e.type==='fileLease'&&files.has(e.fileId))return []
   if(files.has(e.id))delete e.pdf12
   if(e.id===id||e.target===id&&e.type==='profile'){
    const reduced:Entry={id:e.id,type:e.type,v:1,name:'已匿名 · '+id.slice(0,8),redacted:true}
    if(e.target)reduced.target=e.target
    if(e.day)reduced.day=e.day
    return [reduced]
   }
   if(related.has(e.id)){
    for(const field of ['note','memo','contact','documentNo','wechat','repairPhone','address'])delete e[field]
    if(e.reason)e.reason='已匿名'
    if(e.vendor&&e.category!=='中介费')e.vendor='已匿名'
   }
   return [e]
  })
 }
 export function numberTime(value:string){
  const d=new Date(value)
  if(!Number.isFinite(d.getTime()))return '—'
  const pad=(n:number)=>String(n).padStart(2,'0')
  return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+' '+pad(d.getHours())+':'+pad(d.getMinutes())+':'+pad(d.getSeconds())
 }
}
