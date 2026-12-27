export function notice(rule,online,now=Date.now()){
  const ok=online && rule.verified===true && rule.source && !rule.conflict &&
    Date.parse(rule.from)<=now && now<Date.parse(rule.until) &&
    Date.parse(rule.checkedAt)<=now && now<Date.parse(rule.reviewAt)
  return {...rule,status:ok?'Doložené omezení':'Neověřeno'}
}

export const fold=s=>String(s??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase()
export const gradeKey=r=>r.grade ? (r.scale||'?')+' '+r.grade : 'Bez údaje'
export function routes(items,{grades=[],range,query='',scope,rocks}={}){
  const index=new Map(items.map(item=>[item.id,item]))
  return items.filter(r=>{
    if(r.kind!=='route'||(rocks&&!rocks.includes(r.parentId))) return false
    if(grades.length&&!grades.includes(gradeKey(r))) return false
    if(range){
      const [scale,lo,hi]=range, order=r.gradeOrder||[]
      const a=order.indexOf(lo), b=order.indexOf(hi), i=order.indexOf(r.grade)
      if(!scale||scale!==r.scale||a<0||i<a||i>b) return false
    }
    const ancestors=[r]
    for(let i=0;i<3;i++) ancestors.push(index.get(ancestors.at(-1)?.parentId))
    return (!scope||ancestors.some(a=>a?.id===scope)) &&
      ancestors.some(a=>a&&[a.name,...(a.aliases||[])].some(n=>fold(n).includes(fold(query.trim()))))
  })
}

// Project only visible points into a synthetic diagram. No substitute coordinates.
export function groups(rocks,{zoom,x,y}){
  const pts=rocks.filter(p=>['exact','approximate'].includes(p.visibility)&&
    Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180)
  const bounds=key=>[Math.min(...pts.map(p=>p[key])),Math.max(...pts.map(p=>p[key]))]
  const [west,east]=bounds('lon'),[south,north]=bounds('lat')
  const out=[]
  for(const p of pts){
    const u=.5+x+zoom*.60*(p.lon-(east+west)/2)/(east-west||1)
    const v=.5+y+zoom*.64*((north+south)/2-p.lat)/(north-south||1)
    if(u<0||u>1||v<0||v>1)continue
    const cluster=out.find(g=>Math.abs(u-g.u)<.38&&Math.abs(v-g.v)<.19)
    if(cluster)cluster.ids.push(p.id)
    else out.push({u,v,ids:[p.id]})
  }
  return out
}

export function validLines(image,routes){
  return (image.lines||[]).filter(l=>l.verified===true && routes.some(r=>r.id===l.routeId) &&
    Array.isArray(l.points)&&l.points.length>=2&&l.points.every(p=>Array.isArray(p)&&
      p.length===2&&p.every(n=>Number.isFinite(n)&&n>=0&&n<=1)))
}
