import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
const policy=await import('../android/assets.mjs').catch(e=>{if(e.code!=='ERR_MODULE_NOT_FOUND')throw e;return {}})
test('no built-in locations or media and no tests in distributable assets',()=>{
  assert.equal(policy.assetAllowed?.('index.html'),true)
  for(const name of ['demo.json','guide.test.mjs','fixtures.mjs','real.png','seed.js','../docs/api.md','.env','map.svg','db.sqlite']){
    assert.equal(policy.assetAllowed(name),false)
  }
  assert.ok(!existsSync(new URL('../mobile/demo.json',import.meta.url)))
  assert.throws(()=>policy.auditAsset('app.mjs','const seed = [{demo:true}]'))
  assert.throws(()=>policy.auditAsset('style.css','x{background:url(data:image/png;base64,ABCD)}'))
})
