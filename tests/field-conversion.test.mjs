// SYNTHETIC ISOLATED TEST ONLY. No actual accounts, catalogue, evidence or sources.
import test from 'node:test'
import assert from 'node:assert/strict'
import {writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {createRequire} from 'node:module'
import {setup} from '../server/fixtures.mjs'
import {items,at,citation,grant} from '../data-quality/tests/fixtures/synthetic.mjs'
import {digest} from '../data-quality/catalog.mjs'
import {reviewPayload} from '../admin/form.mjs'
import {loadGuide,merge,verifyOffline} from '../mobile/offline.mjs'

const reason='test'
const original={id:'prior',label:'T-old',kind:'route',type:'multi',choices:['T-first','T-second'],filter:true,revision:1}
const local={id:'next',label:'T-new',kind:'route',areaId:'a',type:'choice',choices:['T-first','T-other'],filter:true,revision:1}
const attr=(definition,value)=>({definition,value,source:citation,checkedAt:at,verified:true})
const next=attr(local,'T-first')
const payload={id:'c',revision:1,from:'prior',attribute:next,checkedAt:at}

async function scenario(t,{create=true}={}){
  const dir=mkdtempSync(join(tmpdir(),'rf-fields4-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const registry=join(dir,'private.json')
  const {client,staff,base}=await setup(t,undefined,{registry})
  const owner=await staff('writer'),a=owner.call,b=(await staff('checker')).call
  const expiresAt=new Date(Date.now()+3600000).toISOString()
  const records=items.map(({restrictions,...row})=>({...row,revision:0,expiresAt,proof:grant.evidence}))
  records[3].attributes=[attr(original,original.choices)]
  const approvals=rows=>rows.map(row=>({...grant,id:row.id,until:expiresAt,reviewer:'checker',
    sha256:digest(reviewPayload(row,rows))}))
  const put=rows=>writeFileSync(registry,JSON.stringify(approvals(rows)))
  put(records)
  await a('/definitions',{definition:original,revision:0,reason})
  for(const item of records){
    const {id}=await a('/drafts',{item,reason})
    const path='/drafts/'+id+'/'
    await a(path+'submit',{})
    await b(path+'approve',{})
    await b(path+'publish',{})
  }
  if(create)await a('/definitions',{definition:local,revision:0,reason})
  const item={...records[3],revision:1,attributes:[next]}
  return {a,b,base,staff,owner,get:client(),item,put,records}
}

test('type exchange binds the preview to the user and value, cannot lose data silently or change grades',async t=>{
  const {a,b,item,staff}=await scenario(t)
  const outside=(await staff('outside','editor','outside')).call
  const endpoint='/definitions/preview'
  await outside(endpoint,payload,403)
  await a(endpoint,{...payload,revision:0},409)
  await a(endpoint,{...payload,attribute:{...next,verified:false}},422)
  await a(endpoint,{...payload,attribute:{...next,value:'T-second'}},422)
  await a(endpoint,{...payload,attribute:{...next,source:'T-other'}},422)
  await a('/drafts',{item,reason},422)
  const preview=await a(endpoint,payload)
  assert.deepEqual(preview.before.value,original.choices)
  assert.equal(preview.after.value,'T-first')
  assert.ok(preview.losses.some(s=>s.includes('T-second')))
  assert.ok(!JSON.stringify(preview).includes(grant.evidence))
  const conversion={stamp:preview.stamp,confirmed:true,resolution:'T-resolved'}
  await b('/drafts',{item,conversion,reason},409)
  await a('/drafts',{item,conversion:{...conversion,confirmed:false},reason},422)
  await a('/drafts',{item,conversion:{...conversion,resolution:''},reason},422)
  await a('/drafts',{item:{...item,grade:'T-other'},conversion,reason},422)
  await a('/drafts',{item:{...item,attributes:[{...next,value:'T-other'}]},conversion,reason},409)
  assert.equal((await a('/state')).drafts.filter(d=>d.status==='draft').length,0)
  await a('/drafts',{item,conversion,reason})
  await a('/drafts',{item,conversion,reason},409)
})

test('manually resolved conversion needs a second reviewer and a new exact grant before mobile sync',async t=>{
  const {a,b,item,get,put,records}=await scenario(t)
  const {stamp}=await a('/definitions/preview',payload)
  const {id}=await a('/drafts',{item,reason,conversion:{stamp,confirmed:true,resolution:'T-resolved'}})
  const path='/drafts/'+id+'/'
  const draft=(await a('/state')).drafts.find(d=>d.id===id)
  assert.equal(draft.conversion.resolution,'T-resolved')
  assert.equal(draft.before.attributes[0].definition.id,'prior')
  await a(path+'submit',{})
  await a(path+'approve',{},403)
  await b(path+'approve',{})
  await b(path+'publish',{},422)
  assert.equal((await get('/items/c')).revision,1)
  put([...records,item])
  await b(path+'publish',{})
  const row=await get('/items/c')
  assert.equal(row.revision,2)
  assert.deepEqual(row.attributes,[next])
  assert.equal(row.grade,records[3].grade)
  assert.ok(!JSON.stringify(row).includes('T-resolved'))
  assert.ok((await a('/state')).audit.some(r=>r.action==='definition:convert'&&r.target==='c'))
  const delta=await get('/sync?lite=1')
  await verifyOffline(merge(loadGuide(),delta),delta.offline)
  assert.deepEqual(delta.offline.sync.items.find(i=>i.id==='c').attributes,[next])
})

const browserOnly={skip:!process.env.RF_PLAYWRIGHT}
const click=(page,name)=>page.getByRole('button',{name,exact:true}).click()
async function login(t,base,staff,name){
  const {chromium}=createRequire(import.meta.url)(resolve(process.env.RF_PLAYWRIGHT))
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME,headless:true})
  const page=await browser.newPage()
  page.setDefaultTimeout(10000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  t.after(async()=>{await browser.close();assert.deepEqual(errors,[])})
  await page.goto(base+'/admin/')
  await page.getByLabel('Jméno správce').fill(name)
  await page.getByLabel('Heslo').fill(staff.password)
  await page.getByLabel('Jednorázový kód').fill(staff.newOtp())
  await page.getByRole('button',{name:'Přihlásit se'}).click()
  await page.getByRole('heading',{name:'Přehled oblasti'}).waitFor()
  return page
}

test('browser delegates only one area and shows the right fields when switching between branches',browserOnly,async t=>{
  const {staff,base}=await setup(t)
  const owner=await staff('owner'),manager=await staff('manager','editor','A')
  const page=await login(t,base,owner,'owner')
  await click(page,'Číselníky')
  await page.getByLabel('Pracovník a oblast').selectOption('manager')
  await page.getByLabel('Důvod pověření').fill(reason)
  await page.getByLabel('Heslo vlastníka').fill(owner.password)
  await page.getByLabel('Nový jednorázový kód').fill(owner.newOtp())
  await click(page,'Pověřit správou polí')
  await page.getByText('manager · A',{exact:true}).first().waitFor()
  const localPage=await login(t,base,manager,'manager')
  await click(localPage,'Číselníky')
  assert.deepEqual(await localPage.locator('select[name=areaId] option').evaluateAll(nodes=>nodes.map(n=>n.value)),['A'])
  assert.equal(await localPage.locator('[name=type] option[value=scale]').count(),0)
  await localPage.getByLabel('ID definice').fill('local')
  await localPage.getByLabel('Popisek pole').fill('T-branch')
  await localPage.getByLabel('Úroveň').selectOption('sector')
  await localPage.getByLabel('Důvod nastavení').fill(reason)
  await click(localPage,'Uložit definici')
  await localPage.getByText('T-branch',{exact:true}).waitFor()
  await click(page,'↻ Obnovit')
  await click(page,'Katalog')
  await click(page,'S')
  await page.getByRole('button',{name:'Přidat údaj · T-branch'}).waitFor()
  await click(page,'X')
  assert.equal(await page.getByRole('button',{name:'Přidat údaj · T-branch'}).count(),0)
})

test('browser explicitly enters, previews and resolves loss into a separate draft',browserOnly,async t=>{
  const {base,owner,a,get}=await scenario(t)
  const page=await login(t,base,owner,'writer')
  await click(page,'Katalog')
  await click(page,'T-C 5-')
  await page.getByLabel('Nové ID pro T-old').selectOption('next')
  await click(page,'Převést údaj')
  assert.equal(await page.getByLabel('T-new').inputValue(),'')
  assert.equal(await page.getByLabel('Hodnota ověřena').isChecked(),false)
  assert.equal(await page.getByLabel('Odkaz na doklad práv').inputValue(),'')
  await page.getByLabel('T-new').selectOption('T-first')
  await page.getByLabel('Citace údaje').fill(citation)
  await page.getByLabel('Datum kontroly údaje').fill(at.slice(0,16))
  await page.getByLabel('Hodnota ověřena').check()
  await page.getByLabel('Kontrola (UTC)',{exact:true}).fill(at.slice(0,16))
  await page.getByLabel('Odkaz na doklad práv').fill(grant.evidence)
  await page.getByLabel('Původ a oprávnění k použití jsem ověřil/a').check()
  await click(page,'Náhled převodu')
  await page.getByText('Nepřenesená hodnota · T-second',{exact:true}).waitFor()
  assert.equal((await a('/state')).drafts.filter(d=>d.status==='draft').length,0)
  await page.getByLabel('Jak jste vyřešili ztráty').fill('T-resolved')
  await page.getByLabel('Důvod převodu').fill(reason)
  await page.getByLabel('Potvrzuji převod podle podkladu').check()
  await click(page,'Potvrdit a uložit návrh')
  await page.getByRole('heading',{name:'Návrhy a vydání'}).waitFor()
  await page.getByText(/T-resolved/).first().waitFor()
  const d=(await a('/state')).drafts.find(x=>x.status==='draft')
  assert.equal(d.item.attributes[0].definition.id,'next')
  assert.equal(d.conversion.resolution,'T-resolved')
  assert.equal((await get('/items/c')).attributes[0].definition.id,'prior')
})
