namespace Ledger {
 type Input={value:string;checked:boolean}
 type Arg=string|number|boolean
 function scalar(token:string,el:Input):Arg{
   if(/^(['"])[\w:-]*\1$/.test(token))return token.slice(1,-1)
   if(/^-?\d+$/.test(token))return Number(token)
   if(['true','false'].includes(token))return token==='true'
   if(token==='this.value')return el.value
   if(token==='+this.value')return +el.value
   if(token==='this.checked')return el.checked
   throw Error('无效参数')
 }
 export function commands(command:string,el:Input,registry:Record<string,(...args:Arg[])=>unknown>){
   return command.split(';').filter(Boolean).map(part=>{
    const match=/^([a-zA-Z]+)\((.*)\)$/.exec(part)
    if(!match||!Object.prototype.hasOwnProperty.call(registry,match[1]))throw Error('无法识别的操作')
    const args=match[2]?match[2].split(',').map(token=>scalar(token,el)):[]
    return ()=>registry[match[1]](...args)
   })
 }
}
