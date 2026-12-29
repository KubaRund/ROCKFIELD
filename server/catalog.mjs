import {check,object,text} from './db.mjs'
import {digest} from './auth.mjs'
import {definitions,validateDefinedFields} from './definitions.mjs'

const kinds=['area','sector','rock','route']
const strings=['description','access','approach','descent','orientation','material','grade','scale',
  'protection','surface','terrain','routeType','proof']
const dates=['checkedAt','changedAt','expiresAt']
const numbers=['height','length','inclination','width','order','lat','lon']
const keys=['kind','name','id','parentId','source','demo','verified','revision','rights','aliases',
  'gradeOrder','visibility','photos','restrictions',...strings,...dates,...numbers]
const only=(value,allowed)=>object(value)&&Object.keys(value).every(key=>allowed.includes(key))
export const validId=id=>typeof id==='string' && /^[a-zA-Z0-9_-]{1,80}$/.test(id)
const instant=value=>text(value,40)&&Number.isFinite(Date.parse(value))
const optionalDate=value=>value==null||instant(value)
const rights=r=>only(r,['online','offline','print','share','export']) &&
  (!Object.hasOwn(r,'export')||typeof r.export==='boolean') &&
  ['online','offline','print','share'].every(k=>typeof r[k]==='boolean') && r.online
const list=(items,test,max=100)=>items==null||(Array.isArray(items)&&items.length<=max&&items.every(test))

function restriction(x) {
  return only(x,['text','source','from','until','checkedAt','reviewAt','verified','conflict']) &&
    text(x.text)&&text(x.source)&&[x.from,x.until,x.checkedAt,x.reviewAt].every(optionalDate)&&
    (!x.from||!x.until||Date.parse(x.from)<Date.parse(x.until))&&
    typeof x.verified==='boolean'&&typeof x.conflict==='boolean'&&
    (!x.verified||(!x.conflict&&x.checkedAt&&x.reviewAt&&Date.parse(x.checkedAt)<=Date.now()&&
      Date.parse(x.checkedAt)<Date.parse(x.reviewAt)))
}
function photo(x,it,map,test) {
  check(only(x,['id','src','author','source','license','takenAt','alt','rights','lines','proof','verified'])&&
    validId(x.id)&&text(x.author)&&text(x.license)&&text(x.alt)&&optionalDate(x.takenAt)&&rights(x.rights)&&
    text(x.src,2097152)&&/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(x.src),422,'Neúplný podklad')
  check(test||(x.verified===true&&text(x.proof)),422,'Chybí doklad k fotografii')
  const bytes=Buffer.from(x.src.split(',')[1],'base64')
  const png=x.src.startsWith('data:image/png;')
  const header=png?'89504e470d0a1a0a':'ffd8ff'
  check(bytes.subarray(0,header.length/2).toString('hex')===header)
  // Only accept re-encoded copies. Reject embedded descriptive fields and location metadata.
  if(png) {
    let n=8
    for(;n+12<=bytes.length;) {
      const tag=bytes.toString('latin1',n+4,n+8)
      check(['IHDR','IDAT','IEND','PLTE','tRNS','sRGB','gAMA','pHYs','cHRM'].includes(tag))
      n+=bytes.readUInt32BE(n)+12
      if(tag==='IEND')break
    }
    check(n===bytes.length&&bytes.toString('latin1',n-8,n-4)==='IEND')
  }else{
    check(bytes.subarray(-2).toString('hex')==='ffd9'&&!/\xff[\xe1-\xef\xfe]/.test(bytes.toString('latin1')))
  }
  check(list(x.lines,line=>{
    if(!only(line,['routeId','points','verified'])||!validId(line.routeId))return false
    const route=map.get(line.routeId)
    return route&&!route.archived&&route.data.parentId===it.id&&typeof line.verified==='boolean'&&
      Array.isArray(line.points)&&line.points.length>=2&&line.points.length<=500&&line.points.every(p=>
        Array.isArray(p)&&p.length===2&&p.every(n=>Number.isFinite(n)&&n>=0&&n<=1))
  }),422,'Zkontrolujte body a vazby linií')
  return true
}

export function records(db) {
  const map=new Map(db.all('SELECT * FROM items').map(r=>[r.id,{data:JSON.parse(r.data),archived:!!r.archived}]))
  map.definitions=definitions(db)
  return map
}
export function area(it,map) {
  let node=it
  for(let depth=0;depth<4&&node;depth++) {
    if(node.kind==='area')return node.id
    node=map.get(node.parentId)?.data
  }
  return null
}
export function validate(it,map,test) {
  check(only(it,[...keys,'attributes'])&&validId(it.id)&&kinds.includes(it.kind)&&text(it.name,180)&&text(it.source))
  validateDefinedFields(it,map.definitions,area(it,map))
  check(Number.isSafeInteger(it.revision)&&it.revision>=0)
  const before=map.get(it.id)?.data
  check((before?.revision??0)===it.revision,409)
  check(!before||before.kind===it.kind)
  const parent=map.get(it.parentId)
  check(it.kind==='area'?it.parentId===null:validId(it.parentId)&&parent&&!parent.archived&&
    parent.data.kind===kinds[kinds.indexOf(it.kind)-1],422,'Neplatný rodič')
  check(!before||area(before,map)===area(it,map),422,'Přesun mezi oblastmi vyžaduje samostatnou kontrolu')
  check(it.demo===test&&rights(it.rights),422,'Vyžadováno ověřené oprávnění k použití')
  check(test||(text(it.proof)&&it.verified===true&&instant(it.checkedAt)&&Date.parse(it.checkedAt)<=Date.now()),
    422,'Chybí ověření, doklad nebo datum kontroly')
  for(const key of strings)check(it[key]==null||(typeof it[key]==='string'&&it[key].length<=5000))
  for(const key of dates)check(optionalDate(it[key]))
  for(const key of numbers)check(it[key]==null||Number.isFinite(it[key]))
  check([it.height,it.length,it.width].every(x=>x==null||x>=0))
  check(it.visibility==null||['exact','approximate','hidden'].includes(it.visibility))
  check((it.lat==null&&it.lon==null)||(it.kind==='rock'&&Number.isFinite(it.lat)&&Number.isFinite(it.lon)&&
    Math.abs(it.lat)<=90&&Math.abs(it.lon)<=180))
  for(const group of [it.aliases,it.gradeOrder])check(list(group,v=>text(v,180)))
  if(it.gradeOrder?.length)check(text(it.scale)&&new Set(it.gradeOrder).size===it.gradeOrder.length)
  check(list(it.restrictions,restriction),422,'Neplatné omezení')
  check(list(it.photos,p=>it.kind==='rock'&&photo(p,it,map,test),12))
}

function expiry(item,map) {
  let end=Infinity
  for(let i=0;item&&i<4;i++,item=map.get(item.parentId)?.data){
    if(item.expiresAt)end=Math.min(end,Date.parse(item.expiresAt))
  }
  return end
}

export function visible(item,map,light=false) {
  const x=structuredClone(item)
  delete x.proof
  const end=expiry(item,map)
  if(Number.isFinite(end))x.expiresAt=new Date(end).toISOString()
  if(end<=Date.now()){
    delete x.attributes
    // Keep source, restrictions and their scope. Expiry never clears a warning.
    for(const key of ['photos','lat','lon','access','approach','descent','protection','description'])delete x[key]
    x.restrictions=(x.restrictions||[]).map(r=>({...r,verified:false}))
  }
  if(x.visibility==='approximate'&&Number.isFinite(x.lat)){
    x.lat=Number(x.lat.toFixed(2))
    x.lon=Number(x.lon.toFixed(2))
  }else if(x.visibility!=='exact'){
    delete x.lon
    delete x.lat
  }
  if(x.photos)x.photos=x.photos.filter(p=>p.rights.online).map(p=>{
    delete p.proof
    if(light) {
      p.bytes=Buffer.byteLength(p.src)
      p.sha256=digest(p.src).toString('hex')
      delete p.src
    }
    p.lines=(p.lines||[]).filter(l=>{
      const route=map.get(l.routeId)
      return l.verified&&route&&!route.archived&&route.data.parentId===x.id&&expiry(route.data,map)>Date.now()
    })
    return p
  })
  return x
}

export function initialize(db,seed) {
  db.tx(()=>{
    const test=Number(Array.isArray(seed))
    db.run('CREATE TABLE IF NOT EXISTS dataset (test INTEGER NOT NULL)')
    if(db.one('SELECT version FROM release')) {
      check(db.one('SELECT test FROM dataset')?.test===test,409,'Oddělte testovací a běžnou databázi')
      return
    }
    db.run('INSERT INTO dataset VALUES(?)',test)
    db.run('INSERT INTO release VALUES(1,1)')
    for(const it of seed||[])db.run('INSERT INTO items VALUES(?,?,0)',it.id,JSON.stringify(it))
    const map=records(db)
    for(const {data} of map.values())validate(data,map,true)
  })
}
export const version=db=>db.one('SELECT version FROM release').version
export function recordChanges(db,ids) {
  db.run('UPDATE release SET version=version+1')
  const v=version(db)
  for(const id of new Set(ids))db.run('INSERT INTO changes VALUES(?,?)',v,id)
}

export function guide(db,path,query) {
  const map=records(db)
  if(path.startsWith('/items/')) {
    const row=map.get(path.slice(7))
    check(row&&!row.archived,404)
    return visible(row.data,map)
  }
  const v=version(db)
  const cursor=query.get('since')??'0'
  const since=Number(cursor)
  check(/^\d+$/.test(cursor)&&Number.isSafeInteger(since)&&since<=v,409)
  const ids=new Set(since?db.all('SELECT DISTINCT id FROM changes WHERE version>?',since).map(x=>x.id):map.keys())
  // Time passes even when nobody publishes. Revoke on the next poll, including
  // affected descendants and associated overlays on a parent rock.
  if(since)for(const {data,archived} of map.values()){
    if(archived||expiry(data,map)>Date.now())continue
    ids.add(data.id)
    if(data.kind==='route')ids.add(data.parentId)
  }
  const items=[],deleted=[]
  for(const id of ids) {
    const row=map.get(id)
    if(!row||row.archived){if(since)deleted.push(id)}
    else items.push(visible(row.data,map,query.get('lite')==='1'))
  }
  return {version:v,items,deleted}
}
