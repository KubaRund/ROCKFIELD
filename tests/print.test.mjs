// Synthetic records, approvals and diary entry. Only the isolated automated test uses these.
import assert from 'node:assert/strict'
import test from 'node:test'
import {createRequire} from 'node:module'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {setup} from '../server/fixtures.mjs'
import {items,grant,citation} from '../data-quality/tests/fixtures/synthetic.mjs'
import {digest} from '../data-quality/catalog.mjs'
import {reviewPayload} from '../admin/form.mjs'

async function published(t){
  const dir=mkdtempSync(join(tmpdir(),'rf-print-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const registry=join(dir,'private.json')
  const {client,staff,base}=await setup(t,undefined,{registry})
  const author=(await staff('writer')).call,checker=(await staff('checker')).call
  const expiresAt=new Date(Date.now()+3600000).toISOString()
  const records=items.map(({restrictions,...row})=>({...row,revision:0,expiresAt,proof:grant.evidence,
    rights:{...row.rights,print:true,offline:row.kind==='area'}}))
  records[0].restrictions=[{...items[3].restrictions[0],until:expiresAt,reviewAt:expiresAt}]
  records[1].approach='T-start'
  records[2].access='T-access'
  records[3].description='T-description'
  const approvals=records.map(row=>({...grant,id:row.id,rights:row.rights,until:expiresAt,
    reviewer:'checker',sha256:digest(reviewPayload(row,records))}))
  const put=rows=>writeFileSync(registry,JSON.stringify(rows))
  put(approvals)
  for(const item of records){
    const {id}=await author('/drafts',{item,reason:'test'})
    const path='/drafts/'+id+'/'
    await author(path+'submit',{})
    await checker(path+'approve',{})
    await checker(path+'publish',{})
  }
  const get=client()
  const {version}=await get('/sync')
  return {base,version,allow:()=>put(approvals),revoke:id=>put(approvals.filter(a=>a.id!==id))}
}

test('S11 · print from a published guide in an isolated browser',{skip:!process.env.RF_PLAYWRIGHT},async t=>{
  const {chromium}=createRequire(import.meta.url)(resolve(process.env.RF_PLAYWRIGHT))
  const {base,version,allow,revoke}=await published(t)
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME,headless:true})
  t.after(()=>browser.close())
  async function scenario(name,run){
    await t.test(name,async sub=>{
      const p=await browser.newPage({viewport:{width:390,height:844}})
      sub.after(()=>p.close())
      p.setDefaultTimeout(4000)
      const errors=[]
      p.on('pageerror',e=>errors.push(e.message))
      await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort())
      await p.addInitScript(()=>{
        localStorage.setItem('rf.mobile..entries',JSON.stringify([{routeId:'c',date:'',type:'T-try',tags:'T-tags',note:'T-private'}]))
        localStorage.setItem('rf.mobile..theme','"sun"')
        // Count requests to the OS dialog. Actual print rendering runs through page.pdf().
        window.printCount=0
        window.print=()=>window.printCount++
      })
      const button=name=>p.getByRole('button',{name,exact:true})
      await p.goto(base)
      await p.getByText('Katalog · '+version,{exact:true}).waitFor()
      await button('Skály').click()
      await p.locator('.line').filter({hasText:'T-C'}).first().click()
      await p.getByRole('heading',{name:'T-C'}).waitFor()
      assert.match(await p.locator('main').innerText(),/T-private/)
      await run(p,button)
      assert.deepEqual(errors,[])
    })
  }
  async function blank(p){
    await p.emulateMedia({media:'print'})
    assert.equal((await p.locator('body').innerText()).trim(),'')
    assert.equal(await p.locator('img:visible,svg:visible,canvas:visible,dialog:visible').count(),0)
    await p.emulateMedia({media:'screen'})
  }
  await scenario('ordinary print includes neither route, diary, nor open dialogs',async(p,button)=>{
    await blank(p)
    await button('Deník').click()
    await p.getByText('T-private',{exact:false}).first().waitFor()
    await blank(p)
    await button('Upravit').click()
    await p.getByRole('dialog').waitFor()
    await blank(p)
  })
  await scenario('keyboard activation creates one tagged, high contrast, text-only A4 PDF',async(p,button)=>{
    const print=button('Tisk')
    await print.focus()
    await p.keyboard.press('Enter')
    await p.waitForFunction(()=>window.printCount===1)
    await p.emulateMedia({media:'print'})
    const paper=p.getByRole('article')
    const text=await p.locator('body').innerText()
    assert.equal(await paper.getByRole('heading',{level:1,name:'T-C'}).count(),1)
    assert.ok(await paper.getByRole('heading',{level:2}).count()>=2)
    for(const word of ['T-A','T-S','T-R','5-','T-start','T-access','T-description','T-04',
      'Doložené omezení','Neověřeno','Kontrola','Vydání','Bez údaje'])assert.ok(text.includes(word),word)
    assert.ok(text.split(citation).length>=5)
    assert.doesNotMatch(text,/T-private|T-tags|T-try|Přidat|Upravit|topo|foto/i)
    assert.equal(await p.locator('button:visible,img:visible,svg:visible,canvas:visible,details:visible').count(),0)
    assert.ok(await paper.evaluate(node=>[node,...node.querySelectorAll('*')].every(e=>
      getComputedStyle(e).color==='rgb(0, 0, 0)'&&getComputedStyle(e).fontSize.replace('px','')>=16)))
    const pdf=(await p.pdf({format:'A4',tagged:true,printBackground:true})).toString('latin1')
    assert.ok(pdf.startsWith('%PDF-')&&pdf.length>5000)
    assert.match(pdf,/\/StructTreeRoot/)
    assert.match(pdf,/\/S\s*\/H1\b/)
    assert.match(pdf,/\/S\s*\/H2\b/)
    assert.doesNotMatch(pdf,/\/Subtype\s*\/Image/)
    await p.locator('article').waitFor({state:'detached'})
    await blank(p)
  })
  await scenario('return keyboard focus after closing the dialog, discard the sheet on navigation',async(p,button)=>{
    const print=button('Tisk')
    await print.focus()
    await p.keyboard.press('Enter')
    await p.waitForFunction(()=>window.printCount===1)
    await p.evaluate(()=>window.dispatchEvent(new Event('afterprint')))
    await p.waitForFunction(()=>document.activeElement?.textContent==='Tisk',null,{timeout:1200})
    await blank(p)
    await print.click()
    await p.waitForFunction(()=>window.printCount===2)
    await button('Deník').click()
    assert.equal(await p.locator('article').count(),0)
    await blank(p)
  })
  await scenario('leaving the detail while the live check is pending cannot start a print job',async(p,button)=>{
    const pending=Promise.withResolvers()
    await p.route('**/api/v1/sync?*',async r=>pending.resolve({r,response:await r.fetch()}),{times:1})
    const print=button('Tisk')
    await print.evaluate(b=>{window.trigger=b})
    const request=p.waitForRequest('**/api/v1/sync?*')
    await print.click()
    await request
    const {r,response}=await pending.promise
    await button('Deník').click()
    await r.fulfill({response})
    await p.waitForFunction(()=>!window.trigger.disabled)
    assert.equal(await p.evaluate(()=>window.printCount),0)
    await blank(p)
  })
  await scenario('the temporary sheet expires even without afterprint',async(p,button)=>{
    await p.clock.install()
    await button('Tisk').click()
    await p.waitForFunction(()=>window.printCount===1)
    assert.equal(await p.locator('article').count(),1)
    await p.clock.fastForward(31000)
    assert.equal(await p.locator('article').count(),0)
    await blank(p)
  })
  await scenario('revocation of any approval stops printing before periodic refresh',async(p,button)=>{
    for(const row of items){
      revoke(row.id)
      try{
        await button('Tisk').click()
        await p.locator('aside').filter({hasText:/Tisk nelze/}).waitFor()
        await p.waitForFunction(()=>!Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Tisk')?.disabled)
        assert.equal(await p.evaluate(()=>window.printCount),0)
        await blank(p)
      }finally{allow()}
    }
  })
  await scenario('a failed live check, older or modified snapshot cannot print cached text',async(p,button)=>{
    for(const mutate of [null,d=>d.version++,d=>d.version--,d=>d.offline.manifest.targetHash='',
      d=>d.offline.manifest.generatedAt=grant.checkedAt,
      d=>d.items.find(i=>i.kind==='route').description='T-unexpected',
      d=>d.items.find(i=>i.kind==='sector').rights.print=false,
      d=>delete d.items.find(i=>i.kind==='sector').expiresAt,
      d=>d.items.find(i=>i.kind==='rock').expiresAt=grant.checkedAt,
      d=>d.items.find(i=>i.kind==='route').revision++,
      d=>d.items.find(i=>i.kind==='sector').restrictions=[{conflict:true}],
      d=>d.items.splice(d.items.findIndex(i=>i.kind==='rock'),1)]){
      await p.route('**/api/v1/sync?*',async r=>{
        if(!mutate)return r.abort()
        const data=await (await r.fetch()).json()
        mutate(data)
        await r.fulfill({json:data})
      },{times:1})
      await button('Tisk').click()
      await p.waitForFunction(()=>!Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Tisk')?.disabled)
      assert.equal(await p.evaluate(()=>window.printCount),0)
      assert.match(await p.locator('aside').innerText(),/Tisk nelze/)
      await blank(p)
    }
  })
})
