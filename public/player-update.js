// The server fingerprints the complete web player. Keep updates out of content and playback keys.
const webBuild='__MCTV_BUILD__'
const pageId=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,12)
let checkingUpdate=false,reloading=false,nextTry=0,updateState='',candidate='',confirmed=0
function runtimeReport(){return {build:webBuild,page:pageId,status:updateState}}
async function checkUpdate(release){
 if(!release||!/^([a-f0-9]{12})$/.test(release.build)||reloading||checkingUpdate)return
 const manual=release.reload===pageId
 if(!manual&&release.build===webBuild){candidate='';confirmed=0;updateState='';return}
 const wanted=release.build+(manual?'-'+pageId:'')
 if(candidate!==wanted){candidate=wanted;confirmed=0;nextTry=0}
 confirmed++
 if(Date.now()<nextTry)return
 updateState='waiting'
 // A second heartbeat prevents reloading during a transient deployment.
 if((!manual&&confirmed<2)||loading||reporting||document.hidden)return
 try{
  if(sessionStorage.getItem('mc-last-release')===wanted&&Date.now()-Number(sessionStorage.getItem('mc-last-reload'))<120000){updateState='retry';return}
 }catch{}
 checkingUpdate=true;updateState='downloading'
 const ac=new AbortController(),timeout=setTimeout(()=>ac.abort(),18000)
 try{
  const response=await fetch('/tv',{cache:'no-store',signal:ac.signal,redirect:'error'})
  if(!response.ok||response.headers.get('X-Mundo-Version')!==release.build||
     response.headers.get('X-Mundo-Player')!=='1'||!response.headers.get('Content-Type')?.startsWith('text/html'))throw Error()
  const html=await response.clone().text()
  if(!html.includes("const webBuild='"+release.build+"'")||!html.trimEnd().endsWith('</scr'+'ipt></html>'))throw Error()
  if(loading||document.hidden||candidate!==wanted)return
  // Save a complete public shell before reloading. Media and the pairing cookie stay untouched.
  if(navigator.serviceWorker?.controller&&window.caches){
   await (await caches.open('mundo-shell-v1')).put('/tv',response)
  }
  if(loading||document.hidden||candidate!==wanted)return
  try{sessionStorage.setItem('mc-last-release',wanted);sessionStorage.setItem('mc-last-reload',String(Date.now()))}catch{}
  reloading=true;location.reload()
 }catch{
  reloading=false;updateState='retry';nextTry=Date.now()+60000
 }finally{clearTimeout(timeout);checkingUpdate=false}
}
