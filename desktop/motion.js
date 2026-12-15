// Read the rendered view after an action. No subscriptions to input, persistence or business events.
;(()=>{
 if(typeof MutationObserver==='undefined'||typeof document.querySelector!=='function')return
 const node=id=>document.getElementById(id)
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const timings='cubic-bezier(.18,.84,.24,1)'
 const running=new WeakMap()
 function play(el,frames,ms=225){
   if(!el?.animate||reduced.matches)return
   running.get(el)?.cancel()
   running.set(el,el.animate(frames,{duration:ms,easing:timings}))
 }
 function reveal(el,fromRight=false,ms=215){
   play(el,[{transform:fromRight?'translateX(3px)':'translateX(-3px)'},{transform:'none'}],ms)
 }
 let previous=null
 function inspect(){
   const pane=node('pane'),editor=node('editor')
   const selected=pane.querySelector('.group .on')
   const now={
     section:node('title').textContent,
     editor:editor.childElementCount>0,
     pane:pane.childElementCount>0,
     identity:pane.querySelector('.identity,.profileHead')?.textContent,
     paneTab:selected?.textContent,
     tab:node('tabs').querySelector('.on')?.textContent,
     filter:node('stats').querySelector('[aria-pressed=true]')?.textContent.split('↘')[0]
   }
   const old=previous
   previous=now
   if(reduced.matches||!old)return
   if(old.editor!==now.editor){
     if(now.editor)reveal(editor.querySelector('.editTop'),true)
     else reveal(node('title').parentElement)
     return
   }
   if(now.editor)return
   if(old.section!==now.section){
     reveal(node('nav').querySelector('.on'))
     reveal(node('title').parentElement)
     play(node('title'),[{transform:'translateX(-4px)'},{transform:'none'}],265)
   }else if(now.filter!==old.filter||now.tab!==old.tab){
     reveal(node('stats').querySelector('[aria-pressed=true]')||node('tabs').querySelector('.on'),false,170)
     play(node('list').querySelector('tbody'),[{opacity:.93},{opacity:1}],165)
   }
   if(pane.classList.contains('inlineInspector'))return
   if(now.pane&&(!old.pane||now.section!==old.section)){
     play(pane,[{transform:'translateX(4px)'},{transform:'none'}],255)
   }else if(now.pane&&old.paneTab!==now.paneTab){
     reveal(selected,false,155)
     play(pane.querySelector('.group + *'),[{opacity:.93},{opacity:1}],145)
   }else if(now.pane&&old.identity!==now.identity){
     reveal(pane.querySelector('.identity,.profileHead'),false,175)
   }
 }
 const watch=new MutationObserver(inspect)
 for(const key of ['title','tabs','stats','editor','pane'])watch.observe(node(key),{childList:true})
 inspect()
})()
