// Synthetic private journals only. Tests use an isolated loopback service.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {readFile} from 'node:fs/promises'
import {setup} from '../server/fixtures.mjs'
import * as personal from '../mobile/personal.mjs'

const record={id:'a',routeId:'',note:'A',date:'',tags:'',type:'Poznámka'}
const phone=[{...record,photo:'local'}, {...record,id:'b',note:'phone only'}]
const other={...record,id:'c',note:'server only'}
const remote={version:2,entries:[record,other]}

test('a legacy v1 text note stays manageable without inventing a date, climb or route',()=>{
  const old={version:2,entries:[{id:'a',note:'A'}]}
  assert.deepEqual(personal.validateJournal(old),{version:2,entries:[record]})
  assert.deepEqual(personal.reconcile([record],[record],old),{local:[record],baseline:[record],put:null})
  assert.deepEqual(old.entries,[{id:'a',note:'A'}])
  for(const entry of [{id:'a'},{note:'TEST'},{...record,type:null},{...record,photo:'TEST'},{...record,date:'2025-02-29'}]){
    assert.throws(()=>personal.validateJournal({version:2,entries:[entry]}))
  }
})

test('phone selects individual server notes for restore or erasure and leaves local entries alone',
  {skip:!process.env.RF_PLAYWRIGHT},async t=>{
  const {base,user}=await setup(t,null)
  const {password,call}=await user('manage_test')
  const legacy={id:record.id,note:record.note}
  await call('/journal',{version:0,entries:[legacy,other]},200,'PUT')
  const {chromium}=createRequire(import.meta.url)(resolve(process.env.RF_PLAYWRIGHT))
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:360,height:720},isMobile:true,hasTouch:true})
  page.setDefaultTimeout(4500)
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  await page.goto(base)
  await click('Deník')
  await click('Profil a nastavení')
  await page.getByPlaceholder('Uživatelské jméno').fill('manage_test')
  await page.getByPlaceholder('Heslo').fill(password)
  await click('Přihlásit')
  await click('Spravovat zápisy na serveru')
  await page.getByLabel(/server only/).check()
  const download=page.waitForEvent('download')
  await click('Uložit vybrané do souboru')
  const selected=await download
  assert.equal(selected.suggestedFilename(),'rockfield-vyber.json')
  assert.deepEqual(JSON.parse(await readFile(await selected.path(),'utf8')),[other])
  await click('Převzít vybrané')
  await click('Přidat do telefonu')
  await page.locator('main .card').filter({hasText:'server only'}).waitFor()
  assert.equal(await page.locator('main').getByText('A',{exact:true}).count(),0)
  await click('Profil a nastavení')
  await click('Spravovat zápisy na serveru')
  await page.getByLabel(/server only/).check()
  await click('Smazat vybrané ze serveru')
  assert.match(await page.getByRole('dialog').innerText(),/server only/)
  assert.deepEqual((await call('/journal')).entries,[legacy,other])
  await page.getByPlaceholder('Heslo').fill(password)
  await click('Potvrdit výmaz')
  await page.getByText('Výmaz dokončen',{exact:true}).waitFor()
  assert.deepEqual((await call('/journal')).entries,[legacy])
  assert.match(await page.locator('main').innerText(),/server only/)
  await click('Profil a nastavení')
  await click('Smazat deník na serveru')
  await page.getByText('Zápisy k výmazu · 1',{exact:true}).waitFor()
  await call('/journal',{version:2,entries:[record,other]},200,'PUT')
  await page.getByPlaceholder('Heslo').fill(password)
  await click('Potvrdit výmaz')
  await page.getByText('Deník se změnil',{exact:true}).waitFor()
  assert.deepEqual((await call('/journal')).entries,[record,other])
})

test('profile distinguishes the installed Android version from catalogue changes',
  {skip:!process.env.RF_PLAYWRIGHT},async t=>{
  const {base}=await setup(t,null)
  const {chromium}=createRequire(import.meta.url)(resolve(process.env.RF_PLAYWRIGHT))
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:360,height:720}})
  page.setDefaultTimeout(3500)
  await page.addInitScript(()=>{globalThis.Rockfield={version:()=>'TEST-APP'}})
  await page.goto(base)
  await page.getByRole('button',{name:'Nastavit server',exact:true}).click()
  assert.match(await page.getByRole('dialog').innerText(),/Android · TEST-APP/)
})

test('selected journal sync compares three versions and never uploads photos or unrelated notes',()=>{
  assert.equal(typeof personal.reconcile,'function')
  const edited=[{...phone[0],note:'changed'},phone[1]]
  const upload=personal.reconcile([record],edited,remote)
  assert.deepEqual(upload.put,{version:2,entries:[{...record,note:'changed'},other]})
  const download=personal.reconcile([record],phone,upload.put)
  assert.deepEqual(download.local,edited)
  assert.equal(download.put,null)
  assert.deepEqual(download.baseline,[{...record,note:'changed'}])
})

test('remote or local deletion, collision and invalid server journal block all automatic writes',()=>{
  assert.equal(typeof personal.reconcile,'function')
  for(const [local,entries] of [[phone,[]],[[],[record]],[[{...record,note:'new'}],[{...record,note:'other'}]],
      [phone,[record,record]],[phone,[{...record,photo:'unexpected'}]],[phone,[{...record,tags:42}]]])
    assert.throws(()=>personal.reconcile([record],local,{version:1,entries}))
})

test('mobile: explicit session consent, cross-device changes, stop, remote wipe and logout',
  {skip:!process.env.RF_PLAYWRIGHT},async t=>{
  const {base,user}=await setup(t,null)
  const {password,call}=await user('sync_test')
  const {chromium}=createRequire(import.meta.url)(resolve(process.env.RF_PLAYWRIGHT))
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:360,height:720},isMobile:true,hasTouch:true})
  const errors=[],methods=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(r.url().endsWith('/journal'))methods.push(r.method())})
  page.setDefaultTimeout(4500)
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  const wait=name=>page.getByText(name,{exact:true}).first().waitFor()
  const active=()=>page.evaluate(()=>dispatchEvent(new Event('online')))
  async function edit(note,old){
    if(old)await page.locator('main .card').filter({hasText:old}).getByRole('button',{name:'Upravit'}).click()
    else await click('+ Nový zápis')
    await page.getByPlaceholder('Poznámka').fill(note)
    await click('Uložit do telefonu')
  }
  async function start(){
    await click('Profil a nastavení')
    await click('Synchronizace deníku')
    await page.getByLabel(/sdílený/).check()
    await click('Náhled odeslání')
    await click('Zapnout pro toto přihlášení')
    await wait('Synchronizace zapnuta')
  }
  await page.goto(base)
  await click('Deník')
  await edit('sdílený')
  await edit('jen místní')
  await click('Profil a nastavení')
  await page.getByPlaceholder('Uživatelské jméno').fill('sync_test')
  await page.getByPlaceholder('Heslo').fill(password)
  await click('Přihlásit')
  await wait('Synchronizace deníku')
  await click('Zavřít')
  await active()
  assert.deepEqual(methods,[])
  await start()
  const sent=page.waitForResponse(r=>r.url().endsWith('/journal')&&r.request().method()==='PUT')
  await edit('sdílený 2','sdílený')
  await sent
  const journal=await call('/journal')
  assert.deepEqual(journal.entries.map(x=>x.note),['sdílený 2'])
  journal.entries[0].note='sdílený 3'
  await call('/journal',journal,200,'PUT')
  await active()
  await page.locator('.card').filter({hasText:'sdílený 3'}).waitFor()
  await click('Profil a nastavení')
  await click('Zastavit synchronizaci')
  await click('Zavřít')
  const n=methods.length
  await active()
  await edit('sdílený 4','sdílený 3')
  assert.equal(methods.length,n)
  await edit('sdílený 3','sdílený 4')
  await start()
  await call('/journal',{password},200,'DELETE')
  await active()
  await page.getByText(/Synchronizace zastavena/).first().waitFor()
  assert.deepEqual((await call('/journal')).entries,[])
  await page.locator('main .card').filter({hasText:'jen místní'}).waitFor()
  await click('Profil a nastavení')
  await click('Odhlásit')
  await wait('Přihlásit')
  const loggedOut=methods.length
  await active()
  await click('Zavřít')
  await edit('po odhlášení','sdílený 3')
  assert.equal(methods.length,loggedOut)
  assert.deepEqual(errors,[])
})
