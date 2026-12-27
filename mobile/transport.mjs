// Android serves trusted, packaged files only. Web clients use their own origin.
const native = globalThis.Rockfield
export function normalizeUrl(input) {
  const u = new URL(input.trim())
  if ((u.protocol !== 'https:' && !(u.protocol==='http:' &&
      ['localhost','127.0.0.1','10.0.2.2'].includes(u.hostname))) ||
      u.pathname !== '/' || u.username || u.password || u.search || u.hash)
    throw Error('Použijte adresu HTTPS bez cesty a přihlašovacích údajů.')
  return u.origin
}
export function getBase(){
  return native ? localStorage.getItem('rf.endpoint') || '' : globalThis.location?.origin || ''
}
export function setBase(value){
  const next = value.trim() ? normalizeUrl(value) : ''
  if(!native){
    if(next && next!==location.origin)throw Error('Web používá server, ze kterého jste jej otevřeli.')
    return
  }
  if(next!==getBase()){
    localStorage.setItem('rf.endpoint',next)
    native.restart()
  }
}
let serial=0
const waiting=new Map()
if(native) globalThis.rfReply=(id,status,text)=>waiting.get(id)?.({status,text})
function call(name,args=[]){
  return new Promise((resolve,reject)=>{
    const id=++serial
    const timeout=setTimeout(()=>{waiting.delete(id);reject(Error('Vypršel čas požadavku.'))},45000)
    waiting.set(id,result=>{waiting.delete(id);clearTimeout(timeout);resolve(result)})
    native[name](id,...args)
  })
}
export async function request(path,{method='GET',body,token}={}){
  const base=getBase()
  if(!base) throw Error('Nejdřív nastavte server v profilu.')
  if(!/^\/[a-z0-9_/?=&.-]+$/i.test(path)||path.includes('..')) throw Error('Neplatná cesta.')
  const url=normalizeUrl(base)+'/api/v1'+path
  const payload=body==null ? undefined : JSON.stringify(body)
  let result
  if(native) result=await call('request',[url,method,payload||'',token||''])
  else {
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort(),18000)
    try{
      const response=await fetch(url,{method,body:payload,redirect:'error',cache:'no-store',
        signal:controller.signal,credentials:'omit',
        headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})}})
      result={status:response.status,text:await response.text()}
    }finally{clearTimeout(timer)}
  }
  let data
  try{data=JSON.parse(result.text||'{}')}catch{throw Error('Chybná odpověď serveru.')}
  if(result.status<200||result.status>=300)
    throw Object.assign(Error(data.error||'Server není dostupný.'),{status:result.status,data})
  return data
}
export async function locate(){
  if(native){
    const res=await call('locate')
    if(res.status!==200) throw Error('Poloha není dostupná. Použijte ruční výběr.')
    return JSON.parse(res.text)
  }
  return new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(
    ({coords})=>resolve({lat:coords.latitude,lon:coords.longitude}),reject,{timeout:15000}))
}
export function isWifi(){return native ? native.wifi() : navigator.connection?.type==='wifi'}
export async function share(text){
  if(native) return native.share(String(text))
  if(navigator.share)return navigator.share({text})
  await navigator.clipboard.writeText(text)
}
export function saveFile(name,text){
  if(native)return native.save(name,text)
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}))
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
export function printPage(){native ? native.printPage() : window.print()}
