import test from 'node:test'
import assert from 'node:assert/strict'
import {setup,item,seed} from './fixtures.mjs'

test('lite transfer omits photos but individual downloads include them',async t=>{
  const guide=structuredClone(seed)
  guide[2].photos=[{id:'one',author:'test',license:'test',rights:guide[2].rights,
    alt:'test',src:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4////fwAJ+wP9KobjigAAAABJRU5ErkJggg==',lines:[]}]
  const {client}=await setup(t,guide)
  const rock=guide.find(item=>item.photos?.length)
  const {items}=await client()('/sync?since=0&lite=1')
  const small=items.find(r=>r.id===rock.id).photos[0]
  assert.equal(small.src,undefined)
  assert.equal(small.bytes,Buffer.byteLength(rock.photos[0].src))
  assert.deepEqual(await client()('/items/'+rock.id),rock)
})

test('public snapshot, stable delta, invalid cursor and private static files',async t=>{
  const {client,base}=await setup(t)
  const {items,version}=await client()('/sync?since=0')
  assert.equal(items.length,seed.length)
  assert.ok(version>0)
  assert.deepEqual(await client()('/sync?since='+version),{version,items:[],deleted:[]})
  await client()('/sync?since=ABC',undefined,409)
  for(const path of ['/server/main.mjs','/.local/rockfield.sqlite','/admin/api.test.mjs','/docs/server.md']){
    assert.equal((await fetch(base+path)).status,404)
  }
})

test('default server starts empty and rejects unverified publication. Private proof stays private',async t=>{
  const {client,staff}=await setup(t,null)
  const a=(await staff('first')).call,b=(await staff('second')).call
  assert.deepEqual((await client()('/sync')).items,[])
  const entry=item('test','area',null,{revision:0,source:'test only'})
  await a('/drafts',{item:entry,reason:'x'},422)
  entry.demo=false
  await a('/drafts',{item:entry,reason:'x'},422)
  Object.assign(entry,{verified:true,proof:'private evidence',checkedAt:new Date().toISOString()})
  const {id}=await a('/drafts',{item:entry,reason:'x'})
  await a('/drafts/'+id+'/submit',{})
  await b('/drafts/'+id+'/approve',{})
  await b('/drafts/'+id+'/publish',{})
  assert.equal((await client()('/items/test')).proof,undefined)
})

test('default server never returns demo rows persisted in a test database',async t=>{
  const {dbPath}=await setup(t)
  const {createServer}=await import('./main.mjs')
  assert.throws(()=>createServer({dbPath}),/test/i)
})

test('archiving and restoring a route must not silently restore verified lines',async t=>{
  const guide=structuredClone(seed)
  guide[2].photos=[{id:'one',author:'test',license:'test',rights:guide[2].rights,
    alt:'test',src:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4////fwAJ+wP9KobjigAAAABJRU5ErkJggg==',
    lines:[{routeId:'R',points:[[0.1,0.2],[0.2,0.5]],verified:true}]}]
  const {client,staff}=await setup(t,guide)
  const a=(await staff('owner')).call
  await a('/archive',{id:'R',revision:1,reason:'x'})
  const updated=await client()('/sync?since=1')
  assert.deepEqual(updated.deleted,['R'])
  assert.deepEqual(updated.items[0].photos[0].lines,[])
  await client()('/items/R',undefined,404)
})

test('one approved draft cannot be used after revoking the reviewer',async t=>{
  const {staff}=await setup(t)
  const writer=await staff('owner')
  const reviewer=await staff('other','reviewer','A')
  const {id}=await writer.call('/drafts',{item:{...seed[3],length:17},reason:'edit'})
  await writer.call('/drafts/'+id+'/submit',{})
  await reviewer.call('/drafts/'+id+'/approve',{})
  await writer.call('/roles',{username:'other',role:'disabled',reason:'x',password:writer.password,otp:writer.newOtp()})
  await writer.call('/drafts/'+id+'/publish',{},403)
})

test('privileged sessions need one-use OTP, have scope and immediate role invalidation',async t=>{
  const {client,staff,user}=await setup(t)
  const manager=await staff('manager')
  const ed=await staff('writer','editor','A')
  await client()('/admin/login',{username:'writer',password:ed.password,otp:ed.otp},401)
  const state=await ed.call('/state')
  assert.deepEqual(state.items.map(x=>x.id).sort(),['A','K','R','S'])
  assert.deepEqual(state.users,[])
  await ed.call('/drafts',{item:seed[5],reason:'x'},403)
  await client(ed.token)('/journal',undefined,403)
  await client((await user('guest')).token)('/admin/state',undefined,403)
  await manager.call('/roles',{username:'writer',areaId:'A',role:'disabled',reason:'DEMO',password:manager.password,otp:manager.newOtp()})
  await ed.call('/state',undefined,401)
})

test('draft, independent review, explicit publication and incremental delta',async t=>{
  const {client,staff}=await setup(t)
  const owner=await staff('owner'), reviewer=await staff('reviewer','publisher','A')
  const {version}=await client()('/sync')
  const route=item('new','route','K',{revision:0,length:18})
  const {id}=await owner.call('/drafts',{item:route,reason:'demo'})
  const url='/drafts/'+id+'/'
  await owner.call(url+'submit',{})
  await owner.call(url+'approve',{},403)
  await reviewer.call(url+'approve',{})
  assert.equal((await client()('/sync')).version,version)
  await reviewer.call(url+'publish',{})
  const delta=await client()('/sync?since='+version)
  assert.equal(delta.items.length,1)
  assert.equal(delta.items[0].length,18)
  assert.equal(delta.items[0].protection,undefined)
  await reviewer.call('/archive',{id:'K',revision:1,reason:'expired'})
  assert.deepEqual((await client()('/sync?since='+delta.version)).deleted.sort(),['K','R','new'])
  assert.ok((await owner.call('/state')).audit.some(a=>a.action==='publish'))
})

test('stale version cannot overwrite a reviewed change or restore revoked rights',async t=>{
  const {staff}=await setup(t)
  const a=(await staff('editor','editor','A')).call
  const b=(await staff('owner')).call
  for(const length of [10,20]){
    const {id}=await a('/drafts',{item:{...seed[3],length},reason:'DEMO'})
    await a('/drafts/'+id+'/submit',{})
    await b('/drafts/'+id+'/approve',{})
  }
  const {drafts}=await b('/state')
  await b('/drafts/'+drafts[0].id+'/publish',{})
  await b('/drafts/'+drafts[1].id+'/publish',{},409)
  await a('/drafts',{item:seed[3],reason:'old'},409)
  await b('/archive',{id:'R',revision:2,reason:'revoke'})
  await a('/drafts',{item:{...seed[3],revision:2},reason:'old'},409)
})

test('import only selected valid items, atomic and idempotent',async t=>{
  const {staff}=await setup(t)
  const a=(await staff('boss')).call
  const items=['X1','X2'].map(id=>item(id,'route','K',{revision:0}))
  const batch={items,batchId:'I-09',reason:'DEMO',confirmed:true}
  await a('/import',{...batch,items:[items[0],{...items[1],length:-1}]},422)
  assert.equal((await a('/state')).drafts.length,0)
  const first=await a('/import',batch)
  assert.deepEqual(await a('/import',batch),first)
  assert.equal((await a('/state')).drafts.length,2)
  await a('/import',{...batch,items:items.slice(1)},409)
  for(const extra of [{lat:55},{parentId:'A'},{demo:false},{source:''},{secret:'unexpected'}]){
    await a('/drafts',{item:{...items[0],...extra},reason:'demo'},422)
  }
})
