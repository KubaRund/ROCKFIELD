import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

test('Mobile browser: empty guide, local journal, account, publication and offline detail',
  {skip:!process.env.RF_PLAYWRIGHT},async t=>{
  const {setup,item}=await import(pathToFileURL(resolve('server/fixtures.mjs')))
  const {chromium}=createRequire(import.meta.url)(resolve(process.env.RF_PLAYWRIGHT))
  const {base,staff}=await setup(t,null)
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME,headless:true})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  const errors=[],journalRequests=[]
  page.setDefaultTimeout(5000)
  page.on('pageerror',err=>errors.push(err.message))
  page.on('request',req=>{if(req.url().endsWith('/journal'))journalRequests.push(req.method())})
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  const wait=name=>page.getByText(name,{exact:true}).first().waitFor()
  const fits=async()=>assert.equal(await page.evaluate(()=>document.querySelector('main').scrollWidth<=innerWidth),true)
  await page.goto(base)
  await wait('Katalog je prázdný')
  await fits()
  assert.equal(await page.locator('.pin').count(),0)
  await click('Nastavit server')
  assert.equal(await page.getByLabel('Server průvodce').inputValue(),base)
  await click('Zavřít')
  await click('Offline')
  await wait('Automatické stahování')
  await fits()
  assert.equal(await page.getByLabel('Skály v okolí').isChecked(),false)
  await click('Deník')
  await click('+ Nový zápis')
  await page.getByPlaceholder('Poznámka').fill('Test zápisu')
  await click('Uložit do telefonu')
  await page.reload()
  await click('Deník')
  await page.locator('.card').filter({hasText:'Test zápisu'}).waitFor()
  await click('Upravit')
  await page.getByPlaceholder('Poznámka').fill('Upraveno')
  await click('Uložit do telefonu')
  await page.locator('.card').filter({hasText:'Upraveno'}).waitFor()
  await click('Profil a nastavení')
  await page.getByPlaceholder('Uživatelské jméno').fill('journal_test')
  await page.getByPlaceholder('Heslo').fill(randomUUID())
  await click('Založit účet')
  await wait('Synchronizace deníku')
  assert.deepEqual(journalRequests,[])
  await click('Synchronizace deníku')
  await page.getByLabel(/Upraveno/).check()
  await click('Náhled odeslání')
  await click('Odeslat na server')
  await wait('Odesláno')
  assert.deepEqual(journalRequests,['GET','PUT'])
  await click('Upravit')
  await click('Smazat zápis')
  await click('Potvrdit')
  await wait('Zatím tu nemáte žádný zápis.')
  await click('Výjezd')
  await page.getByPlaceholder('Úkol').fill('Test úkolu')
  await click('Přidat úkol')
  await wait('Test úkolu')
  await fits()

  // Test database only. Exercise the exact publication path used by two staff accounts.
  const a=(await staff('editor_test')).call,b=(await staff('review_test')).call
  for(const entry of [item('area','area'),item('sector','sector','area'),
      item('rock','rock','sector',{lat:0,lon:0,visibility:'exact',photos:[{
        id:'pic',alt:'Test image',author:'test',source:'test',license:'test',proof:'test',verified:true,
        rights:{online:true,offline:true,print:false,share:false},
        src:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4////fwAJ+wP9KobjigAAAABJRU5ErkJggg=='
      }]}),
      item('route','route','rock',{grade:'6+',name:'Řádek testu'})]){
    // Test-only citation exercises the allowed path. A DEMO citation is blocked even with demo:false.
    Object.assign(entry,{source:'Internal test only',demo:false,verified:true,checkedAt:new Date().toISOString(),proof:'test',revision:0})
    const {id}=await a('/drafts',{item:entry,reason:'test'})
    await a('/drafts/'+id+'/submit',{})
    await b('/drafts/'+id+'/approve',{})
    await b('/drafts/'+id+'/publish',{})
  }
  await click('Mapa')
  await click('Obnovit katalog')
  await page.locator('.pin').waitFor()
  await fits()
  await page.locator('.pin').click()
  await click('Skály')
  await click('Fotografie')
  await click('Načíst fotografie')
  await page.getByAltText('Test image').waitFor()
  await click('Seznam')
  await click('Hledat oblast, skálu nebo cestu')
  await page.getByPlaceholder('Název cesty, skály, oblasti…').fill('radek')
  await page.locator('dialog .line').click()
  await wait('Přístup a omezení neověřeny')
  await fits()
  await page.context().setOffline(true)
  await page.getByText(/Bez spojení/).first().waitFor()
  await wait('Přístup a omezení neověřeny')
  await click('← Zpět')
  await page.locator('.grade').filter({hasText:'6+'}).first().waitFor()
  assert.deepEqual(errors,[])
})
