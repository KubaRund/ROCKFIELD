export const uid=()=>Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(16)).join('-')
export function selection(routes,text,base=''){
  return ['ROCKFIELD · bez navigace',...routes.filter(r=>r?.rights?.share===true)
    .map(r=>r.name+(base?' '+base+'/#route='+encodeURIComponent(r.id):'')),text].join('\n').trim()
}
const keys=['id','routeId','note','tags','date','type']
function validDate(value){
  if(!value)return true
  const date=new Date(value)
  return /^\d{4}-\d\d-\d\d$/.test(value)&&Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value
}
export function transfer(entries){
  return entries.map(e=>Object.fromEntries(keys.map(k=>[k,e[k]])))
}

export function merge(local,incoming){
  if(!Array.isArray(incoming)||incoming.length>2000) throw Error('Neplatná záloha')
  const entries=[...local],conflicts=[]
  let same=0
  for(const item of incoming){
    if(!item||keys.some(k=>typeof item[k]!=='string'||item[k].length>10000)||!item.id.trim()||
       !['Pokus','Přelez','Poznámka'].includes(item.type) ||
       !validDate(item.date) ||
       (item.photo&&!/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(item.photo)))
      throw Error('Neplatný zápis')
    const [e]=transfer([item])
    if(item.photo)e.photo=item.photo
    const match=entries.find(x=>x.id===item.id)
    if(match){
      if(keys.every(k=>match[k]===item[k])&&(!item.photo||match.photo===item.photo)){
        same++
        continue
      }
      conflicts.push([match,e])
      e.id=uid()
    }
    entries.push(e)
  }
  return {entries,conflicts,same}
}

export function stats(entries,year){
  const dated=entries.filter(e=>e.date.startsWith(year+'-'))
  return {
    days:new Set(dated.filter(e=>e.type!=='Poznámka').map(e=>e.date)).size,
    sends:dated.filter(e=>e.type==='Přelez').length,
    attempts:dated.filter(e=>e.type==='Pokus').length,
    undated:entries.filter(e=>!e.date).length
  }
}
// Match only the approved text fields. Local photos never enter the transport.
export function validateJournal(remote){
  const rows=remote?.entries
  if(!Number.isSafeInteger(remote?.version)||remote.version<0||!Array.isArray(rows)||
     rows.some(r=>!r||Object.keys(r).some(k=>!keys.includes(k)))||
     new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Chybná verze deníku')
  // An early v1 journal could contain only the note and its ID.
  const entries=rows.map(r=>({type:'Poznámka',routeId:'',date:'',tags:'',...r}))
  merge([],entries)
  return {version:remote.version,entries}
}
export function reconcile(baseline,local,remote){
  remote=validateJournal(remote)
  const same=(a,b)=>keys.every(k=>a[k]===b[k])
  const devices=new Map(local.map(e=>[e.id,e]))
  const server=new Map(remote.entries.map(e=>[e.id,e]))
  const updated=new Map()
  let changed=false
  for(const entry of baseline){
    const l=devices.get(entry.id),r=server.get(entry.id)
    if(!l||!r||(!same(l,r)&&!same(l,entry)&&!same(r,entry)))
      throw Error('Změna na obou stranách nebo smazání')
    if(!same(l,r)&&same(r,entry)){
      server.set(entry.id,transfer([l])[0])
      changed=true
    }else if(!same(l,r))updated.set(entry.id,{...l,...r})
  }
  const put=changed?validateJournal({version:remote.version,entries:[...server.values()]}):null
  return {put,local:local.map(e=>updated.get(e.id)||e),baseline:baseline.map(e=>server.get(e.id))}
}
