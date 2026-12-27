// Optional, read-only local ODbL name lookup. No connection to the guide's DB or its grants.
import {createHash} from 'node:crypto'
import {lstatSync,readFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {check,object} from './db.mjs'

const source='https://www.openstreetmap.org/copyright'
const positive=n=>Number.isSafeInteger(n)&&n>0
const exact=(v,keys)=>object(v)&&Object.keys(v).sort().join(' ' )===keys.split(' ').sort().join(' ')
const title=s=>typeof s==='string'&&s===s.trim()&&s.length>0&&s.length<=120&&!/[\p{C}<>@]|:\/\//u.test(s)
function read(path,max){
  const info=lstatSync(path)
  check(info.isFile()&&info.size<=max)
  return readFileSync(path)
}
export function verifyIndex(g,bytes,summary=false){
  check(exact(g,'use license source snapshotAt checkedAt until snapshotSha256 reviewSha256 count references'))
  check(g.use==='local-osm-name-index-v1'&&g.license==='ODbL-1.0'&&g.source===source)
  const from=Date.parse(g.checkedAt),until=Date.parse(g.until)
  check(Date.parse(g.snapshotAt)<=from&&from<=Date.now()&&Date.now()<until&&until-from<=30*86400000)
  check(Array.isArray(g.references)&&g.references.length<=20)
  for(const entry of g.references){
    check(exact(entry,'query url')&&title(entry.query)&&typeof entry.url==='string')
    check(/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}\/[a-zA-Z0-9_/-]{1,160}$/.test(entry.url))
  }
  check(bytes.length<=2*1024*1024)
  const revision=createHash('sha256').update(bytes).digest('hex')
  check(revision===g.snapshotSha256&&revision===g.reviewSha256)
  const rows=JSON.parse(bytes)
  check(Array.isArray(rows)&&rows.length===g.count&&positive(g.count)&&g.count<=5000)
  const index=new Map(),areas=new Map()
  for(const r of rows){
    check(exact(r,'osm_id kind parent_osm_id name source_url version last_changeset last_edit'))
    check(['area','crag','route_bottom'].includes(r.kind)&&title(r.name)&&!index.has(r.osm_id))
    const pattern=r.kind==='route_bottom'?/^node\/[1-9]\d{0,15}$/:/^relation\/[1-9]\d{0,15}$/
    check(typeof r.osm_id==='string'&&pattern.test(r.osm_id)&&r.source_url==='https://www.openstreetmap.org/'+r.osm_id)
    check(positive(r.version)&&positive(r.last_changeset)&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(r.last_edit)&&Date.parse(r.last_edit)<=Date.parse(g.snapshotAt))
    index.set(r.osm_id,r)
    if(r.kind==='area'){
      check(r.parent_osm_id===null)
      areas.set(r.osm_id,{area:r.osm_id,crags:0,bottoms:0})
    }
  }
  for(const r of rows){
    if(r.kind==='area')continue
    const parent=index.get(r.parent_osm_id)
    check(parent?.kind===(r.kind==='crag'?'area':'crag'))
    if(r.kind==='crag')areas.get(r.parent_osm_id).crags++
    else areas.get(parent.parent_osm_id).bottoms++
  }
  check(areas.size>0)
  const result={revision,until:g.until,checkedAt:g.checkedAt,snapshotAt:g.snapshotAt,counts:[...areas.values()]}
  return summary?result:{...result,rows,references:g.references,source,attribution:'© OpenStreetMap contributors',
    license:g.license,licenseUrl:'https://opendatacommons.org/licenses/odbl/1-0/'}
}
export function localIndex(registry,summary=false){
  return verifyIndex(JSON.parse(read(registry,16384)),read(join(dirname(registry),'names.odbl.json'),2*1024*1024),summary)
}
export function localNames(req,registry,search){
  check(registry&&req.method==='GET'&&['','?summary=1'].includes(search),404)
  check(['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)&&
    !Object.keys(req.headers).some(key=>/^(?:forwarded|x-forwarded-|via$|x-real-ip$)/.test(key)),404)
  try{return localIndex(registry,!!search)}catch{check(false,404)}
}
if(import.meta.main){
  try{console.log(JSON.stringify(localIndex(process.env.RF_NAMES_REGISTRY,true)))}
  catch{console.error('Rejstřík není dostupný nebo nelze ověřit původ, rozsah či platnost.');process.exitCode=1}
}
