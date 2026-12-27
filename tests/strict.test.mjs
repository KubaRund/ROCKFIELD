// Isolated policy tests with synthetic approvals, never shared with a running instance.
import test from 'node:test'
import assert from 'node:assert/strict'
import {writeFileSync, mkdtempSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setup} from '../server/fixtures.mjs'
import {items,grant} from '../data-quality/tests/fixtures/synthetic.mjs'
import {digest} from '../data-quality/catalog.mjs'

test('owner cannot bypass the independent registry via import, publish or subsequent sync',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'rf-policy-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const registry=join(dir,'private.json')
  const {client,staff}=await setup(t,undefined,{registry})
  const a=(await staff('writer')).call, b=(await staff('checker')).call
  const get=client()
  assert.equal((await a('/state')).restricted,true)
  await a('/import',{items:[]},403)
  await b('/export',{},403)
  const future=new Date(Date.now()+3600000).toISOString()
  const row={...items[0],expiresAt:future}
  const draft={...row,revision:0,proof:grant.evidence}
  await a('/drafts',{item:{...draft,photos:[{}]},reason:'test'},403)
  const {id}=await a('/drafts',{item:draft,reason:'test'})
  const prefix='/drafts/'+id+'/'
  await a(prefix+'submit',{})
  await b(prefix+'approve',{})
  await b(prefix+'publish',{},422)
  assert.deepEqual((await get('/sync')).items,[])
  const approval={...grant,id:row.id,reviewer:'checker',until:future,sha256:digest(row)}
  const put=g=>writeFileSync(registry,JSON.stringify([g]))
  put({...approval,reviewer:'writer'})
  await b(prefix+'publish',{},422)
  put({...approval,sha256:digest({...row,name:'different'})})
  await b(prefix+'publish',{},422)
  put(approval)
  await b(prefix+'publish',{})
  const sync=await get('/sync?since=0&lite=1')
  assert.deepEqual(sync.items,[row])
  assert.equal(sync.offline.manifest.use,'offline')
  assert.equal(sync.offline.manifest.syncHash,digest(sync.offline.sync))
  assert.deepEqual(sync.offline.sync.items,[row])
  const delta=await get('/sync?since='+sync.version+'&compact=1')
  assert.deepEqual(delta.items,[])
  assert.ok(!JSON.stringify(delta).includes(row.source))
  const {merge,verifyOffline}=await import('../mobile/offline.mjs')
  await verifyOffline(merge({items:[],version:0},sync),delta.offline)
  await assert.rejects(verifyOffline({...sync,items:[]},delta.offline))
  assert.ok(!JSON.stringify(sync).includes(grant.evidence))
  put({...approval,reviewer:'writer'})
  await get('/items/a',undefined,404)
  put({...approval,approved:false})
  await get('/items/a',undefined,404)
  const gone=await get('/sync?since='+sync.version)
  assert.deepEqual(gone.deleted,['a'])
  assert.deepEqual(gone.offline.sync.items,[])
  assert.deepEqual((await get('/sync')).items,[])
  assert.deepEqual((await get('/sync')).deleted,[])
})

test('mobile verifies offline package before storage, rejects altered fields and wrong version',async()=>{
  const {buildPackage}=await import('../data-quality/sync.mjs')
  const {verifyOffline}=await import('../mobile/offline.mjs')
  const snapshot={version:2,items:[{...items[0],expiresAt:new Date(Date.now()+3600000).toISOString()}]}
  const approval={...grant,id:'a',until:snapshot.items[0].expiresAt,sha256:digest(snapshot.items[0])}
  const pkg=buildPackage({version:0,items:[]},snapshot,[approval],{at:new Date().toISOString(),use:'offline'})
  assert.equal(typeof verifyOffline,'function')
  await verifyOffline(snapshot,pkg)
  await assert.rejects(verifyOffline({...snapshot,version:3},pkg))
  pkg.sync.items[0].name='changed'
  await assert.rejects(verifyOffline(snapshot,pkg))
})
