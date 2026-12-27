// SYNTHETIC ISOLATED TEST ONLY. No actual catalogue, approval or private records.
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createRequire} from 'node:module'
import {setup} from './fixtures.mjs'
import {items,grant} from '../data-quality/tests/fixtures/synthetic.mjs'
import {digest} from '../data-quality/catalog.mjs'
import {merge,permitted,restoreCache,verifyOffline,regionalView,loadGuide} from '../mobile/offline.mjs'

const until=new Date(Date.now()+3600000).toISOString()
const source=items.map(({restrictions,visibility,...row})=>({...row,revision:0,expiresAt:until,proof:grant.evidence}))
source.push({...source[3],id:'d',name:'T-D'},{...source[3],id:'e',name:'T-E',length:7},
  {...source[3],id:'f',name:'T-F'},{...source[1],id:'s2',name:'T-S2'},
  {...source[2],id:'r2',name:'T-R2'},{...source[0],id:'a2',name:'T-A2'})
function approval({proof,...row}){
  return {...grant,reviewer:'checker',until,id:row.id,rights:row.rights,
    scope:row.kind==='area'?row.id:'a',sha256:digest({...row,revision:row.revision+1})}
}

async function start(t){
  const dir=mkdtempSync(join(tmpdir(),'rf-merge-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const registry=join(dir,'private.json'),mergeRegistry=join(dir,'proof.json')
  const {client,staff,base}=await setup(t,undefined,{registry,mergeRegistry})
  const get=client()
  const writer=await staff('writer'),checker=await staff('checker')
  const a=writer.call,b=checker.call
  async function publish(item){
    const {id}=await a('/drafts',{item,reason:'test'})
    await a('/drafts/'+id+'/submit',{})
    await b('/drafts/'+id+'/approve',{})
    await b('/drafts/'+id+'/publish',{})
  }
  const grants=source.map(approval)
  const put=g=>writeFileSync(registry,JSON.stringify(g))
  const permit=g=>writeFileSync(mergeRegistry,JSON.stringify(g))
  put(grants)
  for(const item of source)await publish(item)
  const version=(await get('/sync')).version
  const compare=(source='d',target='c',status=200)=>a('/merges',{action:'preview',version,source,target},status)
  const propose=async(preview,status=200)=>{
    const {fingerprint,source,target}=preview||await compare()
    return a('/merges',{action:'submit',version,source,target,fingerprint,reason:'test'},status)
  }
  const decide=(row,action='approve',call=b,status=200)=>call('/merges',{version,id:row.id,
    revision:row.revision,fingerprint:row.fingerprint,reason:'test',action},status)
  const proof=({id,source,target,fingerprint},offline=true)=>({id,source,target,version,fingerprint,
    reviewer:'checker',approved:true,authentic:true,checkedAt:new Date().toISOString(),until,
    evidence:'private-merge-evidence',offline})
  return {base,writer,checker,get,a,b,staff,put,grants,publish,version,compare,propose,decide,permit,proof}
}

test('two owners and an exact external proof join IDs without changing a row, collection or route link, then undo',async t=>{
  const {get,a,b,version,compare,propose,decide,permit,proof}=await start(t)
  const selection={id:0,revision:0,version,selection:{ids:['d']}}
  const {hash}=await a('/collections',{...selection,action:'preview'})
  await a('/collections',{...selection,action:'publish',hash,reason:'test'})
  const before=await get('/items/d')
  const preview=await compare()
  assert.equal(preview.impact.collections,1)
  assert.deepEqual(preview.conflicts,[])
  assert.equal(preview.fields.find(x=>x.key==='name').left,'T-D')
  assert.equal(preview.fields.find(x=>x.key==='name').right,'T-C')
  const row=await propose(preview)
  assert.equal(row.status,'pending')
  assert.equal((await get('/sync')).merges,undefined)
  await decide(row,'approve',a,403)
  await decide(row,'approve',b,422)
  permit([proof(row)])
  const active=await decide(row)
  assert.equal(active.status,'active')
  const delta=await get('/sync?since='+version+'&compact=1')
  assert.deepEqual(delta.items,[])
  assert.deepEqual(delta.deleted,[])
  assert.deepEqual(delta.merges,[{source:'d',target:'c',sourceRevision:1,targetRevision:1,until}])
  assert.deepEqual(delta.offline.merges.items,delta.merges)
  assert.doesNotMatch(JSON.stringify(delta),/private-merge|writer|checker|fingerprint/)
  assert.deepEqual(await get('/items/d'),before)
  assert.deepEqual((await get('/collections')).collections[0].ids,['d'])
  await decide(row,'revoke',a,409)
  await decide(active,'revoke',a)
  assert.equal((await get('/sync?since='+version)).merges,undefined)
  assert.deepEqual(await get('/items/d'),before)
  assert.deepEqual((await a('/state')).audit.filter(x=>x.action.startsWith('merge:')).map(x=>x.action),
    ['merge:revoke','merge:approve','merge:submit'])
})

test('incompatible safety fields, parent/type mismatches, chains, reversed links and stale confirmations fail',async t=>{
  const {a,b,staff,version,compare,propose,decide,permit,proof}=await start(t)
  const editor=(await staff('editor','editor','a')).call
  await editor('/merges',undefined,403)
  await editor('/merges',{action:'preview',version,source:'d',target:'c'},403)
  for(const pair of [['d','d'],['d','s'],['d','missing']])await compare(...pair,422)
  const conflict=await compare('e','c')
  assert.ok(conflict.conflicts.includes('length'))
  await propose(conflict,422)
  const preview=await compare()
  await propose({...preview,fingerprint:'changed'},409)
  const pending=await propose(preview)
  await propose(preview,409)
  permit([proof(pending)])
  await decide({...pending,fingerprint:'changed'},'approve',b,409)
  await decide(pending,'approve',editor,403)
  const active=await decide(pending)
  await propose(await compare('c','d'),409)
  await propose(await compare('f','d'),409)
  await propose(await compare('c','f'),409)
  await decide(active,'revoke',editor,403)
  await decide(active,'revoke',a)
  const again=await propose(preview)
  await decide(again,'approve',b,422)
  await decide(again,'reject',b)
  await decide(again,'approve',b,409)
})

test('proof, ancestor grants, expiry and edition are checked again even for zero-row deltas',async t=>{
  const {get,a,b,version,propose,decide,permit,proof,put,grants}=await start(t)
  const row=await propose()
  const evidence=proof(row,false)
  for(const patch of [{fingerprint:'bad'},{approved:false},{authentic:false},{reviewer:'writer'},
    {source:'f'},{evidence:''},{until:'2001-01-01T00:00:00Z'},{checkedAt:until}]){
    permit([{...evidence,...patch}])
    await decide(row,'approve',b,422)
  }
  permit([evidence])
  const active=await decide(row)
  const sync=()=>get('/sync?since='+version)
  assert.equal((await sync()).merges.length,1)
  assert.equal((await sync()).offline.merges,undefined)
  permit([{...evidence,evidence:'replacement'}])
  assert.equal((await sync()).merges,undefined)
  permit([evidence])
  put([{...grants[0],sourceVersion:'v2'},...grants.slice(1)])
  assert.equal((await sync()).merges,undefined)
  put([])
  assert.equal((await sync()).withdrawn,true)
  put(grants)
  await a('/packages',{action:'pause',version,reason:'test'})
  await a('/packages',{action:'resume',version:version+1,reason:'test'})
  assert.equal((await sync()).merges,undefined)
  put([])
  permit([])
  await a('/merges',{action:'revoke',version:version+2,id:active.id,
    revision:active.revision,fingerprint:active.fingerprint,reason:'test'})
})

test('parent records can be linked without moving children or changing the published tree',async t=>{
  const {get,compare,propose,decide,permit,proof}=await start(t)
  const before=(await get('/sync')).items
  const approvals=[]
  for(const [from,to] of [['a2','a'],['s2','s'],['r2','r']]){
    const preview=await compare(from,to)
    assert.ok(preview.impact.descendants>=4)
    const row=await propose(preview)
    approvals.push(proof(row))
    permit(approvals)
    await decide(row)
  }
  const sync=await get('/sync')
  assert.equal(sync.merges.length,3)
  assert.deepEqual(sync.items,before)
})

test('offline links are hash-bound, obey expiry and scope, and disappear after a zero-row withdrawal',async t=>{
  const {get,version,propose,decide,permit,proof}=await start(t)
  const row=await propose()
  permit([proof(row)])
  await decide(row)
  const full=await get('/sync?lite=1&compact=1')
  const phone=merge(loadGuide(),full)
  assert.deepEqual(phone.merges,full.merges)
  await verifyOffline(phone,full.offline)
  const cache=permitted({...phone,integrity:full.offline})
  const loaded=await restoreCache(cache)
  assert.deepEqual(loaded.merges,full.merges)
  assert.equal(regionalView({...loaded,region:{areaIds:['a2'],version}}).merges?.length||0,0)
  const damaged=structuredClone(cache)
  damaged.integrity.merges.items[0].target='f'
  await assert.rejects(restoreCache(damaged))
  const expired=structuredClone(cache)
  const links=expired.integrity.merges
  links.items[0].until='2000-01-01T00:00:00Z'
  links.hash=digest({targetHash:expired.integrity.manifest.targetHash,items:links.items})
  assert.equal((await restoreCache(expired)).merges?.length||0,0)
  for(const patch of [{sourceRevision:2},{target:'s'},{source:'c'},{source:'bogus'}]){
    const corrupt=structuredClone(full)
    Object.assign(corrupt.merges[0],patch)
    assert.throws(()=>merge(loadGuide(),corrupt))
  }
  permit([])
  const fresh=merge(phone,await get('/sync?since='+version+'&lite=1&compact=1'))
  assert.equal(fresh.items.length,phone.items.length)
  assert.equal(fresh.merges?.length||0,0)
})

test('online-only merge evidence never reaches the permitted offline copy',async t=>{
  const {get,propose,decide,permit,proof}=await start(t)
  const row=await propose()
  permit([proof(row,false)])
  await decide(row)
  const delta=await get('/sync?lite=1&compact=1')
  const phone=merge(loadGuide(),delta)
  assert.equal(phone.merges?.length,1)
  const copy=permitted({...phone,integrity:delta.offline})
  assert.ok(!JSON.stringify(copy).includes('sourceRevision'))
})
