// SYNTHETIC ISOLATED TEST ONLY. Headless browser and temporary local database.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {setup,seed} from '../server/fixtures.mjs'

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
