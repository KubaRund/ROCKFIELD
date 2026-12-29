// Isolated synthetic acceptance data. No credentials, catalogue or media at runtime.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setup, item} from '../server/fixtures.mjs'
import {merge, permitted} from '../mobile/offline.mjs'
import {notice, routes, groups} from '../mobile/guide.mjs'
import {transfer} from '../mobile/personal.mjs'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'

async function temporaryCatalogue(t) {
  const {client,staff,user,base}=await setup(t,null)
  const read=client()
  const author=(await staff('test_author')).call
  const reviewer=(await staff('test_reviewer')).call
  async function publish(record){
    const {id}=await author('/drafts',{item:record,reason:'automated test'})
    const path='/drafts/'+id+'/'
    await author(path+'submit',{})
    await reviewer(path+'approve',{})
    await reviewer(path+'publish',{})
  }
  const record=(id,kind,parentId,extra={})=>item(id,kind,parentId,{
    revision:0,demo:false,verified:true,proof:'restricted-test-evidence',
    checkedAt:new Date().toISOString(),source:'automated test input',...extra})
  return {read,author,reviewer,user,base,publish,record}
}

test('empty default database → independent publication → mobile delta → withdrawal',async t=>{
  const {read,publish,record,reviewer,base}=await temporaryCatalogue(t)
  for(const path of ['/mobile/demo.json','/demo.json','/server/fixtures.mjs','/tests/qa.test.mjs']){
    assert.equal((await fetch(base+path)).status,404)
  }
  const initial=await read('/sync?since=0&lite=1')
  assert.deepEqual(initial.items,[])
  const blank=merge({version:0,items:[]},initial)
  const area=record('A','area',null)
  const sector=record('S','sector','A')
  const rock=record('K','rock','S',{visibility:'hidden',lat:0,lon:0})
  const route=record('R','route','K',{grade:'4+',scale:'TEST',name:'Zkušební položka'})
  for(const row of [area,sector,rock,route]) await publish(row)
  const delta=await read('/sync?lite=1&since='+initial.version)
  assert.equal(JSON.stringify(delta).includes('restricted-test-evidence'),false)
  const live=merge(blank,delta)
  assert.deepEqual(routes(live.items,{query:'zkusebni',grades:['TEST 4+']}).map(x=>x.id),['R'])
  assert.equal(routes(live.items,{grades:['TEST 4']}).length,0)
  assert.equal(live.items.find(x=>x.id==='R').protection,undefined)
  const hidden=await read('/items/K')
  assert.equal(hidden.lat,undefined)
  assert.equal(hidden.lon,undefined)
  assert.deepEqual(groups([hidden],{x:0,y:0,zoom:1}),[])
  assert.equal(permitted(live).items.length,4)
  await publish({...sector,revision:1,rights:{...sector.rights,offline:false}})
  const restricted=merge(live,await read('/sync?since='+live.version))
  assert.deepEqual(permitted(restricted).items.map(x=>x.id),['A'])
  await reviewer('/archive',{id:'A',revision:1,reason:'withdrawn'})
  const end=merge(restricted,await read('/sync?since='+restricted.version))
  assert.deepEqual(end.items,[])
  await read('/items/R',undefined,404)
})

test('restriction status degrades without hiding the notice or its source',()=>{
  const at=Date.UTC(2020,0,1)
  const iso=n=>new Date(at+n).toISOString()
  const rule={text:'synthetic caution',source:'test evidence',verified:true,conflict:false,
    checkedAt:iso(-20),from:iso(-10),until:iso(20),reviewAt:iso(10)}
  assert.equal(notice(rule,true,at).status,'Doložené omezení')
  for(const [changes,online,time] of [[{},false,at],[{conflict:true},true,at],
    [{verified:false},true,at],[{},true,at+10],[{},true,at+20],[{},true,at-21]]) {
    const out=notice({...rule,...changes},online,time)
    assert.equal(out.status,'Neověřeno')
    assert.equal(out.text,rule.text)
    assert.equal(out.source,rule.source)
  }
})

test('private journal selection excludes personal media and admin data stays separate',async t=>{
  const {author,reviewer,read,user}=await temporaryCatalogue(t)
  const alice=await user('test_writer')
  const bob=await user('test_reader')
  const sample={id:'entry',type:'Poznámka',tags:'',routeId:'',date:'',note:'private-test-only',photo:'not sent'}
  const selected=transfer([sample])
  assert.equal(selected[0].photo,undefined)
  const saved=await alice.call('/journal',{entries:selected,version:0},200,'PUT')
  assert.deepEqual((await bob.call('/journal')).entries,[])
  for(const data of [await author('/state'),await reviewer('/state'),await read('/sync')]){
    assert.equal(JSON.stringify(data).includes(sample.note),false)
  }
  await alice.call('/journal',{password:alice.password},200,'DELETE')
  await alice.call('/journal',saved,409,'PUT')
  assert.deepEqual((await alice.call('/journal')).entries,[])
})

// One transparent test pixel. This fixture never belongs in the distributable client.
const pixel='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4////fwAJ+wP9KobjigAAAABJRU5ErkJggg=='
const testPhoto=()=>({id:'minimal',verified:true,proof:'test-only',source:'test',
  author:'test',license:'test',alt:'synthetic pixel',src:pixel,
  rights:{online:true,offline:true,print:false,share:false},lines:[]})

test('viewing a photograph online cannot create an unrequested offline copy',()=>{
  const create=(id,kind,parentId,rest={})=>item(id,kind,parentId,{
    demo:false,verified:true,source:'test',checkedAt:new Date().toISOString(),...rest})
  const items=[create('A','area',null),create('S','sector','A'),
    create('K','rock','S',{photos:[{...testPhoto(),bytes:pixel.length,
      sha256:createHash('sha256').update(pixel).digest('hex')}]})]
  const saved=permitted({items,packs:{K:{size:pixel.length}}})
  assert.equal(saved.items[2].photos[0].src,pixel)
  const ordinary=permitted({items,packs:{}})
  assert.ok(!ordinary.items[2].photos?.[0]?.src)
  assert.equal(items[2].photos[0].src,pixel)
})

test('expiry suppresses images and preserves the warning in direct and incremental views',async t=>{
  const {read,publish,record}=await temporaryCatalogue(t)
  const at=Date.now()
  t.mock.timers.enable({apis:['Date'],now:at})
  const iso=n=>new Date(at+n).toISOString()
  const warning={text:'synthetic caution',source:'test evidence',verified:true,conflict:false,
    checkedAt:iso(-20),from:iso(-10),until:iso(2000),reviewAt:iso(1500)}
  await publish(record('A','area',null))
  await publish(record('S','sector','A'))
  await publish(record('K','rock','S',{photos:[testPhoto()],expiresAt:iso(1000),restrictions:[warning]}))
  const before=await read('/sync?since=0')
  assert.equal(before.items.find(x=>x.id==='K').photos[0].src,pixel)
  t.mock.timers.tick(1000)
  const after=await read('/sync?since='+before.version)
  const direct=await read('/items/K')
  const full=await read('/sync?since=0')
  for(const copied of [direct,full.items.find(x=>x.id==='K'),after.items.find(x=>x.id==='K')]){
    assert.ok(copied,'refresh existing copies at expiration without a manual publication')
    assert.ok(!copied.photos?.length,'expired media must disappear')
    assert.equal(copied.restrictions[0].text,warning.text)
    assert.equal(copied.restrictions[0].source,warning.source)
    const current=!copied.expiresAt||Date.now()<Date.parse(copied.expiresAt)
    assert.equal(notice(copied.restrictions[0],current).status,'Neověřeno')
  }
})

test('consented nearby transfer stores media once, offline removal leaves journal intact',
  {skip:!process.env.RF_PLAYWRIGHT},async t=>{
  const {base,publish,record}=await temporaryCatalogue(t)
  await publish(record('A','area',null))
  await publish(record('S','sector','A'))
  await publish(record('K','rock','S',{lat:0,lon:0,visibility:'exact',photos:[testPhoto()]}))
  await publish(record('R','route','K'))
  const {chromium}=createRequire(import.meta.url)(resolve(process.env.RF_PLAYWRIGHT))
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME,headless:true})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
    geolocation:{latitude:0,longitude:0},permissions:['geolocation']})
  page.setDefaultTimeout(5000)
  let downloads=0
  page.on('request',req=>{if(req.url().endsWith('/items/K'))downloads++})
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  await page.goto(base)
  await page.locator('.pin').waitFor()
  await click('Deník')
  await click('+ Nový zápis')
  await page.getByPlaceholder('Poznámka').fill('qa-local-only')
  await click('Uložit do telefonu')
  await click('Offline')
  assert.equal(downloads,0)
  await page.getByLabel('Jen přes Wi-Fi').uncheck()
  await page.getByLabel('Skály v okolí').check()
  const remove=page.getByRole('button',{name:'Odebrat stažené přílohy'})
  await remove.waitFor()
  assert.equal(downloads,1)
  await page.getByLabel('Skály v okolí').uncheck()
  await page.context().setOffline(true)
  await page.getByText(/Bez spojení/).first().waitFor()
  await click('Skály')
  await click('Fotografie')
  await page.getByAltText('synthetic pixel').waitFor()
  await click('Offline')
  await remove.click()
  await remove.waitFor({state:'detached'})
  await click('Skály')
  assert.equal(await page.getByAltText('synthetic pixel').count(),0)
  await click('Deník')
  await page.locator('.card').filter({hasText:'qa-local-only'}).waitFor()
})

test('export must be an explicit boolean per record',async t=>{
  const {author,record}=await temporaryCatalogue(t)
  const data=record('A','area',null)
  data.rights.export='1'
  await author('/drafts',{item:data,reason:'test'},422)
  data.rights.export=true
  await author('/drafts',{item:data,reason:'test'})
})
