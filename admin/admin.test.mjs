// Isolated synthetic fixtures for automated tests only.
import test from 'node:test'
import assert from 'node:assert/strict'
import { allowed, actions, tree, descendants, findItems, changes, compose, validate, canRestore, scope, reviewable, reviewGroups, importBody } from './api.mjs'
import { createApi } from './api.mjs'

const area = {id:'a',kind:'area',name:'Údolí',revision:1,parentId:null,source:'Ověřeno v testu',demo:false,verified:true,checkedAt:'2025-01-01T10:00:00Z',proof:'test-only',
  rights:{online:true,offline:false,print:false,share:false}}
const sector = {...area,id:'s',kind:'sector',name:'Pilíře',parentId:'a'}
const rock = {...area,id:'k',kind:'rock',name:'Tichá věž',parentId:'s'}
const route = {...area,id:'r',kind:'route',parentId:'k',name:'Cesta',aliases:['Stín']}
const items = [route,rock,area,sector]
test('server role boundaries and independent review',()=>{
  const draft={author:'editorA',status:'submitted'}
  assert.deepEqual(actions(draft,{username:'editorA',role:'owner'}),[])
  assert.deepEqual(actions(draft,{username:'someone',role:'reviewer'}),['approve','return'])
  assert.deepEqual(actions({...draft,status:'approved'},{role:'publisher'}),['publish'])
  assert.deepEqual(actions({...draft,status:'draft'},{username:'editorA',role:'editor'}),['submit','delete'])
  assert.equal(allowed('moderator','edit'),false)
  assert.equal(allowed('editor','import'),false)
  assert.equal(allowed('disabled','read'),false)
  assert.equal(allowed('unknown','read'),false)
})
test('scope, tree, alias and accent-free search preserve identity',()=>{
  assert.deepEqual(tree(scope([...items,{...area,id:'b'}],'a')).map(v=>v.id),['a','s','k','r'])
  assert.deepEqual(descendants(items,'k').map(v=>v.id),['r'])
  assert.equal(findItems(items,'ticha vez')[0].id,'k')
  assert.equal(findItems(items,'stin')[0].id,'r')
  assert.deepEqual(scope(items,'unknown'),[])
  assert.doesNotThrow(()=>descendants([{id:'a',parentId:'b'},{id:'b',parentId:'a'}],'a'))
})
test('unknowns stay unknown, linked fields cannot be split',()=>{
  const proposed={...route,grade:'4+',scale:'UIAA',length:18,protection:null}
  const groups=changes(route,proposed)
  assert.deepEqual(groups.map(g=>g.keys).find(k=>k.includes('grade')),['grade','scale','gradeOrder'])
  assert.deepEqual(compose(route,proposed,['length']),{...route,length:18})
  assert.equal(compose(route,proposed,['grade']).scale,'UIAA')
  assert.equal(changes({...rock,lat:0,lon:0},{...rock,lat:null,lon:null}).length,1)
  assert.equal(changes({...route,rights:{...route.rights}},{...route,rights:{print:false,online:true,offline:false,share:false}}).length,0)
})
test('guard wrong parent, partial point, negative length and duplicate ID',()=>{
  for (const bad of [{...rock,demo:true},{...rock,verified:false},{...rock,proof:''},{...area,checkedAt:null},{...rock,lat:2},{...rock,lat:91,lon:0},{...route,parentId:'s'},{...route,length:-1},{...route,revision:0}])
    assert.throws(()=>validate(bad,items))
  assert.doesNotThrow(()=>validate({...rock,lat:0,lon:0,visibility:'hidden'},items))
  assert.equal(canRestore(route,[sector]),false)
  assert.equal(canRestore(route,items),true)
})
test('same selection retains idempotency key and repeated IDs are rejected',()=>{
  const key=items=>importBody(items,{batchId:'test',reason:'DEMO'}).batchId
  const selection=[route,rock]
  assert.equal(selection.length,2)
  assert.equal(key(selection),key(structuredClone(selection)))
  assert.throws(()=>key([route,route]))
})
test('credential is memory-only, scoped to relative admin endpoints and dropped on 401',async()=>{
  const calls=[]
  const api=createApi(async (path,options)=>{
    calls.push({path,options})
    return path.endsWith('/login') ? Response.json({token:'test-only',role:'editor',username:'demo'}) : Response.json({error:'expired'},{status:401})
  })
  const identity=await api.login({})
  assert.equal(identity.token,undefined)
  await assert.rejects(api.request('/state'),{status:401})
  assert.equal(calls[1].options.headers.Authorization,'Bearer test-only')
  await assert.rejects(api.request('/state'))
  await assert.rejects(api.request('https://invalid.invalid/'))
  assert.equal(calls.length,2)
})
test('proof, expiry and disputed restrictions fail closed before release',()=>{
  const past='2024-01-01T00:00:00Z', now=Date.parse('2025-03-01T00:00:00Z'), future='2026-03-01T00:00:00Z'
  const rule={text:'Test',source:'Podklad',from:past,until:future,checkedAt:past,reviewAt:future,verified:true,conflict:false}
  assert.doesNotThrow(()=>reviewable({restrictions:[rule]},now))
  for(const delta of [{verified:false},{conflict:true},{until:null},{reviewAt:past},{until:past},{source:''}])
    assert.throws(()=>reviewable({restrictions:[{...rule,...delta}]},now))
  assert.throws(()=>reviewable({photos:[{verified:true,rights:{online:true}}]}))
  assert.throws(()=>validate({...rock,source:'DEMO'},items))
  assert.throws(()=>validate({...rock,expiresAt:past},items))
  assert.throws(()=>validate({...rock,changedAt:future},items))
})

test('shipped entry contains no built-in images, sample records or client-side identity storage',async()=>{
  const {readFile}=await import('node:fs/promises')
  for(const f of ['index.html','app.mjs','api.mjs','form.mjs','admin.css']) {
    const src=await readFile(new URL(f,import.meta.url),'utf8')
    assert.doesNotMatch(src,/demo\s*:\s*true|data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]{20}|localStorage|sessionStorage|innerHTML|\.sqlite/)
  }
})
test('review and publication retain atomic groups and limit publication to approvals',()=>{
  const item={...route,grade:'5',scale:'A',length:12,description:'Změna'}
  assert.equal(reviewGroups({item,before:null}),null)
  assert.equal(reviewGroups({item:{...item,proof:'another-test'},before:route}),null)
  assert.deepEqual(reviewGroups({item,before:route}),[['grade','scale'],['length'],['description']])
  assert.deepEqual(reviewGroups({item,before:route,approvedFields:['length']}),[['length']])
  assert.deepEqual(reviewGroups({item:{...rock,parentId:'z',restrictions:[],photos:[]},before:rock}),[['parentId','photos','restrictions']])
})
