import test from 'node:test'
import assert from 'node:assert/strict'
import * as personal from './personal.mjs'

const entry={id:'a',routeId:'r',note:'Soukromá poznámka',tags:'projekt',date:'2032-02-01',type:'Pokus'}
test('Sdílení neobsahuje poznámky, souřadnice ani nedovolené položky',()=>{
  const routes=[{id:'r',name:'Mrakotoč',rights:{share:true},...entry,lat:50},{name:'Skrytá'}]
  const shared=personal.selection(routes,'Plán')
  assert.match(shared,/Mrakotoč/)
  assert.equal(shared.includes(entry.note),false)
  assert.doesNotMatch(shared,/50|Skrytá/)
})
test('Obnova rozlišuje přesnou duplicitu a konfliktní verzi',()=>{
  const restored=personal.merge([entry],[entry,{...entry,note:'jinak'}])
  assert.equal(restored.same,1)
  assert.equal(restored.conflicts.length,1)
  assert.equal(restored.entries.length,2)
  assert.notEqual(restored.entries[0].id,restored.entries[1].id)
  assert.throws(()=>personal.merge([entry],[{...entry,note:{}}]))
})
test('Počítá samostatné dny, přelezy i pokusy a vyřadí nedatované záznamy',()=>{
  assert.deepEqual(personal.stats([entry,{...entry,type:'Přelez'},{...entry,date:''},{...entry,date:'2031-02-01'}],'2032'),{days:1,sends:1,attempts:1,undated:1})
})
test('Přenos zápisů ponechá vlastní fotky pouze v telefonu',()=>{
  assert.deepEqual(personal.transfer([{...entry,photo:'místní',other:'x'}]),[entry])
})
