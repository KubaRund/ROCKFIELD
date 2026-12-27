// Synthetic metadata and tiny image isolated in automated tests. No production seed.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import * as offline from '../mobile/offline.mjs'
const digest=text=>createHash('sha256').update(text).digest('hex')
const hash=value=>digest(JSON.stringify(value))
const src='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4////fwAJ+wP9KobjigAAAABJRU5ErkJggg=='
const expiresAt=new Date(Date.now()+3600000).toISOString()
const checkedAt=new Date(Date.now()-1000).toISOString()
const rights={online:true,offline:true,print:false,share:false}
const line={routeId:'d',verified:true,points:[[0,0],[1,1]]}
const image={id:'p',alt:'test',author:'test',license:'test',verified:true,source:'test',rights,
  lines:[line],bytes:Buffer.byteLength(src),sha256:digest(src)}
const items=[['a','area',null],['b','sector','a'],['c','rock','b'],['d','route','c']]
  .map(([id,kind,parentId])=>({id,kind,parentId,revision:1,source:'test',name:id,rights,
    verified:true,demo:false,checkedAt,expiresAt,photos:id==='c'?[image]:[]}))
const snapshot={version:2,items,packs:{c:{size:1024}},reviewAt:expiresAt,online:true}
const sync={version:2,items,deleted:[]}
const manifest={schema:1,use:'offline',baseVersion:0,generatedAt:checkedAt,reviewAt:expiresAt,
  syncHash:hash(sync),targetHash:hash({version:2,items})}
const order=items.map(x=>[x.id,true])

test('compact offline package rebuilds media metadata, checks line integrity and strips cached payloads',async()=>{
  const cached=structuredClone(snapshot)
  cached.items[2].photos[0].src=src
  await offline.verifyOffline(cached,{manifest,order})
  await offline.verifyOffline(cached,{manifest,sync})
  cached.items[2].photos[0].lines[0].points.reverse()
  await assert.rejects(offline.verifyOffline(cached,{manifest,order}))
  await assert.rejects(offline.verifyOffline(cached,{manifest,sync}))
})
test('unapproved lines and expired parents never enter offline packs',()=>{
  const changed=structuredClone(snapshot)
  const p=changed.items[2].photos[0]
  p.lines=[{...line,rights:{online:true,offline:false}}]
  assert.deepEqual(offline.permitted(changed).items[2].photos[0].lines,[])
  changed.items[0].expiresAt=checkedAt
  assert.deepEqual(offline.permitted(changed).items[2].photos,[])
  assert.deepEqual(offline.permitted(changed).packs,{})
})

test('verified media requires source, exact published bytes, correct hash, and current rights',async()=>{
  assert.equal(typeof offline.verifyPhoto,'function')
  assert.equal(await offline.verifyPhoto(image,src),true)
  for(const entry of [{source:''},{verified:false},{sha256:'0'.repeat(64)},{bytes:1},{rights:{online:false}},
    {expiresAt:checkedAt},{synthetic:true},{author:''},{alt:''}])
    assert.equal(await offline.verifyPhoto({...image,...entry},src),false)
  assert.equal(await offline.verifyPhoto(image,src.replace('AAAA','BBBB')),false)
})

test('reloading a corrupted or unlicensed cache removes the entire attachment and allows re-download',async()=>{
  assert.equal(typeof offline.checkCache,'function')
  const cached=structuredClone(snapshot)
  const image=cached.items[2].photos[0]
  image.src=src
  assert.equal((await offline.checkCache(cached)).items[2].photos[0].src,src)
  image.src=src.replace('AAAA','BBBB')
  const safe=await offline.checkCache(cached)
  assert.deepEqual(safe.packs,{})
  assert.equal(safe.items[2].photos[0].src,undefined)
})

test('sync rejects duplicate ids, replaced revisions, fabricated sources, and embedded images',()=>{
  const initial=offline.merge({version:0,items:[]},sync)
  for(const next of [[items[0],items[0]],[{...items[0],name:'changed without revision'}],
      [{...items[0],revision:2,source:'synthetic'}],[{...items[2],revision:2,photos:[{...image,src}]}]])
    assert.throws(()=>offline.merge(initial,{version:3,items:next,deleted:[]}))
})
test('mobile: surviving restart, resuming only queued files, offline decoding and same-version withdrawal',
    {skip:!process.env.RF_PLAYWRIGHT},async t=>{
  const {setup}=await import('../server/fixtures.mjs')
  const {resolve}=await import('node:path')
  const {createRequire}=await import('node:module')
  const {base}=await setup(t,null)
  const {chromium}=createRequire(import.meta.url)(resolve(process.env.RF_PLAYWRIGHT))
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:360,height:720},isMobile:true,hasTouch:true})
  const errors=[]
  let count=0,withdrawn=false
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(5000)
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  const wait=name=>page.getByText(name,{exact:true}).first().waitFor()
  await page.route('**/api/v1/sync?*',route=>{
    const empty={version:2,items:[],deleted:[]}
    const expected=withdrawn?empty:sync
    const light=new URL(route.request().url()).searchParams.get('since')==='2'
    return route.fulfill({json:{...(light?empty:expected),withdrawn,offline:{
      order:withdrawn?[]:order,manifest:{...manifest,syncHash:hash(expected),
      targetHash:hash({version:2,items:expected.items})}}}})
  })
  await page.route('**/api/v1/items/c',route=>{
    count++
    if(count===1)return route.abort()
    return route.fulfill({json:{...items[2],photos:[{...image,src}]}})
  })
  await page.goto(base)
  await wait('Katalog · 2')
  await click('Offline')
  await page.getByLabel('Jen přes Wi-Fi').uncheck()
  await click('Stáhnout výběr')
  await wait('Čeká na stažení · 1')
  assert.equal(count,1)
  await page.reload()
  await wait('Katalog · 2')
  await click('Offline')
  await wait('Odebrat stažené přílohy')
  assert.equal(count,2)
  await click('Vyzkoušet bez sítě')
  await page.getByText(/Místní kontrola · 4 položek/).waitFor()
  assert.doesNotMatch(await page.getByRole('status').innerText(),/chybí|nečitelný/)
  await page.context().setOffline(true)
  await wait('Bez spojení')
  await click('Skály')
  await click('Fotografie')
  await page.getByAltText('test').waitFor()
  withdrawn=true
  await page.context().setOffline(false)
  await wait('Katalog je prázdný')
  await click('Offline')
  await wait('Verze 2 · 0 povolených položek')
  assert.equal(await page.locator('img').count(),0)
  assert.deepEqual(errors,[])
})
