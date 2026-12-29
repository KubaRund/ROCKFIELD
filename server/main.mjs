import {createServer as http} from 'node:http'
import {readFileSync} from 'node:fs'
import {check,ApiError,object,openDB} from './db.mjs'
import {login,authorize} from './auth.mjs'
import {administration} from './admin.mjs'
import {guardFieldRequest,filterFieldState} from './field-access.mjs'
import {workspace,verifyWorkspaceDraft,linkWorkspaceDraft} from './workspace.mjs'
import {guide,initialize} from './catalog.mjs'
import {personal} from './private.mjs'
import {security} from './auth.mjs'
import {purgeExpired} from './report-photo.mjs'
import {mapService} from './maps.mjs'
import {localNames} from './names.mjs'
import {readRegions,manageRegions} from './regions.mjs'
import {batchConversion} from './batch-conversion.mjs'
import {readCollections,editCollections} from './collections.mjs'
import {manageMerges} from './merges.mjs'
import {authorizePublication,authorizeTransfer,authorizeMedia,redactMedia,capabilities,distribution,managePackages,currentRelease} from './distribution.mjs'

const types={html:'text/html',mjs:'text/javascript',css:'text/css',svg:'image/svg+xml',json:'application/json'}
const maxBytes=10*1024*1024
const web={
  mobile:['index.html','app.mjs','guide.mjs','personal.mjs','studio.mjs','ui.mjs','map.mjs',
    'style.css','transport.mjs','offline.mjs','offline.css',
    'geo.mjs','viewport.mjs','visibility.mjs','topo.mjs','topo.css','relief.mjs','names.mjs'],
  admin:['index.html','admin.css','app.mjs','api.mjs','form.mjs']
}
async function body(req) {
  if(req.method==='GET')return {}
  if(req.method==='DELETE'&&!req.headers['transfer-encoding']&&!Number(req.headers['content-length']))return {}
  check(/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']),400)
  let size=0
  const chunks=[]
  for await(const chunk of req) {
    size+=chunk.length
    check(size<=maxBytes,413)
    chunks.push(chunk)
  }
  let data
  try {data=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{check(false,400)}
  check(object(data),400)
  return data
}
function serve(path,res) {
  if(path==='/admin'){res.writeHead(308,{Location:'/admin/'});res.end();return}
  const admin=path.startsWith('/admin/')
  const dir=admin?'admin':'mobile'
  const filename=path.slice(admin?7:1)||'index.html'
  check(web[dir].includes(filename),404)
  let bytes
  try {bytes=readFileSync(new URL('../'+dir+'/'+filename,import.meta.url))}catch{check(false,404)}
  res.setHeader('content-type',types[filename.split('.')[1]]+'; charset=utf-8')
  res.end(bytes)
}
function route(db,req,url,b,test,registry,restricted) {
  const {method}=req
  const staff=url.pathname.startsWith('/api/v1/admin/')
  const path=url.pathname.slice(staff?13:7)
  if(!staff&&path==='/names')return localNames(req,restricted&&db.namesRegistry,url.search)
  if(restricted&&method==='GET'&&!staff&&path==='/collections')return readCollections(db,registry)
  if(method==='GET'&&!staff&&(path==='/packages'||path.startsWith('/packages/'))){
    check(restricted,404)
    return readRegions(db,path,registry)
  }
  if(method==='GET'&&!staff&&(path==='/sync'||path.startsWith('/items/')))
    return restricted?distribution(db,path,url.searchParams,registry):guide(db,path,url.searchParams)
  if(method==='POST'&&(path==='/login'||(!staff&&path==='/register')))return login(db,b,staff,path==='/register')
  const who=authorize(db,req.headers.authorization,staff)
  if(method==='POST'&&path==='/logout') {
    db.run('DELETE FROM sessions WHERE id=?',who.id)
    return {ok:true}
  }
  if(staff&&path.startsWith('/security'))return security(db,who,method,path,b)
  if(staff){
    guardFieldRequest(db,who,method,path,b)
    if(path==='/workspace'||path==='/workspace/remove')return workspace(db,who,method,path,b)
    let promotion
    if(method==='POST'&&path==='/drafts'&&b?.workspaceVersion!==undefined){
      promotion={version:b.workspaceVersion,draftId:verifyWorkspaceDraft(db,who,b)}
      const {workspaceVersion,...draft}=b
      b=draft
    }
    if(method==='POST'&&(path==='/definitions/batch/preview'||path==='/definitions/batch')){
      check(who.role==='owner',403)
      if(restricted)check(currentRelease(db,registry,new Date().toISOString()),403,'Nejdříve ověřte vydání v registru.')
      return batchConversion(db,who.username,b,test,path.endsWith('/preview'))
    }
    if(restricted){
      if(path==='/packages')return managePackages(db,who,method,b,registry)
      if(path==='/packages/regions'&&method==='POST')return manageRegions(db,who,b,registry)
      if(path==='/collections')return editCollections(db,who,method,b,registry)
      if(path==='/merges')return manageMerges(db,who,method,b,()=>currentRelease(db,registry,new Date().toISOString()))
      if(['/import','/export'].includes(path))authorizeTransfer(db,who,path,b,registry)
      if(path==='/drafts')authorizeMedia(db,who,b.item,registry)
    }
    if(promotion?.draftId)return {ok:true,id:promotion.draftId}
    const result=administration(db,who,method,path,b,test)
    if(promotion)linkWorkspaceDraft(db,promotion.version,result.id)
    if(path==='/state'){
      Object.assign(result,{restricted,capabilities:capabilities(who,registry,restricted)})
      if(restricted&&who.role==='moderator'){
        const scope=new Set(result.items.map(x=>x.id))
        const current=currentRelease(db,registry,new Date().toISOString())
        result.items=current?.items.filter(row=>scope.has(row.id))??[]
      }else if(restricted)redactMedia(db,result,registry)
      filterFieldState(db,who,result)
    }
    const publish=path.match(/^\/drafts\/([a-f0-9-]+)\/publish$/)
    if(restricted&&publish)authorizePublication(db,publish[1],registry)
    return result
  }
  if(restricted&&method==='POST'&&(path==='/reports'||path==='/reports/photo-check')){
    check(typeof b.itemId==='string'&&b.itemId.length<=80)
    // A cached link cannot open a new case after withdrawal. Existing cases
    // stay available to their authors, including withdrawal of private data.
    distribution(db,'/items/'+b.itemId,new URLSearchParams(),registry)
  }
  return personal(db,who,method,path,b)
}
export function createServer({dbPath,seed,registry=process.env.RF_APPROVALS,reportRegistry=process.env.RF_REPORT_APPROVALS,
  mergeRegistry=process.env.RF_MERGE_APPROVALS,namesRegistry=process.env.RF_NAMES_REGISTRY}={}) {
  const restricted=!Array.isArray(seed)
  if(!restricted)check(process.env.NODE_TEST_CONTEXT && dbPath,403)
  const db=openDB(dbPath)
  db.reportRegistry=reportRegistry
  db.namesRegistry=namesRegistry
  db.mergeRegistry=mergeRegistry
  const test=Array.isArray(seed)&&seed.length>0
  try {initialize(db,seed)} catch(e){db.close();throw e}
  const failures=new Map()
  const map=mapService()
  const server=http(async(req,res)=>{
    res.setHeader('cache-control','no-store')
    res.setHeader('x-content-type-options','nosniff')
    res.setHeader('referrer-policy','no-referrer')
    res.setHeader('content-security-policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
    res.setHeader('content-type','application/json; charset=utf-8')
    let url
    const ip=req.socket.remoteAddress
    try {
      check(/^\/(?!\/)/.test(req.url),400)
      check(/^(?:127\.0\.0\.1|localhost|10\.0\.2\.2|\[::1\])(?::\d+)?$/i.test(req.headers.host),403)
      if(req.headers.origin)check(req.headers.origin==='http://'+req.headers.host,403)
      url=new URL(req.url,'http://localhost')
      if(!url.pathname.startsWith('/api/v1/')) {
        check(req.method==='GET',404)
        return serve(url.pathname,res)
      }
      const b=await body(req)
      const prior=failures.get(ip)
      if(prior?.until<=Date.now())failures.delete(ip)
      check((failures.get(ip)?.count||0)<20,429)
      const value=req.method==='POST'&&url.pathname==='/api/v1/map'
        ?await map(b):db.tx(()=>route(db,req,url,b,test,registry,restricted))
      // Enable discovery without carrying any secondary index data into the catalogue.
      if(restricted&&db.namesRegistry&&req.method==='GET'&&url.pathname==='/api/v1/sync'&&
        url.searchParams.get('compact')==='1'&&!value.withdrawn)value.hasLocalIndex=true
      res.end(JSON.stringify(value))
    }catch(e) {
      const status=e instanceof ApiError?e.status:500
      if(status===401){
        const row=failures.get(ip)||{count:0,until:Date.now()+60000}
        row.count++
        failures.set(ip,row)
      }
      if(url?.pathname.startsWith('/api/v1/admin/')&&[401,403].includes(status)) {
        try {db.audit('system','denied:'+status,req.method)}catch{}
      }
      res.statusCode=status
      res.end(JSON.stringify({error:status===500?'Interní chyba':e.message}))
    }
  })
  const sweep=()=>db.tx(()=>purgeExpired(db))
  sweep()
  const expiry=setInterval(()=>{try{sweep()}catch{ /* reads independently enforce the deadline */ }},60000)
  expiry.unref()
  server.once('close',()=>{clearInterval(expiry);db.close()})
  return server
}
if(import.meta.main) {
  createServer().listen(8787,'127.0.0.1',()=>console.log('ROCKFIELD http://127.0.0.1:8787/admin/'))
}
