import test from 'node:test'
import assert from 'node:assert/strict'


const store=new Map()
globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}
// SYNTHETIC automated test inputs, never served or packaged.
const data = [['a0','area',null],['s0','sector','a0'],['r0','rock','s0',.02,-.02],['r1','rock','s0',.022,-.014],['c00','route','r0']].map(([id,kind,parentId,lat,lon])=>({id,kind,parentId,lat,lon,visibility:'exact',revision:1,source:'TEST',name:id,rights:{online:true,offline:true},demo:false,verified:true,checkedAt:'2026-01-01T00:00:00Z'}))
const offline=await import('../mobile/offline.mjs').catch(e=>{if(e.code!=='ERR_MODULE_NOT_FOUND')throw e;return {}})
const transport=await import('../mobile/transport.mjs').catch(e=>{if(e.code!=='ERR_MODULE_NOT_FOUND')throw e;return {}})
test('only loopback HTTP or trusted HTTPS server, no userinfo or query',()=>{
  assert.equal(transport.normalizeUrl?.('http://127.0.0.1:8787/'),'http://127.0.0.1:8787')
  for(const s of ['http://example.org','https://foo@server.org','https://example.org/?x','file:///','https://demo.com/admin']) assert.throws(()=>transport.normalizeUrl(s))
})
test('no permission prompt until opted in',async()=>{
  assert.equal(await offline.autoDownload?.({items:data}),false)
})
test('radius excludes hidden or missing locations and selects only nearby rocks',()=>{
  const here={lat:.02,lon:-.02}
  assert.deepEqual(offline.nearby?.([...data,{...data.find(x=>x.id==='r0'),visibility:'hidden',id:'secret'}],here,1),['r0','r1'])
  assert.deepEqual(offline.nearby(data,here,.1),['r0'])
})
test('apply a complete version or reject it; deletion, rights and stale handling',()=>{
  const g=offline.merge?.({items:[],version:0},{items:data,version:1,deleted:[]})
  assert.equal(g?.items.length,data.length)
  const r=data.find(x=>x.id==='r0')
  const changed=offline.merge(g,{items:[{...r,name:'Nové',revision:2}],version:2,deleted:['c00']})
  assert.equal(changed.items.find(x=>x.id==='r0').name,'Nové')
  assert.equal(changed.items.some(x=>x.id==='c00'),false)
  assert.ok(changed.changes.some(x=>x.includes('Nové')))
  assert.throws(()=>offline.merge(changed,{items:[],version:1,deleted:[]}))
  assert.throws(()=>offline.merge(changed,{items:[],version:3,deleted:['a0']}))
  assert.equal(changed.version,2)
  const blocked=offline.permitted({...changed,items:changed.items.map(x=>x.id==='r0'?{...x,rights:{offline:false}}:x)})
  assert.equal(blocked.items.some(x=>x.id==='r0'||x.parentId==='r0'),false)
})
test('Wi-Fi required even on resume; storage ceiling includes saved files',()=>{
  assert.equal(offline.allowed?.({wifi:true,limit:10},false,1),false)
  assert.equal(offline.allowed({wifi:false,limit:1},false,1048577),false)
  assert.equal(offline.allowed({wifi:true,limit:2},true,1048577),true)
})

test('reject demo or unchecked publications and strip unlicensed images',()=>{
  for(const invalid of [{demo:true},{verified:false},{source:''}]){
    assert.throws(()=>offline.merge({version:0,items:[]},{version:1,items:[{...data[0],...invalid}],deleted:[]}))
  }
  const dirty={...data[2],photos:[{src:'unchecked',rights:{online:true}}]}
  const clean=offline.merge({version:0,items:[]},{version:1,items:[...data.slice(0,2),dirty],deleted:[]})
  assert.deepEqual(clean.items[2].photos,[])
})
test('offline panel is available without an account or catalogue',()=>{
  assert.equal(typeof offline.offlineView,'function')
  assert.deepEqual(offline.loadGuide().items,[])
})

test('web cannot change origin or restart a missing native bridge',()=>{
  globalThis.location={origin:'http://127.0.0.1:8787'}
  assert.doesNotThrow(()=>transport.setBase(''))
  assert.throws(()=>transport.setBase('https://example.org'))
  delete globalThis.location
})
