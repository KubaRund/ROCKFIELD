// Isolated synthetic fixtures for automated tests only.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as api from './api.mjs'
import * as form from './form.mjs'
import {digest} from '../data-quality/catalog.mjs'

const rights={online:true,offline:false,print:false,share:false}
const checkedAt='2020-01-01T10:00:00.000Z'
const expiresAt=new Date(Date.now()+3600_000).toISOString()
const meta={source:'CC0-1.0 · T',proof:'INTERNAL',verified:true,checkedAt,expiresAt,rights}
const rock={...meta,kind:'rock',id:'r',parentId:'s',name:'T',revision:2,demo:false}
const routes=[{...rock,id:'c',parentId:'r',kind:'route'}]
const photo={...meta,author:'T',license:'CC0-1.0',alt:'T',id:'p',
  src:'data:image/jpeg;base64,/9j/2Q==',lines:[{routeId:'c',points:[[0,1],[1,0]],verified:true}]}
delete photo.checkedAt
delete photo.expiresAt

test('grants are opt-in and limited to the responsible roles',()=>{
  assert.equal(api.permits({},'owner','media'),false)
  assert.equal(api.permits({restricted:true},'owner','import'),false)
  const state={restricted:true,capabilities:{import:true,export:true,media:true,packages:true}}
  assert.equal(api.permits(state,'editor','import'),false)
  assert.equal(api.permits(state,'moderator','media'),false)
  assert.equal(api.permits(state,'editor','media'),true)
  assert.equal(api.permits(state,'owner','export'),true)
  assert.equal(api.permits(state,'owner','packages'),true)
  assert.deepEqual(api.actions({username:'a',role:'publisher'},{author:'a',status:'draft'}),[])
})
test('media author must supply provenance and rights covering each use and line',()=>{
  const validate=p=>form.validateSubmission({...rock,photos:[p]},routes,true)
  assert.doesNotThrow(()=>validate(photo))
  for(const patch of [{license:'X'},{source:''},{source:'CC0-1.0 · X'},
    {proof:''},{verified:false},{rights:{...rights,offline:true}},
    {lines:[{...photo.lines[0],verified:false}]},{lines:[{...photo.lines[0],routeId:'other'}]}]){
    assert.throws(()=>validate({...photo,...patch}))
  }
  assert.throws(()=>form.validateSubmission({...rock,expiresAt:null},routes,true))
  assert.throws(()=>form.validateSubmission({...rock,expiresAt:checkedAt},routes,true))
})
test('public review separates text from media without disclosing either proof',()=>{
  const item={...rock,photos:[photo]}
  const reviewed=form.reviewPayload(item,routes)
  assert.equal(reviewed.revision,3)
  assert.equal(reviewed.photos,undefined)
  const [image]=form.mediaPayload(item,routes)
  assert.equal(image.src,photo.src)
  assert.deepEqual(image.lines,photo.lines)
  assert.equal('proof' in image,false)
  assert.equal(JSON.stringify(reviewed).includes('INTERNAL'),false)
  assert.equal(item.photos[0].proof,'INTERNAL')
  assert.deepEqual(form.mediaPayload(item,[])[0].lines,[])
  assert.deepEqual(form.mediaPayload({...item,expiresAt:checkedAt},routes),[])
  assert.equal(form.reviewPayload({...item,expiresAt:checkedAt},routes).photos,undefined)
})
test('strict import preserves expiration, stops unconfirmed uses and never transfers attachments',()=>{
  const table=api.parseCSV('id;typ;název\na;oblast;T',';')
  const compare=(opts,records=[])=>api.reviewRows(table,api.mapHeaders(table.headers),records,
    {...meta,strict:true,...opts})
  const [selected]=api.selectedItems(compare({}),[{row:2}])
  assert.equal(selected.expiresAt,expiresAt)
  assert.throws(()=>compare({expiresAt:null}))
  assert.throws(()=>compare({expiresAt:checkedAt}))
  for(const patch of [{photos:[photo]},{rights:{...rights,export:true}}]){
    const [row]=compare({},[{...selected,name:'Old',revision:1,...patch}])
    assert.equal(row.status,'conflict')
  }
})
test('preflight fingerprints cover private intake, public revision and each authorized route version',async()=>{
  const item={...rock,photos:[photo]}
  const result=await form.preflight(item,routes)
  const {proof,...image}=photo
  assert.equal(result.intakeSha256,digest(item))
  assert.equal(result.sha256,digest(form.reviewPayload(item)))
  assert.equal(result.media[0].sha256,digest(image))
  assert.equal(result.media[0].topoSha256,digest([{...photo.lines[0],revision:2}]))
  assert.equal(JSON.stringify(result).includes('INTERNAL'),false)
})
test('package actions target a known version and require a reason and the correct previous state',()=>{
  const status={version:7,paused:false,withdrawn:false}
  assert.deepEqual(api.packageRequest(status,'pause',' review '),{version:7,action:'pause',reason:'review'})
  assert.throws(()=>api.packageRequest(status,'pause','  '))
  assert.throws(()=>api.packageRequest(status,'resume','reason'))
  assert.throws(()=>api.packageRequest({...status,version:null},'verify','reason'))
  assert.throws(()=>api.packageRequest({...status,paused:true},'pause','reason'))
})
test('moderation passes the observed revision and role expiry is explicit UTC',()=>{
  assert.deepEqual(api.reportChange({revision:2},'waiting','review'),{revision:2,status:'waiting',comment:'review'})
  assert.equal(api.reportChange({},'resolved','review').revision,0)
  assert.throws(()=>api.reportChange({},'rejected',' '))
  const dated={role:'moderator',areaId:'a',expiresAt:expiresAt.slice(0,16)}
  assert.equal(api.roleChange(dated).expiresAt,expiresAt.slice(0,16)+':00.000Z')
  assert.throws(()=>api.roleChange({...dated,areaId:''}))
  assert.throws(()=>api.roleChange({...dated,expiresAt:checkedAt.slice(0,16)}))
  assert.throws(()=>api.roleChange({...dated,role:'owner'}))
})
