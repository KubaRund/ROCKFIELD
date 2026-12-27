// Isolated synthetic fixtures for the local index. No geographic data.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createRequire} from 'node:module'
import {setup} from './fixtures.mjs'

const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const row=(osm_id,kind,parent_osm_id,name)=>({osm_id,kind,parent_osm_id,name,
  source_url:'https://www.openstreetmap.org/'+osm_id,version:1,last_changeset:1,last_edit:'2020-01-01T00:00:00Z'})
const rows=[row('relation/1','area',null,'TEST A'),row('relation/2','crag','relation/1','TEST B'),
  row('node/3','route_bottom','relation/2','TEST Červený')]
async function arrange(t){
  const dir=mkdtempSync(join(tmpdir(),'rf-names-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const namesRegistry=join(dir,'local.json')
  const path=join(dir,'names.odbl.json')
  const from=Date.now()-1000
  function save(list=rows,override={}){
    const data=JSON.stringify(list)
    const g={use:'local-osm-name-index-v1',license:'ODbL-1.0',source:'https://www.openstreetmap.org/copyright',
      snapshotAt:'2021-01-01T00:00:00Z',checkedAt:new Date(from).toISOString(),until:new Date(from+86400000).toISOString(),
      snapshotSha256:sha(data),reviewSha256:sha(data),count:list.length,
      references:[{query:'TEST D',url:'https://example.org/test/'}],...override}
    writeFileSync(path,data)
    writeFileSync(namesRegistry,JSON.stringify(g))
  }
  save()
  return {...await setup(t,null,{namesRegistry}),save,path}
}
test('local index is off by default and unavailable to a seeded server',async t=>{
  for(const settings of [null,{}]){
    const {client}=await setup(t,[],settings)
    await client()('/names',undefined,404)
  }
})
test('projection uses direct unique OSM membership, omits coordinates and requires independent review',async()=>{
  const {project}=await import('./prepare-names.mjs')
  const elements=rows.map(({osm_id,kind,name,last_edit,version,last_changeset},i)=>{
    const [type,id]=osm_id.split('/')
    return {type,id:+id,tags:{name,climbing:kind},version,timestamp:last_edit,changeset:last_changeset,
      lat:0,lon:0,members:i===2?[]:[{type:i===0?'relation':'node',ref:+id+1}]}
  })
  const sorted=[rows[2],rows[0],rows[1]]
  const review=sha(JSON.stringify(sorted))
  assert.throws(()=>project(elements,[],sha('different')))
  assert.deepEqual(project(elements,[],review),sorted)
  assert.deepEqual(project(elements,['node/3'],sha(JSON.stringify(rows.slice(0,2)))),rows.slice(0,2))
  elements[0].members.push({type:'node',ref:3})
  assert.throws(()=>project(elements,[],review))
})
test('only the independently matched name projection is readable, separate from publication',async t=>{
  const {client,save,path,base}=await arrange(t)
  const get=client()
  const index=await get('/names')
  assert.deepEqual(index.rows,rows)
  assert.deepEqual(index.counts,[{area:'relation/1',crags:1,bottoms:1}])
  assert.equal(index.license,'ODbL-1.0')
  assert.equal(index.attribution,'© OpenStreetMap contributors')
  assert.deepEqual((await get('/sync?since=0')).items,[])
  const delta=await get('/sync?since=0&lite=1&compact=1')
  assert.equal(delta.hasLocalIndex,true)
  assert.doesNotMatch(JSON.stringify(delta.offline),/hasLocalIndex|Červený|relation\/1/)
  assert.doesNotMatch(JSON.stringify(delta),/Červený|relation\/1/)
  assert.equal((await get('/names?summary=1')).rows,undefined)
  assert.equal((await fetch(base+'/api/v1/names',{headers:{'X-Forwarded-For':'127.0.0.1'}})).status,404)
  writeFileSync(path,'[]')
  await get('/names',undefined,404)
  for(const change of [{reviewSha256:'0'.repeat(64)},{license:'MIT'},{count:4},{until:new Date().toISOString()},
    {approved:true},{references:[{query:'TEST',url:'javascript:void(0)'}]}]){
    save(rows,change)
    await get('/names',undefined,404)
  }
  for(const invalid of [{lat:0},{grade:'TEST'},{name:''},{source_url:'https://example.org/'},
    {parent_osm_id:'relation/1'},{kind:'terrain_point'},{version:0}]){
    save([rows[0],rows[1],{...rows[2],...invalid}])
    await get('/names',undefined,404)
  }
})
test('phone shows source, search and gaps, closes on revocation, and keeps no index offline',
  {skip:!process.env.RF_PLAYWRIGHT},async t=>{
  const {base,save}=await arrange(t)
  const {chromium}=createRequire(import.meta.url)(process.env.RF_PLAYWRIGHT)
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME,headless:true})
  t.after(()=>browser.close())
  const p=await browser.newPage({viewport:{width:360,height:740}})
  p.setDefaultTimeout(6000)
  await p.goto(base)
  const open=p.getByRole('button',{name:'Místní rejstřík skal'})
  await open.click()
  const dialog=p.getByRole('dialog')
  assert.match(await dialog.innerText(),/© OpenStreetMap contributors/)
  assert.match(await dialog.innerText(),/TEST D/)
  assert.equal(await dialog.locator('a[href="https://example.org/test/"]').getAttribute('rel'),'noopener noreferrer')
  assert.match(await dialog.innerText(),/Přístup a omezení neověřeny/)
  await dialog.getByRole('searchbox').fill('cerveny')
  await dialog.getByText('TEST Červený',{exact:true}).waitFor()
  assert.match(await dialog.textContent(),/www.openstreetmap.org\/node\/3/)
  assert.equal(await dialog.evaluate(el=>el.scrollWidth>el.clientWidth+1),false)
  assert.doesNotMatch(await p.evaluate(()=>JSON.stringify(localStorage)),/Červený|relation\/1|node\/3/)
  save([],{count:3})
  await dialog.getByRole('button',{name:'Znovu ověřit'}).click()
  await dialog.waitFor({state:'hidden'})
  assert.doesNotMatch(await p.locator('body').textContent(),/Červený/)
})
