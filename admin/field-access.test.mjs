// SYNTHETIC ISOLATED TEST ONLY. Fresh browser context, temporary SQLite, localhost only.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {setup,seed} from '../server/fixtures.mjs'

const click=(p,name)=>p.getByRole('button',{name,exact:true}).click()
const hidden='T-secret'
test('owner narrows access, editor changes one visible property, second reviewer approves only that change',
  {skip:!process.env.RF_PLAYWRIGHT},async t=>{
  const {base,staff,client}=await setup(t,seed.map(r=>({...r,description:hidden,length:3})))
  const {chromium}=createRequire(import.meta.url)(resolve(process.env.RF_PLAYWRIGHT))
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME,headless:true})
  const errors=[]
  t.after(async()=>{await browser.close();assert.deepEqual(errors,[])})
  const owner=await staff('owner')
  const editor=await staff('editor','editor','A')
  const reviewer=await staff('checker','reviewer','A')
  async function login(username,account){
    const p=await browser.newPage({viewport:{width:390,height:900}})
    p.setDefaultTimeout(10000)
    p.on('pageerror',err=>errors.push(err.message))
    p.on('dialog',d=>d.type()==='prompt'?d.accept('T-reason'):d.accept())
    await p.goto(base+'/admin/')
    await p.getByLabel('Jméno správce').fill(username)
    await p.getByLabel('Heslo').fill(account.password)
    await p.getByLabel('Jednorázový kód').fill(account.newOtp())
    await p.getByRole('button',{name:'Přihlásit se'}).click()
    return p
  }
  const master=await login('owner',owner)
  await click(master,'Role a přístup')
  async function grant(username,action){
    await master.getByLabel('Účet pro přístup k polím').selectOption(username)
    await master.getByLabel('Číst · Název',{exact:true}).check()
    await master.getByLabel('Číst · Délka (m)',{exact:true}).check()
    await master.getByLabel(action+' · Délka (m)',{exact:true}).check()
    await master.getByLabel('Důvod omezení polí').fill('T-reason')
    await master.getByLabel('Heslo pro změnu polí').fill(owner.password)
    await master.getByLabel('Kód pro změnu polí').fill(owner.newOtp())
    await click(master,'Uložit přístup k polím')
    await master.getByText(username+' · v1',{exact:true}).waitFor()
  }
  await grant('editor','Upravit')
  await grant('checker','Schválit')
  const p=await login('editor',editor)
  await p.getByRole('button',{name:'Katalog',exact:true}).waitFor()
  assert.equal(await p.locator('#skip').isVisible(),true)
  await click(p,'Zabezpečení')
  await p.locator('#security-form').waitFor()
  assert.ok(!(await p.content()).includes(hidden))
  await click(p,'Katalog')
  await click(p,'Cesta · R')
  assert.ok(!(await p.content()).includes(hidden))
  assert.equal(await p.getByLabel('Popis').count(),0)
  assert.equal(await p.getByRole('button',{name:'Import'}).count(),0)
  await p.getByLabel('Délka (m)',{exact:true}).fill('8')
  await click(p,'Uložit návrh')
  await click(p,'Předat ke kontrole')
  await p.getByText('V kontrole',{exact:true}).waitFor()
  const check=await login('checker',reviewer)
  await click(check,'Návrhy')
  await check.getByLabel('Schválit · Délka (m)',{exact:true}).check()
  assert.ok(!(await check.content()).includes(hidden))
  await click(check,'Schválit vybraná pole')
  await check.getByText('Žádné dostupné návrhy.',{exact:true}).waitFor()
  const [draft]=(await owner.call('/state')).drafts
  assert.deepEqual(draft.approvedFields,['length'])
  await owner.call('/drafts/'+draft.id+'/publish',{})
  const row=await client()('/items/R')
  assert.equal(row.length,8)
  assert.equal(row.description,hidden)
})
