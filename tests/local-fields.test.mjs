// SYNTHETIC ISOLATED TEST ONLY. No actual catalogue, users, sources or approvals.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setup,seed} from '../server/fixtures.mjs'
import {items,at,citation} from '../data-quality/tests/fixtures/synthetic.mjs'
import {checkCatalog} from '../data-quality/catalog.mjs'

const reason='test'
const globalDef={id:'global',kind:'route',type:'text',revision:1,label:'T-global',filter:true}
const local={...globalDef,id:'local',areaId:'A',label:'T-local'}
const save=definition=>({definition,revision:definition.revision-1,reason})
const attr=(definition,value,source=citation)=>({definition,value,source,checkedAt:at,verified:true})
const delegated=(owner,username,areaId,enabled=true)=>owner.call('/definitions/delegate',{
  username,areaId,enabled,reason,password:owner.password,otp:owner.newOtp()
})

test('delegated editor can manage only their active area and cannot create local scales or alter global settings',async t=>{
  const {staff}=await setup(t)
  const owner=await staff('owner'),manager=await staff('manager','editor','A')
  const outside=await staff('outside','reviewer','B'),moderator=await staff('moderator','moderator','A')
  const m=manager.call,o=owner.call
  await o('/definitions',save(globalDef))
  await m('/definitions',save(local),403)
  await m('/definitions/delegate',{username:'manager',areaId:'A',enabled:true,reason},403)
  await o('/definitions/delegate',{username:'manager',areaId:'A',enabled:true,reason},401)
  await o('/definitions/delegate',{username:'manager',areaId:'B',enabled:true,reason},403)
  await o('/definitions/delegate',{username:'moderator',areaId:'A',enabled:true,reason},403)
  await delegated(owner,'manager','A')
  await m('/definitions',save(local))
  assert.equal((await m('/state')).definitionManager,true)
  await m('/definitions',save({...local,id:'wrong',areaId:'B'}),403)
  await m('/definitions',save({...globalDef,revision:2}),403)
  await m('/definitions',save({...local,id:'global',revision:2}),403)
  await m('/definitions',{retire:true,id:'global',revision:1,reason},403)
  await m('/definitions',save({...local,id:'wrong',type:'scale',source:citation,choices:['A','B'],filter:false}),422)
  await o('/definitions',save({...local,id:'invalid',areaId:'S'}),422)
  await o('/definitions',save({...local,revision:2,areaId:'B'}),422)
  await m('/definitions',save({...local,label:'T-edit',revision:2}))
  await m('/definitions',save(local),409)
  assert.deepEqual((await outside.call('/state')).definitions,[globalDef])
  assert.deepEqual((await moderator.call('/state')).definitions,[])
  assert.deepEqual((await m('/state')).definitions.map(d=>d.id),['global','local'])
  await delegated(owner,'manager','A',false)
  const retire={retire:true,id:'local',revision:2,reason}
  await m('/definitions',retire,403)
  await delegated(owner,'manager','A')
  await o('/roles',{username:'manager',role:'reviewer',areaId:'A',reason,password:owner.password,otp:owner.newOtp()})
  await m('/state',undefined,401)
  assert.deepEqual((await o('/state')).definitionDelegates,[])
  await o('/definitions',retire)
  assert.equal((await o('/state')).audit.filter(r=>r.action==='definition:delegate').length,2)
})

test('API derives scope through the entire tree and rejects a different branch even for owner or import',async t=>{
  const {staff}=await setup(t)
  const a=(await staff('owner')).call
  const b=(await staff('other','editor','B')).call
  const wrong={...local,id:'wrong',areaId:'B'}
  for(const d of [globalDef,local,wrong])await a('/definitions',save(d))
  assert.deepEqual((await a('/definitions/for',{itemId:'R'})).definitions,[globalDef,local])
  await b('/definitions/for',{itemId:'R'},403)
  const item={...seed.find(i=>i.id==='R'),checkedAt:at,attributes:[attr(wrong,'T-value','DEMO')]}
  await a('/drafts',{item,reason},422)
  await a('/import',{items:[item],confirmed:true,reason,batchId:'batch'},422)
  await a('/drafts',{item:{...item,attributes:[attr(local,'T-value','DEMO')]},reason})
  await a('/archive',{id:'A',revision:1,reason})
  await a('/definitions/for',{itemId:'R'},403)
  await a('/definitions',save({...local,id:'extra'}),422)
})

test('D05 checks local scope for the exact ancestor and rejects conflicting field identities',()=>{
  const records=structuredClone(items)
  const def={...local,areaId:'a'}
  records[3].attributes=[attr(def,'T-value')]
  assert.doesNotThrow(()=>checkCatalog(records,at))
  records[3].attributes[0].definition={...def,areaId:'s'}
  assert.throws(()=>checkCatalog(records,at))
  records[3].attributes[0].definition=def
  records.push({...records[3],id:'other',attributes:[attr({...def,label:'T-other'},'T-value')]})
  assert.throws(()=>checkCatalog(records,at))
})
