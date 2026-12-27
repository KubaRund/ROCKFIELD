// Synthetic geometry for isolated automated tests. No map assets are bundled.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mapService,decodeElevation} from '../server/maps.mjs'
import {project,unproject,terrainMesh,validLayer} from '../mobile/relief.mjs'

const center={lat:50,lon:15}
const options={...center,span:3200,terrain:true}
test('only explicit small Czech extents and fixed upstream work, errors have no fallback',async()=>{
  let calls=0
  const get=mapService(async url=>{
    calls++
    assert.equal(new URL(url).hostname,'ags.cuzk.gov.cz')
    return new Response('unavailable',{status:503})
  })
  for(const payload of [{},{...options,lat:null},{...options,lon:0},{...options,span:99999},
      {...options,terrain:'false'},{...options,url:'external'}])
    await assert.rejects(get(payload),{status:422})
  assert.equal(calls,0)
  await assert.rejects(get(options),{status:502})
  assert.equal(calls,1)
  await assert.rejects(get(options),{status:429})
  assert.throws(()=>decodeElevation(Buffer.alloc(1024)))
})
test('projection has a reversible center and north points up',()=>{
  const [x,y]=project(center)
  const {lat,lon}=unproject(x,y)
  assert.ok(Math.abs(lat-center.lat)<1e-8 && Math.abs(lon-center.lon)<1e-8)
  assert.ok(project({...center,lat:50.1})[1]>y)
})
test('terrain uses measured values only and responds to camera angle',()=>{
  const heights=Array.from({length:1089},(_,i)=>200+i/20)
  const mesh=terrainMesh(options,heights,0,45)
  assert.equal(mesh.length,2048)
  assert.notDeepEqual(mesh,terrainMesh(options,heights,90,45))
  for(const bad of [null,NaN,-9999,Infinity,'0',99999]){
    const broken=[...heights];broken[35]=bad
    assert.throws(()=>terrainMesh(options,broken,0,45))
  }
  assert.throws(()=>terrainMesh(options,[],0,45))
  assert.equal(validLayer({...options,heights,image:'data:image/svg+xml,bad'}),false)
})
