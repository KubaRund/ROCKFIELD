// SYNTHETIC ISOLATED TEST ONLY. Local throwaway catalogue and approvals.
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createRequire} from 'node:module'
import {setup} from './fixtures.mjs'
import {items,grant} from '../data-quality/tests/fixtures/synthetic.mjs'
import {digest} from '../data-quality/catalog.mjs'
import {merge,verifyOffline,loadGuide} from '../mobile/offline.mjs'

const until=new Date(Date.now()+3600000).toISOString()
const source=items.map(({restrictions,...row})=>({...row,revision:0,expiresAt:until,proof:grant.evidence}))
const second={...source[0],id:'b',name:'T-B'}
const path='/packages/regions'
function approval({proof,photos,...row}){
  return {...grant,reviewer:'checker',until,id:row.id,rights:row.rights,
    scope:row.kind==='area'?row.id:'a',sha256:digest({...row,revision:row.revision+1})}
}

async function start(t,rows=[source[0],second]){
  const dir=mkdtempSync(join(tmpdir(),'rf-region-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const registry=join(dir,'private.json')
  const {client,staff,base}=await setup(t,undefined,{registry})
  const get=client()
  const owner=await staff('writer')
  const admin=owner.call
  const reviewer=(await staff('checker')).call
  async function publish(item){
    const {id}=await admin('/drafts',{item,reason:'test'})
    await admin('/drafts/'+id+'/submit',{})
    await reviewer('/drafts/'+id+'/approve',{})
    await reviewer('/drafts/'+id+'/publish',{})
  }
  const grants=rows.map(approval)
  const put=g=>writeFileSync(registry,JSON.stringify(g))
  put(grants)
  for(const item of rows)await publish(item)
  const prepare={version:(await get('/sync')).version,action:'prepare',reason:'test',
    areaIds:['a'],withMedia:false,withTopo:false}
  const create=(options={},status=200)=>admin(path,{...prepare,...options},status)
  return {base,owner,get,admin,staff,put,grants,publish,prepare,create}
}

const change=({id,hash,version},action='issue')=>({id,hash,version,action,reason:'test'})

test('only issued areas are visible, honour offline parents and keep public manifests private-data free',async t=>{
  const rows=[...source,second]
  rows[2]={...rows[2],rights:{...grant.rights,offline:false}}
  const {get,admin,prepare,create}=await start(t,rows)
  const {version}=prepare
  assert.deepEqual(await get('/packages'),{version,packages:[]})
  const first=await create()
  await get('/packages/'+first.id,undefined,404)
  assert.deepEqual((await get('/packages')).packages,[])
  assert.equal(first.count,2)
  await admin(path,change(first))
  const [entry]=(await get('/packages')).packages
  assert.equal(entry.name,'T-A')
  assert.deepEqual(entry.areaIds,['a'])
  const pkg=await get('/packages/'+first.id+'?compact=1')
  assert.deepEqual(pkg.sync.items.map(x=>x.id),['a','s'])
  assert.equal(entry.hash,pkg.manifest.targetHash)
  assert.equal(entry.bytes,Buffer.byteLength(JSON.stringify(pkg)))
  assert.equal(entry.mediaBytes,0)
  assert.doesNotMatch(JSON.stringify({entry,pkg}),/evidence|writer|checker|proof|reason|T-B/)
  await verifyOffline(merge(loadGuide(),pkg.sync),pkg)
  const both=await create({areaIds:['b','a']})
  await admin(path,change(both))
  assert.deepEqual((await get('/packages/'+both.id)).sync.items.map(x=>x.id),['a','s','b'])
  await admin(path,change(first,'revoke'))
  assert.deepEqual((await get('/packages')).packages.map(x=>x.id),[both.id])
  await get('/packages/'+first.id,undefined,404)
  await admin(path,change(first),409)
  const audit=(await admin('/state')).audit
  for(const action of ['prepare','issue','revoke'])
    assert.ok(audit.some(r=>r.target===first.id&&r.action==='region:'+action&&r.actor==='writer'))
})

test('invalid selections, scope, missing reason, stale version or substituted hash cannot publish',async t=>{
  const {staff,prepare,admin,create}=await start(t,[source[0],source[1],{...second,rights:{...grant.rights,offline:false}}])
  const editor=await staff('editor','editor','a')
  await editor.call(path,prepare,403)
  for(const areaIds of [[],['s'],['b'],['a','missing'],['a','a'],'a'])await create({areaIds},422)
  for(const patch of [{reason:''},{withTopo:true},{withMedia:1},{withMedia:true}])await create(patch,422)
  await create({version:1},409)
  const draft=await create()
  await admin(path,{...change(draft),hash:'bad'},409)
  await admin(path,{...change(draft),version:1},409)
  await admin(path,{...change(draft),reason:' '},422)
  await editor.call(path,change(draft),403)
  await admin(path,change(draft))
  await admin(path,change(draft),409)
  await editor.call(path,change(draft,'revoke'),403)
})

test('both reads and issue require current grants and the locked source version, revoke stays available',async t=>{
  const {create,admin,grants,put,get}=await start(t)
  const draft=await create()
  const replaced=[{...grants[0],sourceVersion:'v2'},grants[1]]
  put(replaced)
  await admin(path,change(draft),409)
  put(grants)
  await admin(path,change(draft))
  for(const bad of [replaced,[],[{...grants[0],authentic:false},grants[1]]]){
    put(bad)
    assert.deepEqual((await get('/packages')).packages,[])
    await get('/packages/'+draft.id,undefined,404)
  }
  await admin(path,change(draft,'revoke'))
  put(grants)
  await get('/packages/'+draft.id,undefined,404)
})

test('paused and superseded catalogues cannot expose or reissue an older regional snapshot',async t=>{
  const {admin,create,get,prepare}=await start(t)
  const draft=await create()
  await admin(path,change(draft))
  await admin('/packages',{action:'pause',version:prepare.version,reason:'test'})
  assert.deepEqual((await get('/packages')).packages,[])
  await get('/packages/'+draft.id,undefined,404)
  const paused=await admin('/packages')
  await create({version:paused.version},422)
  await admin('/packages',{action:'resume',version:paused.version,reason:'test'})
  await get('/packages/'+draft.id,undefined,404)
  assert.deepEqual((await get('/packages')).packages,[])
  assert.equal((await admin('/packages')).regions[0].status,'stale')
})

test('separate text, photo and topo editions bind only permitted lightweight media and lines',async t=>{
  const {create,admin,put,grants,get,publish}=await start(t,source)
  // Transparent one-pixel fixture. Never loaded by the application.
  const src='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII='
  const lines=[{routeId:'c',points:[[0.1,0.2],[0.2,0.3]],verified:true}]
  const image={id:'p',src,source:grant.source,license:grant.license,author:grant.holder,
    proof:'image-evidence',verified:true,alt:'test pixel',rights:grant.rights,lines}
  const photos=[image,{...image,id:'q',rights:{...grant.rights,offline:false}}]
  const item={...source[2],revision:1,photos}
  const media=photos.map(({proof,...p})=>({...grant,id:p.id,reviewer:'checker',until,
    evidence:proof,sha256:digest(p),privacyChecked:true,topoApproved:true,topoAuthentic:true,
    topoEvidence:'test',topoSha256:digest([{...lines[0],revision:1}])}))
  const file={...approval(item),intakeSha256:digest(item),media}
  put([...grants,file])
  await publish(item)
  const {version}=await get('/sync')
  const hashes=new Set()
  for(const [withMedia,withTopo] of [[false,false],[true,false],[true,true]]){
    const draft=await create({version,withMedia,withTopo})
    await admin(path,change(draft))
    const pkg=await get('/packages/'+draft.id)
    const rock=pkg.sync.items.find(x=>x.id==='r')
    if(withMedia){
      assert.deepEqual(rock.photos.map(p=>p.id),['p'])
      assert.deepEqual(rock.photos[0].lines,withTopo?lines:[])
    }else assert.equal(Object.hasOwn(rock,'photos'),false)
    assert.equal(draft.mediaBytes,withMedia?Buffer.byteLength(src):0)
    assert.doesNotMatch(JSON.stringify(pkg),/base64|evidence|proof/)
    await verifyOffline(merge(loadGuide(),pkg.sync),pkg)
    hashes.add(draft.hash)
  }
  assert.equal(hashes.size,3)
  const editions=(await get('/packages')).packages
  assert.equal(editions.length,3)
  put([...grants,{...file,media:media.map(p=>({...p,topoApproved:false}))}])
  assert.deepEqual((await get('/packages')).packages,[])
  for(const edition of editions)await get('/packages/'+edition.id,undefined,404)
})

test('owner can prepare, confirm and revoke a regional edition in the narrow web admin',
  {skip:!process.env.RF_PLAYWRIGHT},async t=>{
  const {base,owner,get}=await start(t)
  const {chromium}=createRequire(import.meta.url)(process.env.RF_PLAYWRIGHT)
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:390,height:844}})
  page.setDefaultTimeout(5000)
  page.on('dialog',d=>d.accept())
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  const click=name=>page.getByRole('button',{name}).click()
  await page.goto(base+'/admin/')
  await page.getByLabel('Jméno správce').fill('writer')
  await page.getByLabel('Heslo').fill(owner.password)
  await page.getByLabel('Jednorázový kód').fill(owner.newOtp())
  await click('Přihlásit se')
  await click('Offline balíčky')
  await page.getByRole('checkbox',{name:'T-A'}).check()
  const act=async title=>{
    await page.getByLabel('Důvod změny balíčku').fill('test')
    await click(title)
  }
  await act('Sestavit výběr')
  await page.getByText('Připraveno',{exact:true}).waitFor()
  assert.equal((await get('/packages')).packages.length,0)
  await act('Vydat výběr')
  await page.getByText('Vydáno',{exact:true}).waitFor()
  assert.equal((await get('/packages')).packages[0].name,'T-A')
  await act('Odvolat vydání')
  await page.getByText('Odvoláno',{exact:true}).waitFor()
  assert.equal((await get('/packages')).packages.length,0)
  assert.deepEqual(errors,[])
})
