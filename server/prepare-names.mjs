// Read an existing, separately licensed Overpass snapshot. Never fetch data or issue approvals.
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,statSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {check} from './db.mjs'
import {verifyIndex} from './names.mjs'

const key=r=>r.type+'/'+r.id
export function project(elements,exclude,digest){
  const selection=elements.filter(r=>['area','crag','route_bottom'].includes(r.tags?.climbing)&&!exclude.includes(key(r)))
  const parents=new Map()
  for(const r of selection){
    for(const child of r.members||[]){
      const id=child.type+'/'+child.ref
      if(!parents.has(id))parents.set(id,[])
      parents.get(id).push(key(r))
    }
  }
  const rows=selection.map(r=>{
    const osm_id=key(r),kind=r.tags.climbing
    const parent=parents.get(osm_id)||[]
    check(parent.length===(kind==='area'?0:1))
    return {osm_id,kind,parent_osm_id:parent[0]??null,name:r.tags.name,
      source_url:'https://www.openstreetmap.org/'+osm_id,version:r.version,
      last_changeset:r.changeset,last_edit:r.timestamp}
  }).sort((a,b)=>a.osm_id<b.osm_id?-1:1)
  check(createHash('sha256').update(JSON.stringify(rows)).digest('hex')===digest)
  return rows
}
if(import.meta.main){
  try{
    const [snapshot,registry,...exclude]=process.argv.slice(2)
    check(statSync(snapshot).size<16*1024*1024&&statSync(registry).size<=16384)
    const raw=JSON.parse(readFileSync(snapshot)),g=JSON.parse(readFileSync(registry))
    check(raw.osm3s.timestamp_osm_base===g.snapshotAt)
    const bytes=Buffer.from(JSON.stringify(project(raw.elements,exclude,g.reviewSha256)))
    const result=verifyIndex(g,bytes,true)
    writeFileSync(join(dirname(registry),'names.odbl.json'),bytes,{flag:'wx',mode:0o600})
    console.log(JSON.stringify(result))
  }catch{console.error('Zápis zamítnut. Ověřte snímek, výběr, nezávislou kontrolu a volný cíl.');process.exitCode=1}
}
