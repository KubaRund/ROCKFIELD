// Synthetic private test data only. Local browser, SQLite and temporary approval file.
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {resolve,join} from 'node:path'
import {createRequire} from 'node:module'
import {setup,seed} from '../server/fixtures.mjs'

const options={skip:!process.env.RF_PLAYWRIGHT}
async function workflow(t,enabled){
  const dir=mkdtempSync(join(tmpdir(),'rf-case-browser-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const reportRegistry=join(dir,'private.json')
  if(enabled)writeFileSync(reportRegistry,'[]')
  const {base,staff,user,client}=await setup(t,null,{seed:[],reportRegistry})
  const owner=await staff('test_owner')
  const reviewer=await staff('test_reviewer')
  for(const entry of seed.slice(0,4)){
    const item={...entry,demo:false,verified:true,source:'internal test',proof:'test',checkedAt:new Date().toISOString(),revision:0}
    const {id}=await owner.call('/drafts',{item,reason:'test'})
    const path='/drafts/'+id+'/'
    await owner.call(path+'submit',{})
    await reviewer.call(path+'approve',{})
    await reviewer.call(path+'publish',{})
  }
  const reporter=await user('case_user')
  const browser=await createRequire(import.meta.url)(resolve(process.env.RF_PLAYWRIGHT)).chromium.launch({executablePath:process.env.RF_CHROME})
  t.after(()=>browser.close())
  const errors=[]
  const page=async()=>{
    const p=await browser.newPage({viewport:{width:420,height:880}})
    p.setDefaultTimeout(7500)
    p.on('pageerror',e=>errors.push(e.message))
    await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort())
    return p
  }
  const phone=await page()
  const click=name=>phone.getByRole('button',{name,exact:true}).click()
  const fill=(name,s)=>phone.getByPlaceholder(name,{exact:true}).fill(s)
  await phone.goto(base)
  await phone.getByText('Katalog · 5',{exact:true}).waitFor()
  await click('Deník')
  await click('Profil a nastavení')
  await fill('Uživatelské jméno','case_user')
  await fill('Heslo',reporter.password)
  await click('Přihlásit')
  await phone.getByText('Synchronizace deníku',{exact:true}).waitFor()
  await click('Zavřít')
  await click('Skály')
  await phone.locator('.line').filter({hasText:'R'}).first().click()
  return {owner,base,client,reporter,page,phone,fill,click,reportRegistry,errors}
}

test('text only without registry, correction preview compares against displayed value',options,async t=>{
  const {phone,click,fill,errors}=await workflow(t,false)
  await click('Navrhnout opravu')
  await phone.getByText(/Přílohy nejsou povoleny/).waitFor()
  assert.equal(await phone.locator('dialog input[type=file]').count(),0)
  await fill('Pole','grade')
  await fill('Navržená změna','TEST')
  await fill('Důvod','test')
  await fill('Zdroj','test')
  await click('Náhled')
  await phone.getByText('Nyní · 4+',{exact:true}).waitFor()
  await click('Odeslat')
  await phone.getByText('Předáno k ověření',{exact:true}).waitFor()
  assert.deepEqual(errors,[])
})

test('explicit pixel preview, assignment and controlled opening, separate reply, supplement and user withdrawal',options,async t=>{
  const {phone,click,fill,page,reportRegistry,owner,base,client,reporter,errors}=await workflow(t,true)
  const sent=[]
  phone.on('request',req=>{
    if(req.method()==='POST'&&req.url().includes('/reports'))sent.push(req.postDataJSON())
  })
  await click('Hlášení z terénu')
  await phone.getByLabel('Druh problému').selectOption('safety')
  await phone.getByLabel('Čas není znám').check()
  await fill('Důvod','TEST')
  await fill('Zdroj','TEST')
  const raster=await phone.evaluate(()=>{
    const c=document.createElement('canvas')
    c.width=4;c.height=2
    const ctx=c.getContext('2d')
    ctx.fillStyle='rgb(31,49,65)'
    ctx.fillRect(0,0,4,2)
    return c.toDataURL('image/png').split(',')[1]
  })
  await phone.locator('dialog input[type=file]').setInputFiles({
    name:'must-never-leave.png',mimeType:'image/png',buffer:Buffer.from(raster,'base64')})
  await click('Náhled')
  await phone.getByText('Podklady pro nezávislé ověření').click()
  const sha256=await phone.locator('dialog [data-photo-digest]').innerText()
  assert.match(sha256,/^[a-f0-9]{64}$/)
  assert.equal(sent.length,0)
  await click('Odeslat')
  await phone.getByText(/Potvrďte účel/).waitFor()
  assert.equal(sent.length,0)
  await fill('Kód dokladu','test_reference')
  await phone.getByLabel(/Jsem autorem/).check()
  await phone.getByLabel(/Nejsou rozpoznatelné/).check()
  await phone.getByLabel(/Pouze pro posouzení/).check()
  await click('Odeslat')
  await phone.getByText(/Chybí nezávislé schválení/).waitFor()
  assert.equal(sent.length,1)
  assert.ok(!JSON.stringify(sent).includes('rgb'))
  const {subject}=await reporter.call('/reports/options')
  writeFileSync(reportRegistry,JSON.stringify([{subject,itemId:'R',sha256,proof:'test_reference',
    purpose:'case-only',verifiedBy:'independent',approved:true,authentic:true,privacyChecked:true,
    from:'2026-01-01T00:00:00Z',until:new Date(Date.now()+3600000).toISOString()}]))
  await click('Odeslat')
  await phone.getByText('Předáno k ověření',{exact:true}).waitFor()
  assert.doesNotMatch(JSON.stringify(sent),/must-never-leave|data:image|image\/png/)
  assert.equal(sent.length,3)
  assert.deepEqual(Buffer.from(sent[2].photo.rgb,'base64'),Buffer.from(Array.from({length:8},()=>[31,49,65]).flat()))
  const admin=await page()
  const press=name=>admin.getByRole('button',{name,exact:true}).click()
  await admin.goto(base+'/admin/')
  await admin.getByLabel('Jméno správce').fill('test_owner')
  await admin.getByLabel('Heslo').fill(owner.password)
  await admin.getByLabel('Jednorázový kód').fill(owner.newOtp())
  await press('Přihlásit se →')
  await press('Moderace')
  await admin.getByLabel('Přidělit').selectOption('test_owner')
  await admin.locator('select[name=status]').selectOption('assigned')
  await admin.getByLabel(/Povolit čtení přílohy/).check()
  await admin.getByLabel('Odůvodnění').fill('INTERNAL')
  await press('Zapsat rozhodnutí')
  await admin.getByLabel('Důvod přístupu').selectOption('verify-source')
  await press('Otevřít soukromou přílohu')
  const canvas=admin.locator('canvas[data-case-photo]')
  await canvas.waitFor()
  assert.deepEqual(await canvas.evaluate(c=>[...c.getContext('2d').getImageData(0,0,1,1).data]),[31,49,65,255])
  await admin.locator('select[name=status]').selectOption('waiting')
  await admin.getByLabel('Zpráva oznamovateli').fill('TEST-QUESTION')
  await press('Zapsat rozhodnutí')
  await admin.getByText(/Revize 2/).first().waitFor()
  assert.equal(await canvas.count(),0)
  await click('Deník')
  await click('Profil a nastavení')
  await click('Moje hlášení')
  await phone.getByText('TEST-QUESTION',{exact:true}).waitFor()
  assert.doesNotMatch(await phone.locator('dialog').innerText(),/INTERNAL|test_owner|test_reference/)
  await fill('Doplnění k případu','TEST-ANSWER')
  await click('Odeslat doplnění')
  await phone.getByText('TEST-ANSWER',{exact:true}).waitFor()
  await click('Odvolat souhlas a smazat snímek')
  await click('Potvrdit')
  await phone.getByText('Bez přílohy',{exact:true}).waitFor()
  const [r]=(await owner.call('/state')).reports
  assert.equal(r.supplements[0].message,'TEST-ANSWER')
  assert.equal(r.hasPhoto,false)
  assert.equal((await client()('/sync')).version,5)
  assert.deepEqual(errors,[])
})
