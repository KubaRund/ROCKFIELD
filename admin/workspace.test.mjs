// Synthetic values only in this isolated browser test. No production seed or user database.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {createRequire} from 'node:module'
import {setup} from '../server/fixtures.mjs'
import {createStaff,issueOtp} from '../server/manage.mjs'

test('owner can build and reopen a whole private guide through /admin/ before the first release',
  {skip:!process.env.RF_PLAYWRIGHT},async t=>{
  const {chromium}=createRequire(import.meta.url)(resolve(process.env.RF_PLAYWRIGHT))
  const {dbPath,base,client}=await setup(t,null,{registry:null})
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME,headless:true})
  t.after(()=>browser.close())
  const errors=[]
  const name='owner_test',password=createStaff(dbPath,name,'owner')
  const page=await browser.newPage({viewport:{width:1500,height:950}})
  page.setDefaultTimeout(10000)
  page.on('pageerror',err=>errors.push(err.message))
  page.on('dialog',d=>d.type()==='prompt'?d.accept('Automatický test'):d.accept())
  const field=name=>page.getByLabel(name,{exact:true})
  const button=name=>page.getByRole('button',{name,exact:true})
  const click=name=>button(name).click()
  const select=name=>page.locator('.tree button').filter({hasText:name}).click()
  const login=async()=>{
    await page.goto(base+'/admin/')
    await field('Jméno správce').fill(name)
    await field('Heslo').fill(password)
    await field('Jednorázový kód').fill(issueOtp(dbPath,name))
    await page.getByRole('button',{name:'Přihlásit se'}).click()
    await page.getByRole('heading',{name:'Přehled oblasti'}).waitFor()
  }
  const save=async()=>{
    const result=page.waitForResponse(r=>r.url().endsWith('/admin/workspace')&&r.request().method()==='POST')
    await click('Uložit rozpracované')
    const response=await result
    assert.equal(response.status(),200,await response.text())
    await page.getByText('Uloženo v pracovním katalogu.',{exact:false}).waitFor()
  }
  await login()
  assert.equal(await page.locator('img').count(),0)
  await click('Založit oblast')
  await click('Uložit rozpracované')
  await page.getByRole('alert').waitFor()
  const controls=['Přidat sektor','Přidat skálu','Přidat cestu']
  for(let n=0;n<4;n++){
    if(n)await click(controls[n-1])
    assert.equal(await field('Název').inputValue(),'')
    if(n===2)assert.equal(await field('Šířka WGS 84').inputValue(),'')
    if(n===3)for(const k of ['Stupeň','Délka (m)','Jištění'])assert.equal(await field(k).inputValue(),'')
    await field('Název').fill('Test '+n)
    await field('Veřejná citace').fill('Testovací citace')
    await field('Kontrola (UTC)').fill('2020-03-01T10:00')
    if(!n)await field('Expirace (UTC)').fill('2099-01-01T10:00')
    await field('Zobrazení').check()
    await page.getByLabel('Odkaz na doklad').fill('Testovací doklad')
    await page.getByLabel('Původ a oprávnění').check()
    await save()
  }
  assert.equal(await page.locator('.tree button').count(),4)
  assert.equal(await button('Vytvořit návrh pro redakci').count(),0)
  await field('Popis').fill('Testovací úprava')
  await save()
  await click('Katalog')
  assert.equal(await page.locator('.tree button').count(),0)
  assert.equal(await field('Název').count(),0)
  await click('Odhlásit')
  await login()
  await click('Pokračovat v práci')
  assert.equal(await page.getByRole('textbox',{name:'Popis',exact:true}).inputValue(),'Testovací úprava')
  await page.setViewportSize({width:390,height:844})
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  await field('Hledat').fill('Test 3')
  await field('Hledat').press('Enter')
  assert.equal(await page.locator('.tree button').count(),1)
  await click('Zrušit hledání')
  await select('Test 0')
  await click('Vytvořit návrh pro redakci')
  await click('Předat ke kontrole')
  await page.getByText('V kontrole',{exact:true}).first().waitFor()
  assert.equal(await button('Schválit').count(),0)
  assert.equal((await client()('/sync')).items.length,0)
  await click('Pracovní katalog')
  await select('Test 0')
  await button('Otevřít předaný návrh').waitFor()
  assert.equal(await button('Vytvořit návrh pro redakci').count(),0)
  await field('Název').fill('Test 0b')
  await save()
  await button('Vytvořit návrh pro redakci').waitFor()
  assert.equal(await button('Otevřít předaný návrh').count(),0)
  await select('Test 3')
  await click('Odstranit pracovní kopii')
  await page.locator('.tree button').filter({hasText:'Test 3'}).waitFor({state:'detached'})
  assert.equal(await page.locator('.tree button').count(),3)
  assert.deepEqual(errors,[])
})
