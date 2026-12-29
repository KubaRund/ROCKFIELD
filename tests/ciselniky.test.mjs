// SYNTHETIC ISOLATED TEST ONLY. No real catalogue, users, sources or approvals.
import test from 'node:test'
import assert from 'node:assert/strict'
import {writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {createRequire} from 'node:module'
import {setup} from '../server/fixtures.mjs'
import {items,grant,at,citation} from '../data-quality/tests/fixtures/synthetic.mjs'
import {checkCatalog,digest} from '../data-quality/catalog.mjs'
import {reviewPayload} from '../admin/form.mjs'
import {loadGuide,merge,verifyOffline} from '../mobile/offline.mjs'

const def={id:'extra',label:'T-volba',kind:'area',type:'multi',choices:['T-A1','T-B1'],filter:true,revision:1}
const attribute={definition:def,value:['T-A1'],source:citation,checkedAt:at,verified:true}
const sample={...items[0],attributes:[attribute]}
const reason='test'
const save=definition=>({definition,revision:definition.revision-1,reason})

test('custom fields require typed values, exact source and verified date, with no private subfields',()=>{
  const valid=(type,value,extra={})=>{
    const {choices,...base}=def
    return {...attribute,definition:{...base,type,...extra},value}
  }
  for(const a of [attribute,valid('number',0,{unit:'m'}),valid('text','T-text'),
    valid('link','https://example.invalid/'),valid('date','2024-02-29'),
    valid('choice','T-A1',{choices:def.choices})]){
    assert.doesNotThrow(()=>checkCatalog([{...sample,attributes:[a]}],at))
  }
  for(const a of [{verified:false},{source:'T-other'},{proof:'no'},{value:['T-A1','T-A1']},
    {value:['T-B']},{checkedAt:'2035-01-01T10:00:00Z'},{definition:{...def,kind:'rock'}},
    valid('number',-5,{unit:'m'}),valid('number','0',{unit:'m'}),valid('number',1),
    valid('date','2025-02-29'),valid('link','javascript:void(0)'),valid('link','https://a:b@example.invalid/'),
    valid('text',' ')])assert.throws(()=>checkCatalog([{...sample,attributes:[{...attribute,...a}]}],at))
  assert.throws(()=>checkCatalog([{...sample,attributes:[attribute,attribute]}],at))
})

test('only owner can edit global definitions with a matching revision and no outstanding uses',async t=>{
  const {staff}=await setup(t,[])
  const a=(await staff('owner')).call
  const b=(await staff('worker','editor','a')).call
  await b('/definitions',save(def),403)
  await a('/definitions',save({...def,choices:['T-A','T-A']}),422)
  await a('/definitions',save(def))
  await a('/definitions',save(def),409)
  const d2={...def,label:'T-2',revision:2}
  await a('/definitions',save(d2))
  assert.deepEqual((await b('/state')).definitions,[d2])
  const item={...sample,revision:0,proof:grant.evidence}
  await a('/drafts',{item,reason},422)
  const current={...item,attributes:[{...attribute,definition:d2}]}
  const {id}=await a('/drafts',{item:current,reason})
  await a('/definitions',{id:def.id,retire:true,revision:2,reason},409)
  await a('/drafts/'+id,undefined,200,'DELETE')
  await a('/definitions',{id:def.id,retire:true,revision:2,reason})
  const state=await a('/state')
  assert.deepEqual(state.definitions,[])
  assert.equal(state.audit.filter(x=>x.action.startsWith('definition:')).length,3)
  await a('/drafts',{item:current,reason},422)
  await a('/definitions',save(def),409)
})

async function strict(t){
  const dir=mkdtempSync(join(tmpdir(),'rf-fields-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const registry=join(dir,'private.json')
  const {client,staff,base}=await setup(t,undefined,{registry})
  const author=await staff('writer'),a=author.call,b=(await staff('checker')).call
  const expiresAt=new Date(Date.now()+3600000).toISOString()
  const records=items.map(({restrictions,...row})=>({...row,revision:0,expiresAt,proof:grant.evidence}))
  const put=rows=>writeFileSync(registry,JSON.stringify(rows.map(row=>({...grant,id:row.id,
    until:expiresAt,reviewer:'checker',sha256:digest(reviewPayload(row,rows))}))))
  async function publish(item,id){
    id??=(await a('/drafts',{item,reason})).id
    const path='/drafts/'+id+'/'
    await a(path+'submit',{})
    await b(path+'approve',{})
    return path+'publish'
  }
  return {a,b,base,author,get:client(),records,put,publish}
}
test('exact definition, value and evidence are approved together and withdrawn from both channels',async t=>{
  const {a,b,get,records,put,publish}=await strict(t)
  const item={...records[0],attributes:[attribute]}
  await a('/drafts',{item,reason},422)
  await a('/definitions',save(def))
  const path=await publish(item)
  put([{...item,attributes:[{...attribute,value:['T-B1']}]}])
  await b(path,{},422)
  assert.deepEqual((await get('/sync')).items,[])
  put([item])
  await b(path,{})
  await a('/definitions',{id:def.id,retire:true,revision:1,reason},409)
  const delta=await get('/sync?lite=1')
  assert.deepEqual(delta.items[0].attributes,[attribute])
  assert.deepEqual(delta.offline.sync.items[0].attributes,[attribute])
  await verifyOffline(merge(loadGuide(),delta),delta.offline)
  put([])
  assert.equal((await get('/sync?since=2')).withdrawn,true)
})

test('registered scale binds recorded grade to order and source without conversion',async t=>{
  const {a,b,put,publish,records}=await strict(t)
  const scale={id:'T-scale',type:'scale',source:citation,kind:'route',filter:false,label:'T-S',revision:1,choices:['5-','5+']}
  await a('/definitions',save(scale))
  Object.assign(records[3],{scale:scale.id,gradeOrder:scale.choices})
  put(records)
  for(const item of records.slice(0,3))await b(await publish(item),{})
  for(const patch of [{grade:'5'},{gradeOrder:['5+','5-']},{gradeOrder:null},{source:'T-other'}])
    await a('/drafts',{item:{...records[3],...patch},reason},422)
  await b(await publish(records[3]),{})
})

test('browser edits a definition and a field, then displays and filters the approved value',
  {skip:!process.env.RF_PLAYWRIGHT},async t=>{
  const {a,b,author,base,records,put,publish}=await strict(t)
  const {chromium}=createRequire(import.meta.url)(resolve(process.env.RF_PLAYWRIGHT))
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME,headless:true})
  t.after(()=>browser.close())
  const admin=await browser.newPage()
  const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  const errors=[]
  for(const p of [admin,mobile]){
    p.setDefaultTimeout(10000)
    p.on('pageerror',e=>errors.push(e.message))
  }
  const click=(page,name)=>page.getByRole('button',{name,exact:true}).click()
  await admin.goto(base+'/admin/')
  await admin.getByLabel('Jméno správce').fill('writer')
  await admin.getByLabel('Heslo').fill(author.password)
  await admin.getByLabel('Jednorázový kód').fill(author.newOtp())
  await admin.getByRole('button',{name:'Přihlásit se'}).click()
  await click(admin,'Číselníky')
  await admin.getByLabel('ID definice').fill('extra')
  await admin.getByLabel('Popisek pole').fill('T-volba')
  assert.equal(await admin.getByLabel('Hodnoty po řádcích').isVisible(),false)
  await admin.getByLabel('Typ údaje').selectOption('multi')
  await admin.getByLabel('Hodnoty po řádcích').fill('T-A1\nT-B1')
  await admin.getByLabel('Použít ve filtrech').check()
  await admin.getByLabel('Důvod nastavení').fill(reason)
  await click(admin,'Uložit definici')
  await admin.getByText('T-volba',{exact:true}).waitFor()
  put(records)
  for(const row of records)await b(await publish(row),{})
  await click(admin,'↻ Obnovit')
  await click(admin,'Katalog')
  await click(admin,'Přidat údaj · T-volba')
  await admin.getByLabel('T-A1').check()
  await admin.getByLabel('Citace údaje').fill(citation)
  await admin.getByLabel('Datum kontroly údaje').fill(at.slice(0,16))
  await admin.getByLabel('Hodnota ověřena').check()
  admin.on('dialog',dialog=>dialog.accept(reason))
  await click(admin,'Uložit návrh')
  await admin.getByRole('heading',{name:'Návrhy a vydání'}).waitFor()
  const draft=(await a('/state')).drafts.find(d=>d.status==='draft')
  assert.deepEqual(draft.item.attributes[0].value,['T-A1'])
  put([draft.item,...records.slice(1)])
  await b(await publish(draft.item,draft.id),{})
  await mobile.goto(base)
  await mobile.getByText('Bez ověřených souřadnic',{exact:true}).waitFor()
  await click(mobile,'Skály')
  await click(mobile,'Filtry')
  await click(mobile,'T-A1')
  await mobile.getByPlaceholder('Název předvolby').fill('výběr QA')
  await click(mobile,'Uložit filtr jako předvolbu')
  await mobile.getByRole('button',{name:'výběr QA'}).waitFor()
  assert.equal(await mobile.evaluate(()=>JSON.stringify(localStorage).includes('T-A1')),false)
  await mobile.getByRole('dialog').getByRole('button',{name:'Vymazat',exact:true}).click()
  await click(mobile,'Filtry')
  await click(mobile,'výběr QA')
  await mobile.locator('.line').filter({hasText:'T-C'}).first().click()
  await mobile.getByText('T-A · T-volba',{exact:true}).click()
  await mobile.locator('main').getByText('T-A1',{exact:true}).waitFor()
  assert.deepEqual(errors,[])
})
