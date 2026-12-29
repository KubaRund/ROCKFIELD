// Isolated synthetic fixtures for automated tests only, never included in the live catalogue.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setup} from './fixtures.mjs'
import {openDB} from './db.mjs'
import {workspace,verifyWorkspaceDraft} from './workspace.mjs'

const reason='Soukromá zkouška'
const sample=(kind,id,parentId=null)=>({
  id,kind,name:id,parentId,revision:0,source:'Testovací citace',verified:true,demo:false,
  proof:'Testovací doklad',checkedAt:'2020-03-01T10:00:00Z',expiresAt:'2099-01-01T00:00:00Z',
  rights:{online:true,offline:false,print:false,share:false}
})
const A=sample('area','A'),S=sample('sector','S','A'),R=sample('rock','R','S'),C=sample('route','C','R')
const save=(call,item,version=0,status=200)=>call('/workspace',{item,version,reason},status)
const remove=(call,id,version,status=200)=>call('/workspace/remove',{id,version,reason},status)
const rows=async call=>(await call('/workspace')).items
const row=async (call,id)=>(await rows(call)).find(r=>r.item.id===id)
async function publish(write,review,item){
  const {id}=await write('/drafts',{item,reason})
  await write('/drafts/'+id+'/submit',{})
  await review('/drafts/'+id+'/approve',{})
  await review('/drafts/'+id+'/publish',{})
}

test('entire hierarchy stays private to an owner without any release or external registry',async t=>{
  const {client,staff,user}=await setup(t,null,{registry:null})
  const owner=(await staff('owner')).call, other=(await staff('another')).call
  const writer=(await staff('writer','editor','A')).call
  await client()('/admin/workspace',undefined,401)
  await client((await user('guest')).token)('/admin/workspace',undefined,403)
  await writer('/workspace',undefined,403)
  await save(writer,A,0,403)
  assert.deepEqual(await rows(owner),[])
  const before=await client()('/sync')
  for(const item of [A,S,R,C])await save(owner,item)
  assert.equal((await rows(owner)).length,4)
  assert.deepEqual(await rows(other),[])
  assert.deepEqual((await owner('/state')).items,[])
  assert.deepEqual((await owner('/state')).drafts,[])
  const after=await client()('/sync')
  // The offline manifest timestamp changes even when the public data is identical.
  delete before.offline.manifest.generatedAt
  delete after.offline.manifest.generatedAt
  assert.deepEqual(after,before)
  await client()('/items/C',undefined,404)
  const c=await row(owner,C.id)
  assert.equal(c.baseRevision,0)
  assert.ok(Number.isFinite(Date.parse(c.updatedAt)))
  await save(owner,{...C,length:18},c.version)
  await save(owner,{...C,length:21},c.version,409)
  assert.equal((await row(owner,C.id)).item.length,18)
  await remove(other,'C',c.version,404)
  await save(other,S,0,422)
  await remove(owner,'R',(await row(owner,'R')).version,409)
  await remove(owner,'C',c.version,409)
  await remove(owner,'C',(await row(owner,'C')).version)
  await save(owner,C)
  assert.notEqual((await row(owner,'C')).version,c.version)
  const audit=(await owner('/state')).audit.filter(v=>v.action.startsWith('workspace:'))
  assert.equal(audit.length,7)
  assert.ok(!JSON.stringify(audit).includes(C.proof))
  assert.ok(!JSON.stringify(audit).includes(reason))

  // No workspace operation or normal editor approval substitutes for the registry.
  const {id}=await owner('/drafts',{item:A,reason,workspaceVersion:(await row(owner,A.id)).version})
  await owner('/drafts/'+id+'/submit',{})
  await other('/drafts/'+id+'/approve',{})
  await other('/drafts/'+id+'/publish',{},422)
  const blocked=await owner('/state')
  assert.deepEqual(blocked.items,[])
  assert.equal(blocked.drafts.find(d=>d.id===id).status,'approved')
  assert.equal((await row(owner,A.id)).published,false)
  assert.deepEqual((await client()('/sync')).items,[])
})

test('verified text only, valid parent types and revisions, no silent role escalation',async t=>{
  const {staff}=await setup(t,[])
  const write=(await staff('owner')).call
  for(const change of [{verified:false},{demo:true},{proof:''},{source:'DEMO'},{proof:'fixture'},{checkedAt:null},
      {photos:[{src:'not media'}]},{length:-1},{name:''},{parentId:'A'}]){
    await save(write,{...A,...change},0,422)
  }
  await save(write,A)
  await save(write,R,0,422)
  await save(write,S)
  await save(write,R)
  await save(write,{...R,lat:0},(await row(write,'R')).version,422)
  await save(write,{...R,kind:'area',parentId:null},(await row(write,'R')).version,422)
  await save(write,{...R,revision:3},(await row(write,'R')).version,409)
  assert.deepEqual((await row(write,'R')).item,R)
})

test('releasing each parent permits clean removal, concurrent changes and archives invalidate old copies',async t=>{
  const {staff,client}=await setup(t,[])
  const write=(await staff('author')).call,review=(await staff('review')).call
  for(const item of [A,S,R,C])await save(write,item)
  for(const item of [A,S,R,C]){
    const saved=await row(write,item.id)
    await publish(write,review,saved.item)
    assert.equal((await row(write,item.id)).published,true)
    await remove(write,item.id,saved.version)
  }
  const route=(await client()('/sync')).items.find(v=>v.id===C.id)
  assert.equal(route.revision,1)
  await save(write,{...C,revision:1,length:18})
  const saved=await row(write,C.id)
  await publish(review,write,{...C,revision:1,length:24})
  assert.equal((await row(write,C.id)).stale,true)
  await write('/drafts',{item:saved.item,workspaceVersion:saved.version,reason},409)
  await save(write,{...saved.item,revision:2},saved.version,409)
  await remove(write,C.id,saved.version)
  await save(write,{...C,revision:2,length:19})
  await review('/archive',{id:C.id,revision:2,reason})
  assert.equal((await row(write,C.id)).stale,true)
  await save(write,{...C,revision:2},(await row(write,C.id)).version,409)
  assert.equal((await client()('/sync')).items.length,3)
})

test('explicit, versioned reconciliation keeps the private branch after a later publication',async t=>{
  const {staff,client}=await setup(t,[])
  const write=(await staff('author')).call,other=(await staff('review')).call
  for(const item of [A,S,R,C])await save(write,item)
  const initial=await rows(write)
  const version=initial[0].version
  const request={id:A.id,version,reason,reconcileRevision:2}
  await publish(write,other,A)
  await publish(other,write,{...A,revision:1,name:'A2'})
  const changed=await rows(write)
  assert.ok(changed.every(r=>r.stale))
  assert.equal(changed[0].reconcileRevision,2)
  assert.ok(changed.slice(1).every(r=>!r.reconcileRevision))
  await remove(write,A.id,version,409)
  await write('/workspace/remove',{...request,version:version+1},409)
  await other('/workspace/remove',request,404)
  await publish(other,write,{...A,revision:2,name:'A3'})
  await write('/workspace/remove',request,409)
  assert.equal((await row(write,A.id)).reconcileRevision,3)
  const before=await client()('/sync')
  await write('/workspace/remove',{...request,reconcileRevision:3})
  assert.deepEqual(await rows(write),initial.slice(1))
  assert.deepEqual(await client()('/sync'),before)
  for(const {item,version} of initial.slice(1))
    await save(write,{...item,description:'Test'},version)
  assert.equal((await rows(write)).length,3)
  assert.ok((await write('/state')).audit.some(a=>a.action==='workspace:reconcile'))
})

test('reconciliation cannot guess a collision, revive an archive or change parentage',async t=>{
  const {staff}=await setup(t,[])
  const write=(await staff('author')).call,other=(await staff('review')).call
  const blocked=async(id,reconcileRevision)=>{
    const saved=await row(write,id)
    assert.ok(saved.stale)
    assert.equal(saved.reconcileRevision,undefined)
    await write('/workspace/remove',{id,version:saved.version,reason,reconcileRevision},409)
    assert.deepEqual(await row(write,id),saved)
  }
  for(const item of [A,S])await save(write,item)
  await publish(other,write,{...A,name:'Unrelated'})
  await publish(other,write,{...A,revision:1,name:'Unrelated 2'})
  await blocked('A',2)
  await remove(write,S.id,(await row(write,S.id)).version)
  await remove(write,A.id,(await row(write,A.id)).version)
  for(const item of [S,{...S,id:'S2'},R])await publish(write,other,item)
  await save(write,{...R,revision:1,description:'Test'})
  await save(write,C)
  await publish(other,write,{...R,revision:1,parentId:'S2'})
  await blocked('R',2)
  await other('/archive',{id:R.id,revision:2,reason})
  await blocked('R',3)
  assert.deepEqual((await row(write,C.id)).item,C)
})

test('a later child collision invalidates the comparison even through a published-only sector',async t=>{
  const {staff}=await setup(t,[])
  const write=(await staff('author')).call,other=(await staff('review')).call
  for(const item of [A,S])await publish(write,other,item)
  const {version}=await save(write,{...A,revision:1,description:'Test'})
  await save(write,R)
  await save(write,C)
  await publish(other,write,{...A,revision:1,name:'A2'})
  const {reconcileRevision}=await row(write,A.id)
  assert.equal(reconcileRevision,2)
  await remove(write,A.id,version,409)
  await publish(other,write,{...R,name:'Unrelated'})
  const before=await rows(write)
  assert.equal((await row(write,A.id)).reconcileRevision,undefined)
  await write('/workspace/remove',{id:A.id,version,reconcileRevision,reason},409)
  assert.deepEqual(await rows(write),before)
})

test('attached media remains live-only and cannot be changed through private text edits',async t=>{
  const {staff,dbPath}=await setup(t,[])
  const a=(await staff('writer')).call,b=(await staff('checker')).call
  for(const item of [A,S,R])await publish(a,b,item)
  const db=openDB(dbPath)
  try {
    // Opaque test marker. The workspace must not decode, store or return media.
    const live={...R,revision:1,photos:[{src:'private-media-marker'}]}
    db.run('UPDATE items SET data=? WHERE id=?',JSON.stringify(live),R.id)
    await save(a,{...live,width:12})
    const saved=await row(a,R.id)
    assert.equal(saved.hasMedia,true)
    assert.ok(!Object.hasOwn(saved.item,'photos'))
    assert.ok(!JSON.stringify(db.all('SELECT * FROM owner_workspace')).includes('private-media-marker'))
    await save(a,{...live,photos:[{src:'different'}]},saved.version,422)
    await save(a,{...live,photos:[]},saved.version,422)
    const who={username:'writer',role:'owner'}
    const verify=item=>verifyWorkspaceDraft(db,who,{item,workspaceVersion:saved.version,reason})
    assert.throws(()=>verify(saved.item),{status:422})
    assert.throws(()=>verify({...saved.item,photos:[]}),{status:422})
    assert.throws(()=>verify({...saved.item,photos:[{src:'different'}]}),{status:422})
    assert.doesNotThrow(()=>verify({...saved.item,photos:live.photos}))
    await a('/drafts',{item:saved.item,workspaceVersion:saved.version,reason},422)
    await a('/drafts',{item:{...saved.item,photos:[]},workspaceVersion:saved.version,reason},422)
    await save(a,{...saved.item,width:15},saved.version)
    assert.deepEqual(JSON.parse(db.one('SELECT data FROM items WHERE id=?',R.id).data),live)
  } finally {db.close()}
})

test('workspace change and audit roll back together on transaction failure',async t=>{
  const {staff,dbPath}=await setup(t,[])
  const owner=(await staff('owner')).call
  const saved=await save(owner,A)
  const db=openDB(dbPath)
  try{
    const who={username:'owner',role:'owner'}
    const before=db.all('SELECT * FROM events')
    assert.throws(()=>db.tx(()=>{
      workspace(db,who,'POST','/workspace',{item:{...A,name:'A2'},version:saved.version,reason})
      workspace(db,who,'POST','/workspace',{item:S,version:0,reason})
      throw new Error('abort')
    }),/abort/)
    assert.deepEqual(db.all('SELECT * FROM events'),before)
    const remaining=await rows(owner)
    assert.equal(remaining.length,1)
    assert.deepEqual(remaining[0].item,A)
    assert.equal(remaining[0].version,saved.version)
  }finally{db.close()}
})

test('pending changes can only promote an exact private snapshot after all parents are published',async t=>{
  const {staff}=await setup(t,[])
  const write=(await staff('author')).call,review=(await staff('review')).call
  const editor=(await staff('editor','editor','A')).call
  const promote=(call,item,workspaceVersion,status)=>call('/drafts',{item,workspaceVersion,reason},status)
  const {expiresAt,...undated}=A
  const first=await save(write,undated)
  await promote(write,undated,first.version,422)
  const area=await save(write,A,first.version)
  const sector=await save(write,S)
  await promote(write,S,sector.version,409)
  await promote(write,A,first.version,409)
  await promote(write,{...A,name:'A2'},area.version,409)
  await promote(write,{...A,photos:[{}]},area.version,422)
  await promote(review,A,area.version,409)
  await promote(editor,A,area.version,403)
  assert.deepEqual((await write('/state')).drafts,[])
  const {id}=await promote(write,A,area.version,200)
  assert.equal((await row(write,A.id)).draftId,id)
  await write('/drafts/'+id+'/submit',{})
  assert.equal((await promote(write,A,area.version,200)).id,id)
  assert.equal((await row(write,A.id)).draftId,id)
  await review('/drafts/'+id+'/approve',{})
  assert.equal((await promote(write,A,area.version,200)).id,id)
  assert.equal((await row(write,A.id)).draftId,id)
  assert.equal((await write('/state')).drafts.length,1)
  await review('/drafts/'+id+'/publish',{})
  assert.ok(!Object.hasOwn(await row(write,A.id),'draftId'))
  await promote(write,A,area.version,409)
  await promote(write,S,sector.version,200)
  await remove(write,'A',area.version)
  await publish(write,review,S)
  await remove(write,'S',sector.version)
  const rock=await save(write,R)
  const changed=await save(write,{...A,name:'A2',revision:1})
  await promote(write,R,rock.version,409)
  await remove(write,'A',changed.version)
  await promote(write,R,rock.version,200)
})

test('parallel promotion retries reuse only this owner and version until return or deletion',async t=>{
  const {staff}=await setup(t,[])
  const write=(await staff('author')).call,other=(await staff('other')).call
  const first=await save(write,A),second=await save(other,A)
  const promote=(call,version)=>call('/drafts',{item:A,workspaceVersion:version,reason})
  const separate=await write('/drafts',{item:A,reason})
  assert.ok(!Object.hasOwn(await row(write,A.id),'draftId'))
  const [a,b]=await Promise.all([promote(write,first.version),promote(write,first.version)])
  assert.deepEqual(a,b)
  assert.notEqual(a.id,separate.id)
  assert.equal((await row(write,A.id)).draftId,a.id)
  assert.ok(!Object.hasOwn(await row(other,A.id),'draftId'))
  assert.equal((await write('/state')).audit.filter(e=>e.action==='draft').length,2)
  await other('/drafts',{item:A,reason,workspaceVersion:first.version},409)
  await write('/drafts',{item:{...A,name:'A2'},reason,workspaceVersion:first.version},409)
  await write('/drafts',{item:{...A,photos:[{}]},reason,workspaceVersion:first.version},422)
  await write('/drafts',{item:A,reason:'',workspaceVersion:first.version},422)
  const own=await promote(other,second.version)
  assert.notEqual(own.id,a.id)
  assert.equal((await row(other,A.id)).draftId,own.id)

  await write('/drafts/'+a.id+'/submit',{})
  await other('/drafts/'+a.id+'/return',{reason})
  assert.ok(!Object.hasOwn(await row(write,A.id),'draftId'))
  const retry=await promote(write,first.version)
  assert.notEqual(retry.id,a.id)
  await write('/drafts/'+retry.id,undefined,200,'DELETE')
  assert.ok(!Object.hasOwn(await row(write,A.id),'draftId'))
  const replacement=await promote(write,first.version)
  assert.notEqual(replacement.id,retry.id)
  const next=await save(write,A,first.version)
  assert.ok(!Object.hasOwn(await row(write,A.id),'draftId'))
  await write('/drafts',{item:A,reason,workspaceVersion:first.version},409)
  const newer=await promote(write,next.version)
  assert.notEqual(newer.id,replacement.id)
  assert.equal((await row(write,A.id)).draftId,newer.id)
  assert.equal((await row(other,A.id)).draftId,own.id)
})
