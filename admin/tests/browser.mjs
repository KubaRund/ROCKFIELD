// Synthetic fixtures only. Uses temporary files, ephemeral accounts and a loopback server.
// Optional developer dependency: playwright, with a matching Chromium installation.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {once} from 'node:events'
import {mkdtempSync,cpSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve,basename} from 'node:path'
import {pathToFileURL,fileURLToPath} from 'node:url'

const {chromium}=createRequire(import.meta.url)('playwright')
const here=fileURLToPath(new URL('../',import.meta.url))
const serverSource=resolve(process.env.ROCKFIELD_SERVER_DIR||join(here,'../server'))

test('isolated admin entry, independent review, public change, moderation, revocation and archive',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'rf-browser-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  cpSync(serverSource,join(dir,'server'),{recursive:true,filter:path=>path===serverSource||path.endsWith('.mjs')})
  const source=resolve(serverSource,'../data-quality')
  cpSync(source,join(dir,'data-quality'),{recursive:true,filter:path=>path===source||path.endsWith('.mjs')})
  const assets=['app.mjs','api.mjs','form.mjs','index.html','admin.css']
  cpSync(here,join(dir,'admin'),{recursive:true,filter:path=>resolve(path)===resolve(here)||assets.includes(basename(path))})
  const {createServer}=await import(pathToFileURL(join(dir,'server/main.mjs')))
  const {createStaff,issueOtp}=await import(pathToFileURL(join(dir,'server/manage.mjs')))
  const dbPath=join(dir,'admin-test.sqlite')
  const server=createServer({dbPath,seed:[]})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const base='http://127.0.0.1:'+server.address().port
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined})
  const p=await browser.newPage({viewport:{width:1440,height:940}})
  const errors=[]
  p.setDefaultTimeout(4500)
  p.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
  p.on('response',resp=>{if(resp.status()>=400) errors.push(resp.status()+' '+resp.url())})
  p.on('dialog',d=>d.accept())
  const byButton=name=>p.getByRole('button',{name,exact:true})
  const click=name=>byButton(name).click()
  const nav=name=>p.locator('nav').getByRole('button',{name}).click()
  const title=name=>p.getByRole('heading',{name,exact:true}).first().waitFor()
  const sync=async()=>await (await fetch(base+'/api/v1/sync?since=0')).json()
  const capture=async name=>{
    if(process.env.RF_TEST_CAPTURE) await p.screenshot({path:join(process.env.RF_TEST_CAPTURE,name+'.png')})
  }
  const credentials=new Map()
  async function login(who) {
    await p.getByLabel('Uživatelské jméno').fill(who)
    await p.getByLabel('Heslo správce').fill(credentials.get(who))
    await p.getByLabel('Jednorázový kód').fill(issueOtp(dbPath,who))
    await click('Přihlásit se')
    await title('Přehled správy')
  }
  async function logout() {
    await click('Odhlásit se')
    await title('Správa průvodce')
  }
  async function approve(partial=false) {
    await nav('Návrhy a revize')
    await p.getByText('Ověřil/a jsem zdroje',{exact:false}).locator('input').check()
    await click('Schválit')
    await byButton('Vydat').waitFor()
    await p.getByText('Ověřil/a jsem zdroje',{exact:false}).locator('input').check()
    if(partial) await p.getByRole('checkbox',{name:'Popis',exact:true}).uncheck()
    await click('Vydat')
    await p.locator('.badge').filter({hasText:'Vydáno'}).first().waitFor()
  }
  try {
    assert.equal((await sync()).items.length,0)
    for(const path of ['/admin/admin.test.mjs','/admin/tests/browser.mjs','/admin/PLAN.md'])
      assert.equal((await fetch(base+path)).status,404)
    for(const name of ['testauthor','testreview']) credentials.set(name,createStaff(dbPath,name,'owner'))
    await p.goto(base+'/admin/')
    await capture('login')
    await login('testauthor')
    await capture('empty')
    await nav('Katalog')
    await click('+ Oblast')
    await p.locator('[name=name]').fill('Testovací oblast')
    await p.locator('[name=source]').fill('Testovací podklad')
    await p.locator('[name=proof]').fill('private-test-proof')
    await p.locator('[name=checkedAt]').fill('2025-03-01T10:00')
    await p.getByLabel('Zobrazení',{exact:true}).check()
    await p.getByLabel('Export',{exact:true}).check()
    await capture('editor')
    await click('Porovnat změny')
    await p.getByLabel('Důvod změny').fill('Kontrola procesu')
    await p.getByLabel(/Ověřil.a jsem skutečný/).check()
    await click('Uložit návrh')
    await click('Předat ke kontrole')
    await p.locator('.badge').filter({hasText:'Ke kontrole'}).waitFor()
    assert.equal(await byButton('Schválit').count(),0)
    assert.equal((await sync()).items.length,0)
    await logout()
    await login('testreview')
    await approve()
    const published=(await sync()).items
    assert.equal(published.length,1)
    assert.equal(published[0].name,'Testovací oblast')
    assert.ok(!JSON.stringify(published).includes('private-test-proof'))
    const area=published[0].id
    await nav('Export')
    await p.getByRole('checkbox',{name:/Testovací oblast/}).check()
    await p.getByLabel('Účel přenosu').fill('Kontrola rozsahu')
    await p.getByLabel('Heslo správce').fill(credentials.get('testreview'))
    await p.getByLabel('Jednorázový kód').fill(issueOtp(dbPath,'testreview'))
    await click('Prověřit a připravit JSON')
    await byButton('Stáhnout ověřený výběr').waitFor()
    assert.ok(!(await p.locator('main').innerText()).includes('private-test-proof'))
    // Build the remainder of an isolated tree through the shared, authenticated API.
    const staff=async username=>{
      const {token}=await (await fetch(base+'/api/v1/admin/login',{method:'POST',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password:credentials.get(username),otp:issueOtp(dbPath,username)})})).json()
      return async (path,body={})=>{
        const r=await fetch(base+'/api/v1/admin'+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)})
        assert.equal(r.status,200)
        return r.json()
      }
    }
    const author=await staff('testauthor'), reviewer=await staff('testreview')
    let parentId=area
    for(const kind of ['sector','rock','route']) {
      const item={...published[0],parentId,kind,id:'fixture-'+kind,name:'Položka '+kind,revision:0,proof:'test-only'}
      const {id}=await author('/drafts',{item,reason:'Isolated test'})
      await author('/drafts/'+id+'/submit')
      await reviewer('/drafts/'+id+'/approve')
      await reviewer('/drafts/'+id+'/publish')
      parentId=item.id
    }
    await click('Obnovit data')
    await nav('Katalog')
    await p.locator('.tree').filter({hasText:'Položka route'}).click()
    await p.locator('[name=length]').fill('18')
    await p.locator('[name=description]').fill('Vynechaná hodnota')
    await click('Porovnat změny')
    await p.getByRole('checkbox',{name:'Popis',exact:true}).check()
    await p.getByLabel('Důvod změny').fill('Kontrola oddělených polí')
    await p.getByLabel(/Ověřil.a jsem skutečný/).check()
    await click('Uložit návrh')
    await click('Předat ke kontrole')
    await p.locator('.badge').filter({hasText:'Ke kontrole'}).waitFor()
    await logout()
    await login('testauthor')
    await approve(true)
    const changed=(await sync()).items.find(v=>v.kind==='route')
    assert.equal(changed.length,18)
    assert.equal(changed.description,undefined)
    assert.equal(changed.protection,undefined)
    await nav('Fotografie a topo')
    await click('Přidat podklad')
    assert.equal(await p.getByLabel('Vybrat podklad').isDisabled(),true)
    await click('Zrušit úpravu podkladu')
    await nav('Omezení')
    await click('Přidat omezení')
    await p.getByText('Trvání podle zdroje').waitFor()
    assert.equal(await p.getByLabel('Podklady ověřeny').isDisabled(),true)
    await nav('Přehled')
    credentials.set('testmod',createStaff(dbPath,'testmod','moderator',area))
    const {token}=await (await fetch(base+'/api/v1/register',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({username:'testreporter',password:crypto.randomUUID()})})).json()
    const result=await fetch(base+'/api/v1/reports',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
      body:JSON.stringify({type:'correction',itemId:area,field:'name',value:'Jiné jméno',source:'Zkouška',reason:'Test hlášení'})})
    assert.equal(result.status,200)
    await logout()
    await login('testmod')
    assert.equal(await p.locator('nav').getByText('Import').count(),0)
    await nav('Moderace')
    await p.getByRole('combobox',{name:'Rozhodnutí',exact:true}).selectOption('forwarded')
    await p.getByLabel('Interní odůvodnění').fill('Ověřit u zdroje')
    await click('Uložit rozhodnutí')
    await p.locator('.badge').filter({hasText:'Předáno správci'}).waitFor()
    assert.equal((await sync()).items[0].name,published[0].name)
    await logout()
    await login('testauthor')
    await nav('Role a přístup')
    const mod=p.locator('section').filter({has:p.getByRole('heading',{name:'testmod'})})
    await mod.getByRole('combobox',{name:'Role',exact:true}).selectOption('disabled')
    await mod.getByLabel('Důvod').fill('Konec zkoušky')
    await mod.getByLabel('Heslo správce').fill(credentials.get('testauthor'))
    await mod.getByLabel('Jednorázový kód').fill(issueOtp(dbPath,'testauthor'))
    await mod.getByRole('button',{name:'Změnit pověření'}).click()
    await mod.locator('.badge').filter({hasText:'Pozastaveno'}).waitFor()
    await nav('Katalog')
    await p.locator('.tree').filter({hasText:'Testovací oblast'}).click()
    await p.getByLabel('Důvod',{exact:true}).fill('Stažení')
    await click('Archivovat podstrom')
    await title('Archiv')
    assert.equal((await sync()).items.length,0)
    await p.locator('section').filter({has:p.getByRole('heading',{name:'Testovací oblast'})}).getByRole('button',{name:'Připravit obnovu'}).click()
    assert.equal(await p.locator('[name=proof]').inputValue(),'')
    assert.equal(await p.getByLabel('Zobrazení',{exact:true}).isChecked(),false)
    await p.setViewportSize({width:390,height:844})
    await capture('compact')
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390)
    await click('Nabídka')
    await nav('Import')
    await title('Import katalogu')
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390)
    assert.deepEqual(errors,[])
    // Also open the ordinary (no seed) entry. Never use a user's registry or database.
    const emptyPath=join(dir,'empty.sqlite')
    const empty=createServer({dbPath:emptyPath,registry:null})
    empty.listen(0,'127.0.0.1')
    await once(empty,'listening')
    try {
      const strictBase='http://127.0.0.1:'+empty.address().port
      const password=createStaff(emptyPath,'emptyowner','owner')
      await p.setViewportSize({width:1366,height:900})
      await p.goto(strictBase+'/admin/')
      await p.getByLabel('Uživatelské jméno').fill('emptyowner')
      await p.getByLabel('Heslo správce').fill(password)
      await p.getByLabel('Jednorázový kód').fill(issueOtp(emptyPath,'emptyowner'))
      await click('Přihlásit se')
      await title('Přehled správy')
      await p.getByText(/Vydání vyžaduje externí/).waitFor()
      assert.equal(await p.locator('nav').getByText(/Import|Fotografie|Export/).count(),0)
      await nav('Katalog')
      await click('+ Oblast')
      assert.equal(await p.locator('[name=expiresAt]').getAttribute('required'),'')
      assert.deepEqual((await (await fetch(strictBase+'/api/v1/sync')).json()).items,[])
      await logout()
    } finally {await new Promise(resolve=>empty.close(resolve))}
    assert.deepEqual(errors,[])
  } catch(e) {
    console.error(await p.locator('#notice').allInnerTexts(),errors)
    await capture('failure')
    throw e
  } finally {
    await browser.close()
    await new Promise(resolve=>server.close(resolve))
  }
})
