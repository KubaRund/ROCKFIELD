import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as form from './form.mjs'

const area={id:'a',kind:'area',name:'Mlhory',parentId:null}
const sector={id:'s',kind:'sector',name:'Sedlo',parentId:'a'}
const rock={id:'r',kind:'rock',name:'Žebra',parentId:'s',aliases:['Stěna']}
const route={id:'x',kind:'route',name:'Slunce',grade:'4+',parentId:'r',source:'DEMO',demo:true,revision:3,rights:{online:true}}
const items=[area,sector,rock,route]
const csv='id;name;length\r\nx;"Mezi; listy";15,5\r\ny;Jiná;21'
test('UTF-8 CSV respects quoted separators, decimal comma and explicit unique selection',()=>{
 const rows=form.readCSV(csv,';')
 assert.deepEqual(rows[0],{id:'x',name:'Mezi; listy',length:15.5})
 assert.deepEqual(form.selectRows(rows,[]),[])
 assert.equal(form.selectRows(rows,[1,1,0,0]).length,2)
})
test('CSV refuses private fields, incomplete quotes, formulas and duplicate headers',()=>{
 for(const data of ['id;journal\nx;y','id;name\nx;"x','id;name\nx;  =1','id;id\nx;x'])assert.throws(()=>form.readCSV(data,';'))
})
test('tree scope and search preserve headings, never invent a position',()=>{
 assert.deepEqual(form.branch(items,'s').map(i=>i.id),['s','r','x'])
 assert.equal(form.matches(rock,'stena'),true)
 assert.equal(form.matches(route,'4-'),false)
 assert.equal(form.matches(route,'4+'),true)
})
test('import preview preserves omitted values, detects identical and ambiguous names',()=>{
 const preview=form.compare([{id:'x',length:24},{id:'x2',kind:'route',parentId:'r',name:'slunce'},{id:'x',grade:'4+'}],items)
 assert.equal(preview[0].item.grade,'4+')
 assert.equal(preview[0].item.length,24)
 assert.equal(preview[1].blocked,true)
 assert.equal(preview[2].blocked,true)
 assert.equal(form.compare([{id:'x',length:24},{id:'x',length:22}],items)[0].blocked,true)
})
test('invalid length, reversed restriction and half a coordinate stop submission',()=>{
 assert.throws(()=>form.validate({...route,length:-2}))
 assert.throws(()=>form.validate({...route,restrictions:[{text:'A',source:'B',from:'2030-01-02',until:'2030-01-01'}]}))
 assert.throws(()=>form.validate({...route,kind:'rock',lat:49}))
 assert.doesNotThrow(()=>form.validate(route))
})
test('topo edits invalidate verification and retain independent undo state',()=>{
 const original={routeId:'x',points:[[0,1],[1,.5]],verified:true}
 const altered=form.editLine(original,1,[.1,.2])
 assert.deepEqual(original.points[1],[1,.5])
 assert.equal(altered.verified,false)
 assert.deepEqual(altered.points[1],[.1,.2])
 assert.throws(()=>form.editLine(original,0,[-1,0]))
})
test('visual changes identify only the field that changed including null removal',()=>{
 assert.deepEqual(form.changed(route,{...route,grade:null}),['grade'])
 assert.deepEqual(form.changed(route,structuredClone(route)),[])
})
test('unsafe text in catalogue does not become markup',()=>{
 assert.equal(form.esc('<"A&B">'), '&lt;&quot;A&amp;B&quot;&gt;')
})
