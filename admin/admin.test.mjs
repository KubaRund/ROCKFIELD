import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as form from './form.mjs'
import * as api from './api.mjs'

test('a closed admin session cancels requests before any workspace data can be returned',async()=>{
 const session=new AbortController()
 const call=api.client(undefined,'http://127.0.0.1',session.signal)
 session.abort()
 await assert.rejects(call('/workspace'),{name:'AbortError'})
})

test('workflow separates author, editor and publisher permissions',()=>{
 const draft={author:'zdroj',status:'submitted'}
 assert.deepEqual(api.actions({username:'zdroj',role:'owner'},draft),[])
 assert.deepEqual(api.actions({username:'kontrola',role:'reviewer'},draft),['approve','return'])
 assert.deepEqual(api.actions({username:'kontrola',role:'publisher'},{...draft,status:'approved'}),['publish'])
 assert.deepEqual(api.actions({username:'kontrola',role:'editor'},{...draft,status:'approved'}),[])
})
test('workflow API passes JSON in the body and keeps credentials out of the URL',async()=>{
 const {createServer}=await import('node:http')
 const srv=createServer(async(req,res)=>{
   const chunks=[]
   for await(const chunk of req)chunks.push(chunk)
   res.end(JSON.stringify([req.url,req.method,req.headers.authorization,JSON.parse(Buffer.concat(chunks))]))
 })
 await new Promise(done=>srv.listen(0,'127.0.0.1',done))
 try {
   const result=await api.client('unit','http://127.0.0.1:'+srv.address().port)('/drafts',{reason:'Úprava'})
   assert.deepEqual(result,['/api/v1/admin/drafts','POST','Bearer unit',{reason:'Úprava'}])
 }finally{srv.close()}
})

const area={id:'a',kind:'area',name:'Mlhory',parentId:null}
const sector={id:'s',kind:'sector',name:'Sedlo',parentId:'a'}
const rock={id:'r',kind:'rock',name:'Žebra',parentId:'s',aliases:['Stěna']}
const route={id:'x',kind:'route',name:'Slunce',grade:'4+',parentId:'r',source:'DEMO',demo:true,revision:3,rights:{online:true}}
Object.assign(route,{verified:true,proof:'test-proof',checkedAt:'2026-01-01T00:00:00.000Z',demo:false})
const items=[area,sector,rock,route]
test('published input must reference verified provenance and cannot contain synthetic data',()=>{
 for(const bad of [{verified:false},{proof:''},{checkedAt:''},{demo:true}])assert.throws(()=>form.validate({...route,...bad}))
})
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
test('topo points use the displayed image area after zoom, not a square frame',()=>{
 assert.deepEqual(form.locatePoint({left:-80,top:21,width:800,height:400},{clientX:120,clientY:221}),[.25,.5])
 assert.throws(()=>form.locatePoint({left:0,top:0,width:0,height:0},{clientX:1,clientY:1}))
})
test('topo edits invalidate verification and retain independent undo state',()=>{
 const original={routeId:'x',points:[[0,1],[1,.5]],verified:true}
 const altered=form.editLine(original,1,[.1,.2])
 assert.deepEqual(original.points[1],[1,.5])
 assert.equal(altered.verified,false)
 assert.deepEqual(altered.points[1],[.1,.2])
 assert.throws(()=>form.editLine(original,0,[-1,0]))
})
test('restoration of an old version does not grant withdrawn rights or reuse its photo proof',()=>{
 const old={...rock,verified:true,proof:'historical',checkedAt:'2026-01-01',rights:{online:true},photos:[{source:'old'}]}
 const next=form.fromHistory(old,7)
 assert.deepEqual(next.rights,{online:false,offline:false,print:false,share:false})
 assert.equal(next.revision,7)
 assert.equal(next.verified,false)
 assert.equal(next.photos.length,0)
 assert.equal(next.proof,'')
 assert.equal(old.photos.length,1)
})
test('visual changes identify only the field that changed including null removal',()=>{
 assert.deepEqual(form.changed(route,{...route,grade:null}),['grade'])
 assert.deepEqual(form.changed(route,structuredClone(route)),[])
})
test('review compares the attached image and draft lines without loading arbitrary URLs',()=>{
 const photo={alt:'<title>',src:'data:image/png;base64,AA==',lines:[{routeId:'x',points:[[0,.1],[1,.8]],verified:false}]}
 assert.match(form.reviewImage(photo),/points="0,100 1000,800"/)
 assert.doesNotMatch(form.reviewImage(photo),/<title>/)
 assert.doesNotMatch(form.reviewImage({...photo,src:'https://example.invalid'}),/<img/)
})
test('review groups preserve grade, location, provenance and topo dependencies',()=>{
 const before={...route,grade:'4'}
 const item={...before,grade:'4+',scale:'A',length:18,lat:30,lon:20,parentId:'b',photos:[]}
 const draft={item,before,status:'submitted'}
 const groups=form.reviewGroups(draft)
 assert.deepEqual(groups.find(g=>g.includes('grade')).sort(),['grade','scale'])
 assert.deepEqual(groups.find(g=>g.includes('lat')).sort(),['lat','lon'])
 const proofChange=form.reviewGroups({...draft,item:{...before,length:24,source:'test',proof:'new'}})
 assert.equal(proofChange.length,1)
 assert.deepEqual(proofChange[0].sort(),['length','proof','source'])
 assert.deepEqual(groups.find(g=>g.includes('parentId')).sort(),['parentId','photos'])
 assert.deepEqual(form.reviewGroups({...draft,status:'approved',approvedFields:['length']}),[['length']])
 assert.deepEqual(form.reviewGroups({...draft,before:null}),[])
 assert.deepEqual(form.reviewPreview(draft,['length']),{...before,length:18})
})
test('JSON export requires explicit rights along the full chain and consent to what will be downloaded',()=>{
 const copy=items.map(i=>({...i,rights:{export:true}}))
 assert.equal(form.exportable(copy[3],items),false)
 assert.equal(form.exportable(copy[3],copy),true)
 assert.equal(form.exportable(copy[3],copy.slice(1)),false)
 assert.equal(form.exportable({...copy[3],rights:{}},copy),false)
 assert.throws(()=>form.exportText({version:1,items:[{...copy[3],proof:'private'}]},['x']))
 assert.throws(()=>form.exportText({version:1,items:[{...copy[3],photos:[{}]}]},['x']))
 assert.throws(()=>form.exportText({version:1,items:[copy[0]]},['x']))
 const result=form.exportText({version:1,items:[copy[0]]},['a'])
 assert.equal(JSON.parse(result).items[0].id,'a')
})
test('upcoming public payload increments revision and removes restricted coordinates and private evidence',()=>{
 const next=form.reviewPayload({...route,lat:50.1234,lon:14.1234,visibility:'hidden'})
 assert.equal(next.revision,4)
 assert.ok(!('lat' in next || 'lon' in next || 'proof' in next))
})
test('public payload applies earlier parent expiry and removes unsupported optional fields',()=>{
 const next=form.reviewPayload({...route,rights:{...route.rights,export:false},expiresAt:'2040-01-01T00:00:00Z',order:null},[{...rock,expiresAt:'2039-01-01T00:00:00Z'}])
 assert.equal(next.expiresAt,'2039-01-01T00:00:00.000Z')
 assert.ok(!('export' in next.rights || 'order' in next))
})
test('unsafe text in catalogue does not become markup',()=>{
 assert.equal(form.esc('<"A&B">'), '&lt;&quot;A&amp;B&quot;&gt;')
})
