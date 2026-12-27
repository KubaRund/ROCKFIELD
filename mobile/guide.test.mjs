import test from 'node:test'
import assert from 'node:assert/strict'
import * as guide from './guide.mjs'

const now = Date.parse("2032-01-02T00:00:00Z")
const rule = {text:'Zákaz vstupu',source:'Ukázka',verified:true,from:'2031-12-01',until:'2032-01-03',checkedAt:'2031-12-02',reviewAt:'2032-01-04'}
test('Aktivní doložené omezení nezmizí ani po expiraci či výpadku',()=>{
  const read=(patch={},online=true)=>guide.notice({...rule,...patch},online,now)
  assert.equal(read().status,'Doložené omezení')
  for(const item of [read({},false),read({until:'2032-01-02'}),read({conflict:true}),read({source:''}),read({reviewAt:null}),read({checkedAt:'2033'})]){
    assert.equal(item.status,'Neověřeno')
    assert.equal(item.text,rule.text)
  }
})
const route={id:'a',kind:'route',parentId:'r',name:'Mrakotoč',grade:'6+',scale:'DEMO',gradeOrder:['6','6+','7-']}
const items=[{kind:'rock',id:'r',name:'Věž',lat:4,lon:5,visibility:'exact'},route,{...route,id:'b',grade:'6'},{...route,id:'c',scale:null}]
test('Hledání v názvu skály zachová diakritiku a přesné znaménko stupně',()=>{
  const list=guide.routes(items,{query:'vez',grades:['DEMO 6+']})
  assert.deepEqual(list.map(i=>i.id),['a'])
  assert.equal(list[0].name,'Mrakotoč')
})
test('Rozsah nikdy nepřenese stupeň mezi stupnicemi',()=>{
  assert.deepEqual(guide.routes(items,{range:['DEMO','6','6+']}).map(i=>i.id),['a','b'])
  assert.equal(guide.routes(items,{range:['DEMO','7','8']}).length,0)
})
test('Skrytá poloha či null nesmí vytvořit značku. Blízké značky se seskupí.',()=>{
  const rock={...items[0],verified:true,checkedAt:'2031-12-01'}
  assert.deepEqual(guide.groups([{...rock,verified:false}],{zoom:1,x:0,y:0}),[])
  assert.deepEqual(guide.groups([rock,{...rock,id:'b'},{...rock,id:'c',visibility:'hidden'},{...rock,id:'d',lat:null}],{zoom:1,x:0,y:0}).map(g=>g.ids),[['r','b']])
})
test('Prázdný soubor nedoplňuje fiktivní mapu a rohy odpovídají výřezu',()=>{
  assert.equal(guide.bounds([]),null)
  const coords=[{...items[0],verified:true,checkedAt:'2031-12-01'}]
  const {west,east}=guide.bounds(coords,{zoom:1,x:0,y:0})
  assert.ok(west<5&&east>5)
})
test('Topo vztáhne pouze doložené linie ke správné skále',()=>{
  const line={verified:true,points:[[0,1],[1,.1]],routeId:'a'}
  const lines=[line,{...line,verified:false},{...line,routeId:'z'},{...line,points:[[-1,0],[0,0]]}]
  assert.deepEqual(guide.validLines({lines},[route]),[line])
})
