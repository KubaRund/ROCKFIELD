// Synthetic private workflow inputs. Isolated SQLite and local browser only.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {createRequire} from 'node:module'
import {item,setup} from '../server/fixtures.mjs'

const options={skip:!process.env.RF_PLAYWRIGHT}
async function phone(t){
  const chain=[['A','area',null],['B','sector','A'],['C','rock','B'],['D','route','C'],['E','route','C']]
  const rows=chain.map(([id,kind,parentId])=>item(id,kind,parentId,{name:'test-'+id,source:'internal test',
    verified:true,demo:false,proof:'test-only',checkedAt:new Date().toISOString(),rights:{online:true,offline:true,share:true,print:false}}))
  const {base,user,staff}=await setup(t,null)
  const editor=await staff('test_editor'),reviewer=await staff('test_reviewer')
  for(const entry of rows){
    const {id}=await editor.call('/drafts',{item:{...entry,revision:0},reason:'internal test'})
    const path='/drafts/'+id+'/'
    await editor.call(path+'submit',{})
    await reviewer.call(path+'approve',{})
    await reviewer.call(path+'publish',{})
  }
  const {chromium}=createRequire(import.meta.url)(resolve(process.env.RF_PLAYWRIGHT))
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true})
  const errors=[]
  page.setDefaultTimeout(5000)
  page.on('pageerror',e=>errors.push(e.message))
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  const wait=name=>page.getByText(name,{exact:true}).first().waitFor()
  const fill=(label,text)=>page.getByPlaceholder(label,{exact:true}).fill(text)
  await page.goto(base)
  await wait('Katalog · 6')
  return {page,click,wait,fill,user,errors}
}
test('F24–30: local attachment, bookmark undo, history, tag filter, season and restore preview',options,async t=>{
  const {page,click,wait,fill,errors}=await phone(t)
  const dialog=page.getByRole('dialog')
  const uploaded=[]
  page.on('request',req=>{if(req.method()!=='GET')uploaded.push(req.method())})
  await click('Skály')
  await click('Záložka · test-D')
  await click('Uložit')
  await click('Vrátit změnu')
  await click('Deník')
  await click('Oblíbené')
  await wait('Uložené záložky · 0')
  await click('Zápisy')
  const date=new Date().toISOString().slice(0,10)
  for(const [type,note] of [['Pokus','private1'],['Přelez','private2']]){
    await click('+ Nový zápis')
    await dialog.getByLabel('Cesta').selectOption('D')
    await dialog.getByLabel('Typ').selectOption(type)
    await dialog.getByLabel('Datum').fill(date)
    await fill('Poznámka',note)
    await fill('Oddělte čárkami',type)
    if(type==='Pokus'){
      const data=await page.evaluate(()=>document.createElement('canvas').toDataURL().split(',')[1])
      await dialog.locator('input[type=file]').setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')})
    }
    await click('Uložit do telefonu')
  }
  await page.getByLabel('Filtrovat podle štítku').selectOption('Pokus')
  await page.getByAltText('Soukromá fotografie').waitFor()
  assert.doesNotMatch(await page.getByRole('main').innerText(),/private2/)
  await click('test-D')
  await wait('Moje pokusy a zápisy')
  assert.match(await page.getByRole('main').innerText(),/private2/)
  await click('← Zpět')
  await click('Sezóna')
  for(const key of ['Dny','Pokusy','Přelezy'])
    assert.match(await page.locator('main .card .row').filter({hasText:key}).innerText(),/1/)
  await click('Záloha a obnova')
  const backup=page.waitForEvent('download')
  await click('Uložit zálohu')
  const stored=await backup
  await dialog.locator('input[type=file]').setInputFiles(await stored.path())
  await click('Zkontrolovat duplicity')
  await page.getByText(/shodné · 2/).waitFor()
  await click('Přidat do telefonu')
  assert.deepEqual(uploaded,[])
  assert.deepEqual(errors,[])
})

test('F43–47: reorder trips, copy unchecked tasks, explicitly choose shared items and revoke an invitation',options,async t=>{
  const {page,click,wait,fill,user,errors}=await phone(t)
  const {password}=await user('owner_test')
  const invited=await user('voter_test')
  await click('Výjezd')
  for(const id of ['D','E']){
    await page.getByLabel('Cesta do plánu').selectOption(id)
    await click('Přidat')
  }
  await click('↑')
  const plan=await page.getByRole('button',{name:/^test-[DE]$/}).allTextContents()
  assert.deepEqual(plan,['test-E','test-D'])
  await fill('Úkol','check')
  await click('Přidat úkol')
  const tasks=page.getByRole('checkbox',{name:'check'})
  await tasks.first().check()
  await click('Uložit jako šablonu')
  await click('Přidat úkoly ze šablony')
  assert.equal(await tasks.nth(1).isChecked(),false)
  await click('Náhled sdílení')
  assert.equal(await page.getByLabel('test-D').isChecked(),false)
  await page.getByLabel('test-E').check()
  await fill('Vlastní zpráva','text')
  await click('Náhled')
  const message=await page.locator('dialog pre').innerText()
  assert.match(message,/test-E/)
  assert.doesNotMatch(message,/test-D|check/)
  await click('Zavřít')
  await click('Profil a nastavení')
  await fill('Uživatelské jméno','owner_test')
  await fill('Heslo',password)
  await click('Přihlásit')
  await wait('Synchronizace deníku')
  await click('Zavřít')
  await click('Hlasování')
  await fill('Otázka','test')
  await fill('Jména účtů oddělte čárkami','voter_test')
  await click('Pozvat k hlasování')
  await wait('Upravit pozvané')
  assert.equal((await invited.call('/polls')).polls.length,1)
  await fill('Pozvaní','')
  const updated=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/polls/'))
  await click('Upravit pozvané')
  await updated
  assert.deepEqual((await invited.call('/polls')).polls,[])
  assert.deepEqual(errors,[])
})
test('F34 and F45: observation time is required for field reports and corrections go to moderation',options,async t=>{
  const {page,click,wait,fill,user,errors}=await phone(t)
  const {password}=await user('report_test')
  await click('Deník')
  await click('Profil a nastavení')
  await fill('Uživatelské jméno','report_test')
  await fill('Heslo',password)
  await click('Přihlásit')
  await wait('Synchronizace deníku')
  await click('Zavřít')
  await click('Skály')
  await page.locator('.line').filter({hasText:'test-D'}).click()
  for(const correction of [false,true]){
    await click(correction?'Navrhnout opravu':'Hlášení z terénu')
    await fill('Důvod','internal')
    await fill('Zdroj','internal')
    if(correction){
      await fill('Pole','description')
      await fill('Navržená změna','test suggestion')
    }else{
      await click('Náhled')
      await wait('Doplňte čas pozorování')
      await page.getByLabel('Čas pozorování').fill('2025-01-01T10:00')
    }
    await click('Náhled')
    const result=page.waitForResponse(r=>r.url().endsWith('/reports'))
    await click('Odeslat')
    const receipt=await result
    assert.ok(receipt.ok())
    const body=receipt.request().postDataJSON()
    assert.equal(body.itemId,'D')
    assert.equal(body.type,correction?'correction':'report')
    if(!correction)assert.ok(Number.isFinite(Date.parse(body.observedAt)))
    await wait('Předáno k ověření')
  }
  assert.deepEqual(errors,[])
})
