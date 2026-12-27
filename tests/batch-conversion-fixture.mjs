// Synthetic isolated fixtures. No actual catalogue, sources, approval or staff.
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {setup} from '../server/fixtures.mjs'
import {items,at,citation,grant} from '../data-quality/tests/fixtures/synthetic.mjs'
import {digest} from '../data-quality/catalog.mjs'
import {reviewPayload} from '../admin/form.mjs'

const original={id:'prior',label:'T-old',kind:'route',type:'multi',choices:['T-first','T-second'],filter:true,revision:1}
const target={id:'next',label:'T-new',kind:'route',type:'choice',choices:['T-first','T-other'],filter:false,revision:1,areaId:'a'}
const metric={id:'metres',label:'T-m',kind:'route',type:'number',unit:'m',filter:true,revision:1}
const alternate={...metric,id:'centimetres',label:'T-cm',unit:'cm'}
const scale={id:'levels',label:'T-scale',kind:'route',type:'scale',source:citation,choices:['T1','T2'],revision:1,filter:false}
const attr=(definition,value)=>({definition,value,verified:true,source:citation,checkedAt:at})
export const preview='/definitions/batch/preview'
export const commit='/definitions/batch'
export const scope={areaId:'a',from:'prior',to:'next'}
export const entry=(id,value='T-first')=>({id,revision:1,value,verified:true,source:citation,proof:grant.evidence,checkedAt:at})
export const selected=id=>({id,resolution:'T-reviewed'})
export const confirm=(proposal,stamp,ids)=>({proposal,stamp,reason:'T-reason',confirmed:true,selected:ids.map(selected)})
export async function scenario(t){
  const dir=mkdtempSync(join(tmpdir(),'rf-batch5-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const registry=join(dir,'private.json')
  const {client,staff,base,dbPath}=await setup(t,undefined,{registry})
  const owner=await staff('writer'),a=owner.call,b=(await staff('checker')).call
  const expiresAt=new Date(Date.now()+3600000).toISOString()
  const records=items.map(({restrictions,...row})=>({...row,revision:0,expiresAt,proof:grant.evidence}))
  const route=records[3]
  route.attributes=[attr(original,original.choices),attr(metric,0)]
  records.push({...route,id:'d',name:'T-D',attributes:[attr(original,['T-second']),attr(metric,5)]},
    {...route,id:'e',name:'T-E',attributes:[...route.attributes,attr(target,'T-first')]},
    {...records[0],id:'z',name:'T-Z'})
  const put=rows=>writeFileSync(registry,JSON.stringify(rows.map(row=>({...grant,id:row.id,
    scope:row.kind==='area'?row.id:'a',until:expiresAt,reviewer:'checker',sha256:digest(reviewPayload(row,rows))}))))
  put(records)
  const define=(definition,revision=0)=>a('/definitions',{definition,revision,reason:'test'})
  for(const definition of [original,metric,alternate,scale])await define(definition)
  for(const item of records){
    const {id}=await a('/drafts',{item,reason:'test'})
    const path='/drafts/'+id+'/'
    await a(path+'submit',{})
    await b(path+'approve',{})
    await b(path+'publish',{})
    if(item.id==='a')await define(target)
  }
  const get=client()
  const version=(await get('/sync')).version
  const proposal={...scope,version,fromRevision:1,toRevision:1,entries:[entry('c'),entry('d','T-other')]}
  return {a,b,base,staff,owner,get,put,records,dbPath,define,version,proposal,alternate}
}
