// SYNTHETIC ISOLATED TEST ONLY. Headless browser and temporary local database.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {setup,seed} from '../server/fixtures.mjs'
import {openDB} from '../server/db.mjs'
import {reviewPreview,reviewPayload,changed} from '../admin/form.mjs'

test('individual restore removes legacy grants, citations, verification, media and custom fields before editing', {
  skip:!process.env.RF_PLAYWRIGHT
},async t=>{
  const {base,staff,client,dbPath}=await setup(t,[])
  const writer=await staff('restore_writer')
  const checkedAt='2026-01-01T10:00:00Z',expiresAt='2099-01-01T10:00:00Z'
  const legacy={...seed[0],demo:false,revision:7,source:'OLD-CITATION',proof:'OLD-PROOF',verified:true,
    checkedAt,changedAt:checkedAt,expiresAt,photos:[{id:'OLD-IMAGE'}],
    rights:{online:false,offline:false,export:true,print:true,share:true},
    attributes:[{source:'OLD-ATTRIBUTE',checkedAt,verified:true}],
    restrictions:[{text:'TEST-RULE',source:'OLD-RULE',verified:true,conflict:false,checkedAt,reviewAt:expiresAt}]}
  const db=openDB(dbPath)
  try{db.run('INSERT INTO items VALUES(?,?,1)',legacy.id,JSON.stringify(legacy))}finally{db.close()}
  const {chromium}=createRequire(import.meta.url)(resolve(process.env.RF_PLAYWRIGHT))
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME})
  t.after(()=>browser.close())
  const page=await browser.newPage()
  page.setDefaultTimeout(7500)
  await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort())
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  const field=name=>page.getByLabel(name,{exact:true})
  await page.goto(base+'/admin/')
  await field('Jméno správce').fill('restore_writer')
  await field('Heslo').fill(writer.password)
  await field('Jednorázový kód').fill(writer.newOtp())
  await click('Přihlásit se →')
  await click('Katalog')
  await page.getByText('Archiv (1)',{exact:true}).click()
  await click('A · Obnovit')
  for(const name of ['Tisk','Sdílení','Právo exportu','Zobrazení','Offline','Původ a oprávnění k použití jsem ověřil/a',
    'Ověřeno podle podkladu'])assert.equal(await field(name).isChecked(),false,name)
  for(const name of ['Veřejná citace','Odkaz na doklad práv · interní','Kontrola (UTC)','Změna zdroje (UTC)',
    'Expirace (UTC)','Zdroj','Ověřeno (UTC)','Další kontrola (UTC)'])assert.equal(await field(name).inputValue(),'',name)
  assert.doesNotMatch(await page.locator('main').innerText(),/OLD-/)
  assert.equal(await page.getByRole('textbox',{name:'Obsah a rozsah pravidla'}).inputValue(),'TEST-RULE')
  await field('Zdroj').fill('new rule source')
  await field('Veřejná citace').fill('new citation')
  await field('Odkaz na doklad práv · interní').fill('new proof')
  await field('Kontrola (UTC)').fill('2026-02-01T10:00')
  await field('Expirace (UTC)').fill('2099-02-01T10:00')
  await field('Zobrazení').check()
  await field('Původ a oprávnění k použití jsem ověřil/a').check()
  page.once('dialog',d=>d.accept('synthetic test'))
  await click('Uložit návrh')
  await page.getByRole('button',{name:'Předat ke kontrole',exact:true}).waitFor()
  const {drafts}=await writer.call('/state')
  assert.equal(drafts[0].status,'draft')
  const {item}=drafts[0]
  assert.equal(item.revision,7)
  assert.doesNotMatch(JSON.stringify(item),/OLD-/)
  assert.equal(item.restrictions[0].verified,false)
  assert.ok(!item.attributes?.length&&!item.photos?.length&&!item.changedAt)
  assert.ok(!item.rights.print&&!item.rights.share&&!item.rights.export)
  const selected=reviewPreview(drafts[0],changed(drafts[0].before,item))
  assert.equal(JSON.stringify(reviewPayload(selected)),JSON.stringify(reviewPayload(item)))
  await client()('/items/A',undefined,404)
})

test('editor stages an archive and previews a batch via real forms, supplies fresh rights and submits', {
  skip:!process.env.RF_PLAYWRIGHT
},async t=>{
  const {base,staff,client}=await setup(t)
  const writer=await staff('writer'),a=writer.call,b=(await staff('checker')).call
  const {ids}=await a('/import',{items:[{...seed[1],name:'changed'}],reason:'test',confirmed:true,batchId:'test'})
  const prefix='/drafts/'+ids[0]+'/'
  await a(prefix+'submit',{})
  await b(prefix+'approve',{})
  await b(prefix+'publish',{})
  await a('/archive',{id:'K',revision:1,reason:'test'})
  const {chromium}=createRequire(import.meta.url)(resolve(process.env.RF_PLAYWRIGHT))
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME})
  t.after(()=>browser.close())
  const page=await browser.newPage()
  const errors=[]
  page.setDefaultTimeout(4500)
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort())
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  const fill=(label,s)=>page.getByLabel(label,{exact:true}).fill(s)
  await page.goto(base+'/admin/')
  await fill('Jméno správce','writer')
  await fill('Heslo',writer.password)
  await fill('Jednorázový kód',writer.newOtp())
  await click('Přihlásit se →')
  await click('Návrhy a vydání')
  await page.getByText('Hromadná obnova',{exact:true}).click()
  await page.getByLabel('Importní dávka').selectOption('test')
  await click('Porovnat dávku')
  await page.getByText('Název · changed → S',{exact:true}).waitFor()
  await page.getByLabel('K · K',{exact:true}).check()
  await page.getByLabel('R · R',{exact:true}).check()
  await click('Porovnat archiv')
  await page.getByLabel('Obnovit K',{exact:true}).check()
  await page.getByLabel('Obnovit R',{exact:true}).check()
  await fill('Důvod obnovy','test')
  await click('Vytvořit opravné návrhy')
  await fill('Nová citace','test')
  await fill('Nový doklad','test')
  await fill('Nová kontrola (UTC)','2026-01-01T10:00')
  await fill('Platnost do (UTC)','2099-01-01T10:00')
  await page.getByLabel('Zobrazení',{exact:true}).check()
  await page.getByLabel('Ověřil/a jsem původ a práva').check()
  await click('Doložit práva')
  await click('Předat ke kontrole')
  await page.getByText('V kontrole',{exact:true}).waitFor()
  const s=await a('/state')
  assert.equal(s.drafts.find(x=>x.item.id==='K').status,'submitted')
  assert.equal(s.drafts.find(x=>x.item.id==='R').restore.pending,true)
  assert.equal((await client()('/items/S')).name,'changed')
  await client()('/items/K',undefined,404)
  assert.deepEqual(errors,[])
})
