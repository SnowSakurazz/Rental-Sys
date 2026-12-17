// The content key is never exported from WebCrypto. Only its encrypted envelopes persist.
namespace Ledger {
 export type Access = 'password'|'recovery'
 export type Header = {salt:string;keys?:{password:string;recovery:string}}
 const bytes=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
 const text=(s:string)=>new TextEncoder().encode(s)
 export async function derive(password:string,salt:string):Promise<CryptoKey>{
   if(bytes(salt).length!==16)throw Error('账本格式错误')
   const seed=await crypto.subtle.importKey('raw',text(password),'PBKDF2',false,['deriveKey'])
   return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:bytes(salt)},seed,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
 }
 // A legacy password-only vault uses the derived bytes directly.
 export async function sessionBytes(password:string,salt:string){
   if(bytes(salt).length!==16)throw Error('账本格式错误')
   const seed=await crypto.subtle.importKey('raw',text(password),'PBKDF2',false,['deriveBits'])
   const bits=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:bytes(salt)},seed,256))
   try{return btoa(String.fromCharCode(...bits))}finally{bits.fill(0)}
 }
 export async function master(raw:string):Promise<CryptoKey>{
   const material=bytes(raw)
   if(material.length!==32)throw Error('密钥长度异常')
   try{return await crypto.subtle.importKey('raw',material,'AES-GCM',false,['encrypt','decrypt'])}
   finally{material.fill(0)}
 }
 export async function unwrap(header:Header,password:string,mode:Access,read:(key:CryptoKey,scope:string,cipher:string)=>Promise<string>):Promise<string>{
   if(mode!=='password'&&mode!=='recovery')throw Error('解锁方式无效')
   if(!header.keys)throw Error('此账本尚未启用恢复码')
   const secret=mode==='recovery'?password.trim():password
   return read(await derive(secret,header.salt),mode,header.keys[mode])
 }
}
