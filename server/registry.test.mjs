// SYNTHETIC ISOLATED TEST ONLY. No real catalogue, publisher, approval or media.
import test from 'node:test'
import assert from 'node:assert/strict'
import {writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createHash} from 'node:crypto'
import {setup} from './fixtures.mjs'
import {items,grant} from '../data-quality/tests/fixtures/synthetic.mjs'

const sha=s=>createHash('sha256').update(s).digest('hex')
const digest=x=>sha(JSON.stringify(x))
const future=new Date(Date.now()+3600000).toISOString()
const sourceRows=items.map(({restrictions,...row})=>({...row,revision:0,expiresAt:future,proof:grant.evidence}))
function approve({proof,photos,...row}){
  return {...grant,id:row.id,reviewer:'checker',until:future,rights:row.rights,
    sha256:digest({...row,revision:row.revision+1})}
}

async function strict(t){
  const dir=mkdtempSync(join(tmpdir(),'rf-transfer-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const registry=join(dir,'private.json')
  const {client,staff,base,user,dbPath}=await setup(t,undefined,{registry})
  const writer=await staff('writer')
  const editor=await staff('checker')
  const put=rows=>writeFileSync(registry,JSON.stringify(rows))
  const a=writer.call, b=editor.call
  async function publish(item,id=null,status=200){
    id??=(await a('/drafts',{item,reason:'test'})).id
    const path='/drafts/'+id+'/'
    await a(path+'submit',{})
    await b(path+'approve',{})
    await b(path+'publish',{},status)
  }
  return {a,b,get:client(),put,publish,writer,staff,base,user,dbPath,registry}
}

test('exact import grants are per row and batch writes are atomic, idempotent and private',async t=>{
  const {a,get,put,publish}=await strict(t)
  const rows=[sourceRows[0],{...sourceRows[0],id:'b',name:'T-B',width:1,order:1}]
  const batch={batchId:'test',items:rows,confirmed:true,reason:'test'}
  const approvals=rows.map(row=>({...approve(row),scope:row.id,intakeSha256:digest(row)}))
  put(approvals.slice(0,1))
  await a('/import',batch,403)
  assert.deepEqual((await a('/state')).drafts,[])
  put(approvals)
  assert.equal((await a('/state')).capabilities.import,true)
  await a('/import',{...batch,items:[{...rows[0],proof:'changed'}]},403)
  await a('/import',{...batch,items:[{...rows[0],source:'changed'}]},403)
  await a('/import',{...batch,items:[{...rows[0],name:'x'.repeat(1048576)}]},413)
  put([{...approvals[0],reviewer:'writer'},approvals[1]])
  await a('/import',batch,403)
  put(approvals)
  const first=await a('/import',batch)
  assert.deepEqual(await a('/import',batch),first)
  assert.equal((await a('/state')).drafts.length,2)
  assert.deepEqual((await get('/sync')).items,[])
  await publish(rows[1],first.ids[1])
  assert.equal((await get('/items/b')).width,1)
  assert.ok(!(JSON.stringify(await get('/sync'))).includes(grant.evidence))
})

test('text export requires exact registry and inherited rights, reauthentication and audit',async t=>{
  const {a,get,put,publish,writer}=await strict(t)
  const parent={...sourceRows[0],rights:{...grant.rights,export:true}}
  const child=sourceRows[1]
  const grants=[approve(parent),approve(child)]
  put(grants)
  await publish(parent)
  await publish(child)
  const data={ids:['a','s'],password:writer.password,otp:writer.newOtp(),reason:'test'}
  await a('/export',{...data,otp:writer.otp},401)
  const result=await a('/export',data)
  assert.deepEqual(result.items.map(x=>x.id),['a'])
  assert.deepEqual(result.omitted,['s'])
  assert.ok(!JSON.stringify(result).includes(grant.evidence))
  assert.ok((await a('/state')).audit.some(r=>r.action==='export'))
  await a('/export',data,401)
  put([{...grants[0],rights:{...grant.rights,export:false}},grants[1]])
  await a('/export',{...data,otp:writer.newOtp()},403)
  assert.equal((await get('/sync')).withdrawn,true)
})

import {crc32,deflateSync} from 'node:zlib'
function pixel(){
  const chunk=(tag,bytes)=>{
    const part=Buffer.alloc(12+bytes.length)
    part.writeUInt32BE(bytes.length)
    part.write(tag,4)
    bytes.copy(part,8)
    part.writeUInt32BE(crc32(part.subarray(4,-4)),part.length-4)
    return part
  }
  const header=Buffer.from('00000001000000010806000000','hex')
  return 'data:image/png;base64,'+Buffer.concat([
    Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
    chunk('IDAT',deflateSync(Buffer.alloc(5))),chunk('IEND',Buffer.alloc(0))
  ]).toString('base64')
}
const photo={id:'p',src:pixel(),source:grant.source,license:grant.license,author:grant.holder,
  proof:'image-evidence',verified:true,alt:'test pixel',rights:grant.rights,
  lines:[{routeId:'c',points:[[0.1,0.2],[0.2,0.3]],verified:true}]}
const withImage={...sourceRows[2],revision:1,photos:[photo]}
function imageGrant(item){
  const media=item.photos.map(({proof,...p})=>({...grant,id:p.id,reviewer:'checker',until:future,
    evidence:proof,sha256:digest(p),privacyChecked:true,topoApproved:true,topoAuthentic:true,
    topoEvidence:'line-evidence',topoSha256:digest(p.lines.map(l=>({...l,revision:1})))}))
  return {...approve(item),intakeSha256:digest(item),media}
}
async function hierarchy(t){
  const api=await strict(t)
  const grants=sourceRows.map(approve)
  api.put(grants)
  for(const item of sourceRows)await api.publish(item)
  return {...api,grants}
}

test('restored publication starts paused and needs valid external rights before it can return',async t=>{
  const {dbPath,registry,put,get,grants}=await hierarchy(t)
  const {randomUUID}=await import('node:crypto')
  const {createArchive,restoreArchive}=await import('./backup.mjs')
  const {openDB}=await import('./db.mjs')
  const {managePackages,distribution}=await import('./distribution.mjs')
  const secret=randomUUID(),path=dbPath+'.rfbackup'
  const original=await get('/sync')
  assert.equal(createArchive(dbPath,path,secret).items,4)
  const restored=dbPath+'.new.sqlite'
  restoreArchive(path,restored,secret)
  const db=openDB(restored)
  try{
    const read=()=>distribution(db,'/sync',new URLSearchParams('since=0'),registry)
    const resume=()=>db.tx(()=>managePackages(db,{username:'test_owner',role:'owner'},'POST',
      {action:'resume',version:original.version+1,reason:'TEST'},registry))
    assert.equal(read().withdrawn,true)
    put([])
    assert.throws(resume)
    assert.equal(read().withdrawn,true)
    put(grants)
    resume()
    const byId=(a,b)=>a.id.localeCompare(b.id)
    assert.deepEqual(read().items.sort(byId),original.items.sort(byId))
  }finally{db.close()}
})

test('withdrawing publication closes direct submissions and hides the moderator catalogue',async t=>{
  const {user,put,a,get,staff}=await hierarchy(t)
  const moderator=(await staff('scope_test','moderator',sourceRows[0].id)).call
  assert.equal((await moderator('/state')).items.length,4)
  const {call}=await user('feedback_test')
  const b={itemId:sourceRows[3].id,type:'report',unknownTime:true,reason:'TEST',source:'TEST'}
  await call('/reports',b)
  const {version}=await get('/sync')
  await a('/packages',{version,action:'pause',reason:'TEST'})
  await call('/reports',b,404)
  assert.deepEqual((await moderator('/state')).items,[])
  const current=await get('/sync')
  await a('/packages',{version:current.version,action:'resume',reason:'TEST'})
  assert.equal((await moderator('/state')).items.length,4)
  put([])
  await call('/reports',b,404)
  const state=await moderator('/state')
  assert.deepEqual(state.items,[])
  assert.equal(state.reports.length,1)
  assert.equal((await call('/reports')).reports.length,1)
  assert.equal((await a('/state')).reports.length,1)
})

test('real strict API to mobile: download on request, persist, withdraw, clear offline copy',
  {skip:!process.env.RF_PLAYWRIGHT},async t=>{
  const {createRequire}=await import('node:module')
  const {chromium}=createRequire(import.meta.url)(process.env.RF_PLAYWRIGHT)
  const {base,grants,put,publish}=await hierarchy(t)
  put([...grants,imageGrant(withImage)])
  await publish(withImage)
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME})
  t.after(()=>browser.close())
  const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true})
  p.setDefaultTimeout(5000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  const button=name=>p.getByRole('button',{name,exact:typeof name==='string'})
  await p.goto(base+'/')
  await button('Skály').click()
  await button(/5- .*T-C/).click()
  assert.equal(await p.locator('main img').count(),0)
  await button('Načíst fotografie').click()
  await button('Otevřít topo · T-R').click()
  await p.locator('dialog.topo-viewer[open]').waitFor()
  await p.evaluate(()=>window.goBack())
  await button('Offline').click()
  await p.getByRole('checkbox',{name:'Jen přes Wi-Fi'}).uncheck()
  await button('Stáhnout výběr').click()
  await button('Odebrat stažené přílohy').waitFor()
  await p.context().setOffline(true)
  await button('Skály').click()
  await button(/5- .*T-C/).click()
  await button('Otevřít topo · T-R').click()
  put(grants)
  const withdrawn=p.waitForResponse(r=>r.url().includes('/sync?'))
  await p.context().setOffline(false)
  assert.equal((await (await withdrawn).json()).withdrawn,true)
  await p.locator('dialog.topo-viewer[open]').waitFor({state:'detached'})
  await button('Offline').click()
  await p.getByText(/0 povolených položek/).waitFor()
  assert.equal(await p.locator('img').count(),0)
  assert.deepEqual(errors,[])
})

test('published region on a phone: opt in, media without lines, offline subset and revocation',
  {skip:!process.env.RF_PLAYWRIGHT},async t=>{
  const {createRequire}=await import('node:module')
  const {chromium}=createRequire(import.meta.url)(process.env.RF_PLAYWRIGHT)
  const {base,a,get,grants,put,publish}=await hierarchy(t)
  const second={...sourceRows[0],id:'b',name:'T-B'}
  put([...grants,imageGrant(withImage),{...approve(second),scope:'b'}])
  await publish(withImage)
  await publish(second)
  const {version}=await get('/sync')
  const path='/packages/regions'
  const {id,hash}=await a(path,{action:'prepare',version,areaIds:['a'],withMedia:true,withTopo:false,reason:'TEST'})
  await a(path,{id,hash,version,action:'issue',reason:'TEST'})
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME})
  t.after(()=>browser.close())
  const p=await browser.newPage({viewport:{width:360,height:720},hasTouch:true})
  p.setDefaultTimeout(6000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  const btn=name=>p.getByRole('button',{name,exact:true})
  await p.goto(base+'/')
  await p.getByText('Katalog · '+version,{exact:true}).waitFor()
  await btn('Offline').click()
  await p.getByRole('checkbox',{name:'Jen přes Wi-Fi'}).uncheck()
  await btn('Najít vydání oblastí').click()
  await btn('Použít pro offline').click()
  await btn('Odebrat stažené přílohy').waitFor()
  await btn('Vyzkoušet bez sítě').click()
    await p.getByText(/Místní kontrola · 4 položek/).waitFor()
  await p.context().setOffline(true)
  await p.getByText('Bez spojení',{exact:true}).waitFor()
  await p.getByText(/4 povolených položek/).waitFor()
  await btn('Skály').click()
  assert.equal(await btn('T-B').count(),0)
  await p.locator('.line').filter({hasText:'T-C'}).first().click()
  await btn('Otevřít topo · T-R').click()
  await p.locator('dialog.topo-viewer[open]').waitFor()
  assert.equal(await p.locator('dialog.topo-viewer polyline').count(),0)
  await a(path,{id,hash,version,action:'revoke',reason:'TEST'})
  await p.context().setOffline(false)
  await p.getByText('Katalog · '+version,{exact:true}).waitFor()
  await btn('Offline').click()
  await p.getByText(/5 povolených položek/).waitFor()
  assert.equal(await btn('Odebrat výběr oblastí').count(),0)
  assert.equal(await btn('Odebrat stažené přílohy').count(),0)
  assert.deepEqual(errors,[])
})

test('photo and topo require specific evidence before storage despite a valid text licence',async t=>{
  const {a,put,grants}=await hierarchy(t)
  const submit=(item,status)=>a('/drafts',{item,reason:'test'},status)
  await submit(withImage,403)
  const allow=imageGrant(withImage)
  for(const patch of [{approved:false},{privacyChecked:false},{reviewer:'writer'},{authentic:false},
    {topoApproved:false},{topoAuthentic:false},{topoEvidence:''},{topoSha256:'changed'},
    {scope:'wrong'},{rights:{...grant.rights,offline:false}},{evidence:'wrong'}]){
    put([...grants,{...allow,media:[{...allow.media[0],...patch}]}])
    await submit(withImage,403)
  }
  for(const patch of [{src:photo.src+'AA=='},{src:'data:image/jpeg;base64,/9j/2Q=='},
    {lines:[{...photo.lines[0],verified:false}]},{author:'another'}]){
    const item={...withImage,photos:[{...photo,...patch}]}
    put([...grants,imageGrant(item)])
    await submit(item,403)
  }
  put([...grants,allow])
  await submit({...withImage,photos:[{...photo,alt:'different'}]},403)
  assert.equal((await a('/state')).drafts.length,4)
  assert.equal((await a('/state')).capabilities.media,true)
  await submit(withImage,200)
})

test('verified media is delivered on request only, bound to offline hash, revoked on the next poll',async t=>{
  const {a,get,publish,put,grants}=await hierarchy(t)
  const online={...photo,id:'online',rights:{...photo.rights,offline:false}}
  const item={...withImage,photos:[photo,online]}
  const approval=imageGrant(item)
  put([...grants,approval])
  await publish(item)
  const full=await get('/items/r')
  assert.equal(full.photos[0].src,photo.src)
  const delta=await get('/sync?since=5&lite=1')
  assert.equal(delta.items.length,1)
  assert.equal(delta.items[0].photos.length,2)
  const lightweight=delta.items[0].photos[0]
  assert.equal(lightweight.sha256,sha(photo.src))
  assert.equal(lightweight.bytes,Buffer.byteLength(photo.src))
  assert.deepEqual(lightweight.lines,photo.lines)
  assert.ok(!JSON.stringify(delta).includes(photo.src))
  assert.ok(!JSON.stringify(full).includes('evidence'))
  const pkg=delta.offline
  assert.deepEqual(pkg.sync.items.find(x=>x.id==='r').photos,[lightweight])
  assert.equal(pkg.manifest.syncHash,digest(pkg.sync))
  const target={version:delta.version,items:pkg.sync.items.toSorted((a,b)=>a.id.localeCompare(b.id))}
  assert.equal(pkg.manifest.targetHash,digest(target))
  const compact=await get('/sync?since=6&lite=1&compact=1')
  assert.equal(compact.offline.manifest.targetHash,pkg.manifest.targetHash)
  // Withholding stale revisions must not hide a deletion from the reviewer.
  const replacement={...item,revision:2,photos:[]}
  const draft=await a('/drafts',{item:replacement,reason:'test'})
  const pending=(await a('/state')).drafts.find(x=>x.id===draft.id)
  assert.equal(pending.before.photos?.length,2)
  put([...grants,{...approval,media:[]}])
  const revoked=await get('/sync?since='+delta.version)
  assert.equal(revoked.withdrawn,true)
  assert.deepEqual(revoked.offline.sync.items,[])
  await get('/items/r',undefined,404)
  assert.ok(!JSON.stringify(await a('/state')).includes(photo.src))
  const hidden=(await a('/state')).items.find(entry=>entry.id==='r')
  assert.equal(hidden.photos,undefined)
  await a('/drafts',{item:{...hidden,description:'Test'},reason:'text only'},422)
  await a('/drafts',{item:{...hidden,photos:null},reason:'no implied removal'},422)
  assert.equal((await a('/state')).drafts[0].id,draft.id)
})

test('a replaced grant cannot release an earlier approved draft',async t=>{
  const {a,b,get,put,grants}=await hierarchy(t)
  put([...grants,imageGrant(withImage)])
  const {id}=await a('/drafts',{item:withImage,reason:'test'})
  await a('/drafts/'+id+'/submit',{})
  await b('/drafts/'+id+'/approve',{})
  put([...grants,approve(withImage)])
  await b('/drafts/'+id+'/publish',{},422)
  assert.equal((await get('/items/r')).photos,undefined)
})

test('package controls require owner and a current version and permit safe pause and resumption',async t=>{
  const {a,get,publish,staff,put}=await strict(t)
  const row=sourceRows[0]
  put([approve(row)])
  await publish(row)
  const editor=await staff('editor','editor','a')
  const sync=await get('/sync')
  const status=await a('/packages')
  assert.equal(status.version,sync.version)
  assert.equal(status.count,1)
  assert.equal(status.hash,sync.offline.manifest.targetHash)
  assert.equal(status.mediaBytes,0)
  assert.ok(status.bytes>0)
  assert.ok(status.history.some(x=>x.version===sync.version&&x.id==='a'))
  const task={action:'verify',reason:'test',version:sync.version}
  await editor.call('/packages',undefined,403)
  await editor.call('/packages',task,403)
  await a('/packages',{...task,version:1},409)
  await a('/packages',task)
  await a('/packages',{...task,action:'pause'})
  const hold=await a('/packages')
  assert.equal(hold.paused,true)
  const hidden=await get('/sync?since='+sync.version)
  assert.ok(hidden.version>sync.version)
  assert.equal(hidden.withdrawn,true)
  assert.deepEqual(hidden.deleted,['a'])
  await get('/items/a',undefined,404)
  put([])
  const resume={...task,version:hold.version,action:'resume'}
  await a('/packages',resume,422)
  assert.equal((await a('/packages')).withdrawn,true)
  put([approve(row)])
  await a('/packages',resume)
  const back=await get('/sync?since='+hidden.version)
  assert.deepEqual(back.items.map(x=>x.id),['a'])
  assert.ok(back.version>hidden.version)
  const uninterrupted=await get('/sync?since='+sync.version)
  assert.deepEqual(uninterrupted.items,[])
  assert.deepEqual(uninterrupted.deleted,[])
  assert.equal(uninterrupted.version,back.version)
  const audit=(await a('/state')).audit
  for(const action of ['verify','pause','resume'])
    assert.ok(audit.some(r=>r.action==='package:'+action&&r.actor==='writer'))
})
