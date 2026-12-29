// Isolated synthetic metadata, no real location or uploaded content.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {verifyRegion,regionalView,checkCache} from '../mobile/offline.mjs'
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex')
const until=new Date(Date.now()+3600000).toISOString()
const verified={source:'test',demo:false,verified:true,checkedAt:'2025-01-01T00:00:00Z',revision:1,expiresAt:until,
  rights:{online:true,offline:true}}
const items=[['a','area',null],['s','sector','a'],['r','rock','s'],['c','route','r'],['b','area',null]]
 .map(([id,kind,parentId])=>({...verified,id,name:id,kind,parentId}))
const photo={id:'p',alt:'TEST',author:'TEST',source:'TEST',license:'TEST',bytes:5,sha256:'f'.repeat(64),
  verified:true,rights:{online:true,offline:true},lines:[{routeId:'c',verified:true}]}
const guide={version:2,online:true,packs:{},items:items.map(x=>({...x,photos:x.id==='r'?[photo]:[]}))}
function edition(rows,media=false,topo=false){
  const sync={version:2,items:rows,deleted:[]}
  const manifest={schema:1,use:'offline',baseVersion:0,generatedAt:new Date().toISOString(),reviewAt:until,
    targetHash:hash({version:2,items:rows.toSorted((a,b)=>a.id<b.id?-1:1)}),syncHash:hash(sync)}
  return [{id:'b50f5837-f567-4938-872c-b5c202f68a00',areaIds:['a'],version:2,withMedia:media,
    withTopo:topo,count:4,hash:manifest.targetHash,reviewAt:until},{manifest,sync}]
}
test('region is an exact licensed projection, separate from the complete online guide',async()=>{
  const text=items.slice(0,4)
  const [region,pkg]=edition(text)
  await verifyRegion(guide,region,pkg)
  assert.equal(regionalView({...guide,region}).items.length,5)
  const local=regionalView({...guide,online:false,region})
  assert.equal(local.items.length,4)
  assert.deepEqual(local.items[2].photos,[])
  const image=text.map(r=>r.id==='r'?{...r,photos:[{...photo,lines:[]}]}:r)
  await verifyRegion(guide,...edition(image,true))
  const topo=text.map(r=>r.id==='r'?{...r,photos:[photo]}:r)
  await verifyRegion(guide,...edition(topo,true,true))
  await assert.rejects(verifyRegion(guide,...edition(topo,true,false)))
  await assert.rejects(verifyRegion(guide,...edition(topo)))
  await assert.rejects(verifyRegion(guide,...edition([...text.slice(0,3),items[4]])))
  await assert.rejects(verifyRegion(guide,...edition(text.map(x=>({...x,name:'different'})))))
  await assert.rejects(verifyRegion(guide,{...region,version:1},pkg))
  await assert.rejects(verifyRegion(guide,{...region,hash:'invalid'},pkg))
  await assert.rejects(verifyRegion({...guide,withdrawn:true},region,pkg))
  const cached={...guide,region:{...region,integrity:{manifest:pkg.manifest,
    order:text.map(row=>[row.id,false])},owned:[]}}
  await checkCache(cached)
  await assert.rejects(checkCache({...cached,region:{...cached.region,areaIds:['b']}}))
})

test('a broken region can be left explicitly only after separate full verification',async()=>{
  const {restoreCache}=await import('../mobile/offline.mjs')
  const [region,pkg]=edition(items.slice(0,4))
  const [,integrity]=edition(guide.items,true,true)
  const broken={...guide,region:{...region,integrity:pkg,areaIds:['b']},integrity}
  const safe=await restoreCache(broken)
  assert.equal(safe.regionBlocked,true)
  assert.equal(regionalView(safe).items.length,0)
  assert.equal(regionalView({...safe,regionBlocked:false}).items.length,5)
  await assert.rejects(restoreCache({...broken,items:broken.items.slice(1)}))
  await assert.rejects(restoreCache({...broken,integrity:undefined}))
})
