export const uid=()=>Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(16)).join('-')
export function selection(routes,text,base=''){
  return ['ROCKFIELD · DEMO · bez navigace',...routes.filter(r=>r?.rights?.share===true)
    .map(r=>r.name+(base?' '+base+'/#route='+encodeURIComponent(r.id):'')),text].join('\n').trim()
}
const keys=['id','routeId','note','tags','date','type']
export function transfer(entries){
  return entries.map(e=>Object.fromEntries(keys.map(k=>[k,e[k]])))
}

export function merge(local,incoming){
  if(!Array.isArray(incoming)||incoming.length>2000) throw Error('Neplatná záloha')
  const entries=[...local],conflicts=[]
  let same=0
  for(const item of incoming){
    if(!item||keys.some(k=>typeof item[k]!=='string'||item[k].length>10000)||!item.id||
       !['Pokus','Přelez','Poznámka'].includes(item.type) ||
       (item.date&&!/^\d{4}-\d{2}-\d{2}$/.test(item.date)) ||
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
