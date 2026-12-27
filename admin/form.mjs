export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c])
const fold = text => String(text).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()
export const matches = (i,q) => [i.id,i.name,i.source,i.grade,...(i.aliases||[])].some(v=>v && fold(v).includes(fold(q)))
export const changed = (a,b) => [...new Set([...Object.keys(a || {}), ...Object.keys(b)])]
  .filter(key=>key!=='revision' && JSON.stringify(a?.[key] ?? null)!==JSON.stringify(b[key] ?? null))

// Review choices mirror the server. Never split the evidence from the proposed changes.
const provenance=['source','proof','verified','checkedAt','changedAt','expiresAt','rights']
const atomic=[['grade','scale','gradeOrder'],['lat','lon','visibility'],['parentId','photos','restrictions']]
export function reviewGroups(draft){
  if(!draft.before)return []
  const fields=changed(draft.before,draft.item)
  if(!fields.length)return []
  const allowed=group=>draft.status!=='approved'||group.every(k=>draft.approvedFields?.includes(k))
  if(fields.some(k=>provenance.includes(k)))return allowed(fields)?[fields]:[]
  const groups=[]
  for(const field of fields){
    if(groups.some(g=>g.includes(field)))continue
    const keys=atomic.find(g=>g.includes(field))||[field]
    groups.push(keys.filter(k=>fields.includes(k)))
  }
  return groups.filter(allowed)
}
export function reviewPreview(draft,fields){
  if(!draft.before)return draft.item
  const preview=structuredClone(draft.before)
  for(const key of fields)preview[key]=draft.item[key]
  return preview
}

export function reviewPayload(item,items=[]){
  const copy=structuredClone(item)
  copy.revision+=1
  delete copy.proof
  let node=item,end=Infinity
  for(let n=0;n<4&&node;n++){
    if(node.expiresAt)end=Math.min(end,Date.parse(node.expiresAt))
    node=items.find(i=>i.id===node.parentId)
  }
  if(Number.isFinite(end))copy.expiresAt=new Date(end).toISOString()
  if(end<=Date.now()){
    for(const k of ['photos','lat','lon','access','approach','descent','protection','description'])delete copy[k]
    copy.restrictions=(copy.restrictions||[]).map(r=>({...r,verified:false}))
  }
  if(copy.rights.export===false)delete copy.rights.export
  for(const key of ['surface','inclination','width','terrain','routeType','order'])if(copy[key]==null)delete copy[key]
  if(copy.visibility==='approximate'&&Number.isFinite(copy.lat)){
    copy.lat=Number(copy.lat.toFixed(2))
    copy.lon=Number(copy.lon.toFixed(2))
  }else if(copy.visibility!=='exact'){
    delete copy.lat
    delete copy.lon
  }
  delete copy.photos
  return copy
}
export function exportable(item,items){
  let node=item
  for(let n=0;n<4;n++){
    if(node?.rights?.export!==true)return false
    if(!node.parentId)return node.kind==='area'
    node=items.find(i=>i.id===node.parentId)
  }
  return false
}
export function exportText({version,items},ids){
  if(!Number.isSafeInteger(version)||!Array.isArray(items)||!items.length||
    items.some(i=>!ids.includes(i.id)||i.rights?.export!==true||i.proof!=null||i.photos?.length))
    throw Error('Export je prázdný nebo obsahuje nepovolený výstup. Zkontrolujte oprávnění.')
  return JSON.stringify({version,items},null,2)
}

export function branch(items,id) {
  if(!id) return items
  const allowed=new Set([id])
  for(let n=0;n<3;n++) for(const item of items) if(allowed.has(item.parentId)) allowed.add(item.id)
  return items.filter(i=>allowed.has(i.id))
}

export const numeric = ['lat','lon','height','width','length','inclination','order']
// Only reinstate facts. Media and proof belong to a particular revision.
export function fromHistory(item,revision,currentPhotos){
  const next=structuredClone(item)
  next.revision=revision
  next.verified=false
  next.checkedAt=null
  next.proof=''
  next.rights={online:false,offline:false,print:false,share:false}
  if(next.kind==='rock')next.photos=structuredClone(currentPhotos||[])
  if(next.restrictions)for(const r of next.restrictions)r.verified=false
  return next
}

export function validate(item) {
  if(!/^[A-Za-z0-9_-]+$/.test(item.id)||!item.name?.trim()||!item.source?.trim()) throw Error('Doplňte platné ID, název a původ.')
  if(item.kind!=='area'&&!item.parentId) throw Error('Vyberte nadřazený objekt.')
  if(!item.rights?.online) throw Error('Chybí oprávnění k zobrazení.')
  if(item.demo!==false||item.verified!==true||!item.proof?.trim()||!Number.isFinite(Date.parse(item.checkedAt)))throw Error('Chybí ověřený původ, doklad nebo datum kontroly.')
  for(const key of numeric) if(item[key]!=null && !Number.isFinite(item[key])) throw Error('Hodnota musí být číslo.')
  if(['length','height','width'].some(k=>item[k]<0)) throw Error('Rozměry nesmí být záporné.')
  if((item.lat==null)!==(item.lon==null)||Math.abs(item.lat)>90||Math.abs(item.lon)>180) throw Error('Doplňte platnou dvojici souřadnic.')
  for(const r of item.restrictions||[]) {
    if(!r.text?.trim()||!r.source?.trim()) throw Error('Omezení vyžaduje text a zdroj.')
    if(r.from && r.until && Date.parse(r.from)>=Date.parse(r.until)) throw Error('Neplatné trvání omezení.')
  }
  for(const photo of item.photos||[]) for(const line of photo.lines||[]) {
    if(!line.routeId||line.points.length<2) throw Error('Linie vyžaduje cestu a alespoň dva body.')
  }
}
export function reviewImage(photo){
  if(!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(photo.src))return ''
  const lines=photo.lines||[]
  const overlay=lines.map((l,n)=>{
    const points=l.points.map(([x,y])=>x*1000+','+y*1000).join(' ')
    const [x,y]=l.points[0]
    return `<polyline points="${points}" fill="none" stroke="${l.verified?'#54ffdb':'#ffb835'}" stroke-width="8" stroke-dasharray="${l.verified?'none':'16 6'}"/><text x="${x*1000}" y="${y*1000}" font-size="38" stroke="white">${n+1}</text>`
  }).join('')
  return `<div class="frame"><div class="sheet"><img alt="${esc(photo.alt)}" src="${esc(photo.src)}"><svg viewBox="0 0 1000 1000" preserveAspectRatio="none">${overlay}</svg></div></div>
  ${lines.map((l,n)=>'<p>'+(n+1)+' · '+esc(l.routeId)+' · '+(l.verified?'Ověřeno':'Návrh')+'</p>').join('')}`
}

export function locatePoint({left,top,width,height},{clientX,clientY}) {
  if(!(width>0&&height>0))throw Error('Snímek není připravený.')
  return [(clientX-left)/width,(clientY-top)/height]
}
export function editLine(line,index,point) {
  if(point && (point.length!==2||point.some(v=>!Number.isFinite(v)||v<0||v>1))) throw Error('Bod mimo snímek.')
  const points=line.points.slice()
  points.splice(index,1,...(point?[point]:[]))
  return {...line,points,verified:false}
}

const headers=new Set(['id','kind','name','parentId','source','description','scale','grade','protection','orientation','material','routeType','access','descent','visibility',...numeric])
export function readCSV(text,sep) {
  const rows=[]
  let row=[],cell='',quote=false
  for(let i=0;i<=text.length;i++) {
    const c=text[i]??'\n'
    if(c==='"') {
      if(quote && text[i+1]==='"'){cell+='"'; i++}
      else quote=!quote
    } else if(!quote && (c===sep||c==='\n')) {
      row.push(cell.trim())
      cell=''
      if(c==='\n'){
        if(row.some(Boolean)) rows.push(row)
        row=[]
      }
    } else cell+=c
  }
  if(quote||rows.length<2||rows.length>101) throw Error('Očekáváme 1 až 100 řádků s hlavičkou a uzavřenými uvozovkami.')
  const keys=rows.shift()
  if(!keys.includes('id')||new Set(keys).size!==keys.length||keys.some(k=>!headers.has(k)))throw Error('Chybí id, sloupec se opakuje nebo není povolený.')
  return rows.map((cells,n)=>{
    if(cells.length!==keys.length||!cells[keys.indexOf('id')])throw Error('Chyba počtu polí nebo ID na řádku '+(n+2))
    const result={}
    cells.forEach((v,i)=>{
      if(!v)return
      if(/^[=+@]/.test(v)||(/^[-]/.test(v)&&!numeric.includes(keys[i])))throw Error('Nepovolený začátek buňky.')
      result[keys[i]]=numeric.includes(keys[i])?Number(v.replace(',','.')):v
    })
    return result
  })
}
export function compare(rows,items) {
  return rows.map(row=>{
    const before=items.find(i=>i.id===row.id)
    const item={revision:0, demo:false, parentId:null, rights:{online:true,offline:false,print:false,share:false},...before,...row}
    let error
    try {
      validate(item)
      if(!['area','sector','rock','route'].includes(item.kind))throw Error('Chybí druh')
      if(rows.some(r=>r!==row&&r.id===row.id))throw Error('Duplicitní ID')
      if(before && (item.parentId!==before.parentId||item.kind!==before.kind))throw Error('Změna rodiče či typu')
      if(!changed(before,item).length)throw Error('Beze změny')
      if([...items,...rows].some(i=>i.id!==item.id&&i.parentId===item.parentId&&fold(i.name)===fold(item.name)))throw Error('Možná duplicita')
    } catch(e){error=e.message}
    return {item,before,blocked:!!error,error}
  })
}
export const selectRows = (rows, indexes) => [...new Set(indexes)].map(i=>rows[i]).filter(Boolean)
