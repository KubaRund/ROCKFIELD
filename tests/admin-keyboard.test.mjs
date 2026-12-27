// Synthetic isolated account. All interactions after page load use the keyboard.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {setup} from '../server/fixtures.mjs'

test('keyboard-only administration: skip navigation, asynchronous focus, persistent errors and correction',
  {skip:!process.env.RF_PLAYWRIGHT},async t=>{
  const {base,staff}=await setup(t,undefined,{})
  const owner=await staff('keyboard_owner')
  const {chromium}=createRequire(import.meta.url)(process.env.RF_PLAYWRIGHT)
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:1366,height:800}})
  page.setDefaultTimeout(7500)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  const key=name=>page.keyboard.press(name)
  const focus=async locator=>{
    await locator.waitFor()
    await page.waitForFunction(el=>document.activeElement===el,await locator.elementHandle())
    const visible=await locator.evaluate(el=>{
      const r=el.getBoundingClientRect()
      const style=getComputedStyle(el)
      return r.top>=0&&r.left>=0&&r.bottom<=innerHeight+1&&r.right<=innerWidth+1&&
        style.outlineStyle!=='none'&&parseFloat(style.outlineWidth)>=2&&
        el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
    })
    if(!visible)assert.fail('Focused control is obscured or has no outline. '+await locator.evaluate(el=>
      JSON.stringify({tag:el.localName,rect:el.getBoundingClientRect(),width:innerWidth,height:innerHeight,
        outline:getComputedStyle(el).outline})))
  }
  const tabTo=async(target,back=false)=>{
    for(let i=0;i<55;i++){
      if(await target.evaluate(el=>document.activeElement===el))return
      await key(back?'Shift+Tab':'Tab')
    }
    assert.fail('control cannot be reached with Tab')
  }
  const username=page.getByLabel('Jméno správce')
  const error=page.getByRole('alert')
  const heading=name=>page.getByRole('heading',{name,exact:true,level:1})
  const button=name=>page.getByRole('button',{name,exact:true})
  await page.goto(base+'/admin/')
  await username.waitFor()
  await key('Tab')
  await focus(username)
  await key('Enter')
  await focus(error)
  assert.match(await error.innerText(),/Jméno správce/)
  await key('Tab')
  await focus(button('Přejít k opravě'))
  await key('Enter')
  await focus(username)
  assert.equal(await username.getAttribute('aria-invalid'),'true')
  for(const value of ['keyboard_owner',owner.password,owner.newOtp()]){
    await page.keyboard.insertText(value)
    await key('Tab')
  }
  assert.equal(await username.getAttribute('aria-invalid'),null)
  await key('Enter')
  await focus(heading('Přehled oblasti'))
  assert.equal(await button('Přehled').getAttribute('aria-current'),'page')
  const skip=page.getByRole('link',{name:'Přejít na obsah'})
  await tabTo(skip,true)
  await focus(skip)
  await key('Enter')
  await focus(heading('Přehled oblasti'))
  await page.setViewportSize({width:390,height:740})
  await tabTo(button('Offline balíčky'),true)
  await focus(button('Offline balíčky'))
  await key('Enter')
  await button('Prověřit balíček').waitFor()
  await focus(heading('Offline balíčky'))
  assert.equal(await button('Offline balíčky').getAttribute('aria-current'),'page')
  assert.ok(await button('Offline balíčky').evaluate(el=>{
    const r=el.getBoundingClientRect()
    return r.left>=0&&r.right<=innerWidth
  }),'rebuilding the navigation must keep the active section in view')
  await tabTo(button('Prověřit balíček'))
  await key('Enter')
  await focus(error)
  assert.match(await error.innerText(),/důvod/)
  await key('Escape')
  const reason=page.getByLabel('Důvod zásahu')
  await focus(reason)
  await page.keyboard.insertText('test')
  await error.waitFor({state:'hidden'})
  await tabTo(button('Katalog'),true)
  await key('Enter')
  await focus(heading('Katalog'))
  await tabTo(button('＋ Přidat položku'))
  await key('Enter')
  await tabTo(button('Uložit návrh'))
  await key('Enter')
  await focus(error)
  await key('Tab')
  await key('Enter')
  await focus(page.getByLabel('Název',{exact:true}))
  assert.deepEqual(errors,[])
})
