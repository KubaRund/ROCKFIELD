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
    delete copy.attributes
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
    if(node?.rights?.export!==true||node.expiresAt&&!(Date.parse(node.expiresAt)>Date.now()))return false
    if(!node.parentId)return node.kind==='area'
    node=items.find(i=>i.id===node.parentId)
  }
  return false
}
export function mediaPayload(item,items){
  const now=Date.now()
  const valid=i=>!i.expiresAt||Date.parse(i.expiresAt)>now
  if(!valid(item)||!item.rights?.online)return []
  const routes=new Set(items.filter(r=>r.kind==='route'&&r.parentId===item.id&&valid(r)).map(r=>r.id))
  return (item.photos||[]).filter(p=>p.verified&&p.rights?.online).map(({proof,...rest})=>({
    ...rest,lines:(rest.lines||[]).filter(l=>l.verified&&routes.has(l.routeId))
  }))
}
async function digest(value){
  const data=new TextEncoder().encode(JSON.stringify(value))
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',data))
  return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
}
export async function preflight(item,items){
  const text=reviewPayload(item,items)
  const photos=mediaPayload({...item,expiresAt:text.expiresAt},items)
  if(photos.length!==(item.photos?.length??0))throw Error('Ověřte expiraci a práva všech příloh i rodičů.')
  const media=[]
  for(const p of photos){
    const lines=p.lines.map(l=>({...l,revision:items.find(r=>r.id===l.routeId).revision}))
    media.push({id:p.id,sha256:await digest(p),topoSha256:await digest(lines),lines})
  }
  return {id:item.id,intakeSha256:await digest(item),sha256:await digest(text),media}
}

export function validateSubmission(item,items,strict){
  validate(item)
  for(const a of item.attributes||[]){
    if(a.verified!==true||a.source!==item.source||!(instant(a.checkedAt)<=instant(item.checkedAt))||
      a.value==null||a.value===''||Array.isArray(a.value)&&!a.value.length)
      throw Error('Doplňte hodnotu, ověření, shodnou citaci a kontrolu nejpozději při ověření položky.')
  }
  const now=Date.now()
  if(!(instant(item.checkedAt)<=now)||item.changedAt&&!(instant(item.changedAt)<=instant(item.checkedAt)))
    throw Error('Ověřte datum kontroly a změny zdroje.')
  if((strict||item.expiresAt)&&!(instant(item.expiresAt)>now))throw Error('Uveďte budoucí expiraci.')
  if(item.lat!=null&&(item.kind!=='rock'||!item.visibility))throw Error('Bod patří ke skále a vyžaduje viditelnost.')
  for(const rule of item.restrictions||[]){
    if(rule.verified)readRule(rule,duration(rule),now)
  }
  const routes=items.filter(r=>r.kind==='route'&&r.parentId===item.id&&(!r.expiresAt||instant(r.expiresAt)>now))
  for(const photo of item.photos||[]){
    const clean=validateTopo(photo,routes)
    if(clean.lines.some(l=>!l.verified))throw Error('Ověřte každou linii, nebo ji z návrhu odstraňte.')
    if(Object.keys(uses).some(k=>clean.rights[k]&&!item.rights[k]))
      throw Error('Práva snímku překračují oprávnění položky.')
    const citation=photo.source?.split(' · ')||[]
    if(!['CC0-1.0','CC-BY-4.0'].includes(clean.license)||!citation.includes(clean.license)||!citation.includes(clean.author))
      throw Error('Do veřejné citace snímku uveďte autora a licenci oddělené znaky „ · “.')
  }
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
  for(const a of next.attributes||[])a.verified=false
  return next
}

export function definitionRequest(form,previous){
  const {id,label,kind,type,unit,choices,source,filter,reason,areaId}=Object.fromEntries(new FormData(form))
  const revision=previous?.revision??0
  const definition={id:id.trim(),label:label.trim(),kind,type,filter:!!filter,revision:revision+1}
  if(areaId)definition.areaId=areaId
  if(type==='number')definition.unit=unit
  if(['choice','multi','scale'].includes(type))definition.choices=choices.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
  if(type==='scale'){
    definition.source=source.trim()
    definition.kind='route'
    definition.filter=false
  }
  return {definition,revision,reason}
}

export function itemArea(item,items){
  for(let n=0;n<4&&item;n++){
    if(item.kind==='area')return item.id
    item=items.find(i=>i.id===item.parentId)
  }
}

export function conversionRequest(previous,item){
  const old=previous?.attributes||[],next=item.attributes||[]
  const removed=old.filter(a=>!next.some(b=>a.definition.id===b.definition.id))
  const added=next.filter(a=>!old.some(b=>a.definition.id===b.definition.id))
  if(!removed.length||!added.length)return
  if(removed.length!==1||added.length!==1)throw Error('Převádějte jednotlivé údaje samostatně.')
  return {id:item.id,revision:item.revision,from:removed[0].definition.id,attribute:added[0],checkedAt:item.checkedAt}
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
    if(!ruleContent(r).trim()||!r.source?.trim()) throw Error('Omezení vyžaduje text a zdroj.')
    if(duration(r)==='temporary'&&(!r.from||!r.until)) throw Error('Dočasné omezení vyžaduje začátek i konec.')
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

// v1 has no duration discriminator. Keep the explicit permanent designation
// visible to every client rather than inferring it from a missing end.
const permanent = 'Trvalé omezení · '
// A selected temporary interval stays incomplete until an end has been entered.
// Keep this editing state out of the transport, versions and approval payloads.
const temporaryChoices = new WeakSet()
const unknown = 'Neověřeno'
const future = 'Budoucí omezení'
const current = 'Platné omezení'

export function duration(rule) {
  if (rule.until||temporaryChoices.has(rule)) return 'temporary'
  return rule.text?.startsWith(permanent) ? 'permanent' : 'unknown'
}

export function ruleContent(rule) {
  const text=rule.text??''
  return text.startsWith(permanent)?text.slice(permanent.length):text
}

export function ruleText(text,mode) {
  const content=ruleContent({text})
  return mode==='permanent'?permanent+content:content
}

export function setDuration(rule,mode) {
  if(!['unknown','permanent','temporary'].includes(mode))throw Error('Vyberte trvání omezení.')
  if(mode==='temporary')temporaryChoices.add(rule)
  else {
    temporaryChoices.delete(rule)
    rule.until=null
  }
  rule.text=ruleText(rule.text,mode)
  rule.verified=false
}

// Reject Date.parse's silent rollover, e.g. 30 February → 2 March.
function instant(value) {
  if (typeof value !== 'string' ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?Z$/.test(value)) return NaN
  const t = Date.parse(value)
  if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 16) !== value.slice(0, 16)) return NaN
  return t
}

function utc(value) {
  if (value == null || value === '') return null
  const time = instant(value)
  if (!Number.isFinite(time)) throw new Error('Zkontrolujte datum a čas v UTC.')
  return new Date(time).toISOString()
}

export function ruleStatus(rule, now = Date.now(), online = true) {
  if (!online || !Number.isFinite(now) || rule?.verified !== true || rule.conflict !== false ||
      !rule.text?.trim() || !rule.source?.trim() || !(instant(rule.checkedAt) <= now) ||
      !(now < instant(rule.reviewAt))) return unknown
  const start = instant(rule.from)
  if (!Number.isFinite(start)) return unknown
  if (duration(rule) !== 'permanent') {
    const end = instant(rule.until)
    if (!(start < end && now < end)) return unknown
  }
  return start > now ? future : current
}

function differentEnds(a, b) {
  const title = rule => rule.text?.replace(/^Trvalé omezení · /, '').trim()
    .replace(/\s+/g, ' ').toLocaleLowerCase('cs')
  if (!title(a) || title(a) !== title(b)) return false
  const end = rule => duration(rule) === 'permanent' ? Infinity : instant(rule.until)
  return end(a) !== end(b) && instant(a.from) < end(b) && instant(b.from) < end(a)
}

export function rulesSummary(rules, now = Date.now(), online = true) {
  const entries = (rules ?? []).map(rule => {
    const conflict = rule.conflict === true || rules.some(other => other !== rule && differentEnds(rule, other))
    return { rule, status: conflict ? unknown : ruleStatus(rule, now, online), conflict }
  })
  let status = future
  if (!entries.length || entries.some(entry => entry.status === unknown)) status = unknown
  else if (entries.some(entry => entry.status === current)) status = current
  return { entries, status, conflict: entries.some(entry => entry.conflict) }
}

export function readRule(draft, mode, now = Date.now()) {
  const content = draft.text.trim().replace(/^Trvalé omezení · /, '').trim()
  const source = draft.source.trim()
  if (!content) throw new Error('Popište místo, činnost a obsah omezení.')
  if (!source) throw new Error('Doplňte veřejnou citaci zdroje.')
  const rule = {
    text: mode === 'permanent' ? permanent + content : content,
    source, from: utc(draft.from), until: mode === 'temporary' ? utc(draft.until) : null,
    checkedAt: utc(draft.checkedAt), reviewAt: utc(draft.reviewAt),
    verified: draft.verified === true, conflict: draft.conflict === true
  }
  if (mode === 'temporary' && (!rule.from || !rule.until)) {
    throw new Error('Dočasné omezení vyžaduje začátek i konec.')
  }
  if (rule.until && rule.until <= rule.from) throw new Error('Konec musí následovat po začátku.')
  if (mode === 'permanent' && !rule.reviewAt) throw new Error('Naplánujte další kontrolu trvalého omezení.')
  if (instant(rule.checkedAt) > now) throw new Error('Poslední kontrola nemůže být v budoucnosti.')
  if (rule.checkedAt && rule.reviewAt && rule.reviewAt <= rule.checkedAt) {
    throw new Error('Termín další kontroly musí následovat po poslední kontrole.')
  }
  if (rule.verified && (mode === 'unknown' || rule.conflict || !rule.from || !rule.checkedAt || !rule.reviewAt)) {
    throw new Error('Pro ověření doložte trvání, začátek a obě kontroly a vyřešte případný rozpor.')
  }
  return rule
}


// A photo's id identifies a particular raster. Only the server can publish a review.
const uses = { online: 'Zobrazení', offline: 'Offline', print: 'Tisk', share: 'Sdílení' }
const text = value => typeof value === 'string' ? value : ''
const uid = () => 'photo-' + crypto.randomUUID()
const isRaster = src => /^data:image\/(?:jpeg;base64,\/9j\/|png;base64,iVBORw0KGgo)[\w+/]*={0,2}$/.test(src)
const clamp = n => Math.round(Math.min(1, Math.max(0, n)) * 100000) / 100000

export function createTopo(initial) {
  const photo = initial ?? {}
  return {
    id: text(photo.id) || uid(),
    src: isRaster(text(photo.src)) ? photo.src : '',
    author: text(photo.author),
    verified: photo.verified === true,
    proof: text(photo.proof),
    alt: text(photo.alt),
    license: text(photo.license),
    takenAt: text(photo.takenAt) || null,
    rights: Object.fromEntries(Object.keys(uses).map(key => [key, photo.rights?.[key] === true])),
    lines: Array.isArray(photo.lines) ? photo.lines.map(line => ({
      routeId: text(line.routeId),
      verified: line.verified === true,
      points: Array.isArray(line.points) ? line.points.map(p => [p?.[0], p?.[1]]) : []
    })) : []
  }
}

function validLine(line, routes) {
  return routes.some(r => r.id === line.routeId) && line.points.length >= 2 && line.points.length <= 500 &&
    line.points.every(([x,y]) => [x,y].every(v => Number.isFinite(v) && v >= 0 && v <= 1)) &&
    line.points.some(([x,y]) => x !== line.points[0][0] || y !== line.points[0][1])
}

function authorized(photo) {
  return photo?.verified === true && photo.rights?.online === true &&
    [photo.author, photo.license, photo.proof].every(s => text(s).trim())
}

function canPreview(photo, approved) {
  return authorized(photo) && authorized(approved) &&
    photo.id === approved.id && photo.src === approved.src
}

export function validateTopo(photo, routes) {
  const clean = createTopo(photo)
  if (!authorized(clean)) throw Error('Potvrďte pravost, oprávnění k zobrazení, autora, licenci a doklad.')
  if (clean.lines.length > 100) throw Error('Na jednom obrázku lze uložit nejvýše 100 linií.')
  if (!clean.src) throw Error('Vyberte podklad PNG nebo JPEG.')
  for (const [field, label] of [['author','autora'],['license','licenci'],['alt','alternativní text']]) {
    clean[field] = clean[field].trim()
    if (!clean[field]) throw Error('Doplňte ' + label + ' obrázku.')
  }
  if (clean.takenAt && !Number.isFinite(Date.parse(clean.takenAt))) {
    throw Error('Zkontrolujte datum pořízení obrázku.')
  }
  if (new Set(clean.lines.map(l => l.routeId)).size !== clean.lines.length) {
    throw Error('Na jednom obrázku použijte každou cestu pouze jednou.')
  }
  for (const [i, line] of clean.lines.entries()) {
    if (!validLine(line, routes)) throw Error('Linie ' + (i + 1) + ' vyžaduje cestu na této skále a alespoň dva různé body.')
  }
  return clean
}

export function previewLines(photo, routes, approved) {
  if (!canPreview(photo, approved)) return []
  return photo.lines.filter(line => line.verified && validLine(line, routes) &&
    approved.lines?.some(old => old.verified && old.routeId === line.routeId &&
      JSON.stringify(old.points) === JSON.stringify(line.points)))
}

export function replaceImage(photo, src) {
  Object.assign(photo, createTopo({ src }))
}

export function updatePoints(line, points) {
  line.points = points
  line.verified = false
}

export function movePoint([x,y], dx, dy) {
  return [clamp(x + dx), clamp(y + dy)]
}

export function pointOnImage(x, y, rect) {
  return [clamp((x - rect.left) / rect.width), clamp((y - rect.top) / rect.height)]
}

export function rasterType(bytes) {
  if ([255,216,255].every((v,i) => bytes[i] === v)) return 'image/jpeg'
  if ([137,80,78,71,13,10,26,10].every((v,i) => bytes[i] === v)) return 'image/png'
  return null
}

// Some browsers attach an ICC profile even to the default sRGB canvas.
// Drop ancillary APP1–15 and comment segments before the first image scan.
export function stripJpegMetadata(src) {
  const raw = atob(src.split(',')[1])
  const fail = () => { throw Error('Nelze připravit kopii JPEG.') }
  if (!raw.startsWith('\xff\xd8')) fail()
  let out = raw.slice(0, 2)
  let pos = 2
  while (pos + 4 <= raw.length) {
    if (raw.charCodeAt(pos) !== 255) fail()
    const marker = raw.charCodeAt(pos + 1)
    if (marker === 0xda) return 'data:image/jpeg;base64,' + btoa(out + raw.slice(pos))
    const size = raw.charCodeAt(pos + 2) * 256 + raw.charCodeAt(pos + 3)
    const end = pos + 2 + size
    if (size < 2 || end > raw.length) fail()
    if (marker !== 0xfe && (marker < 0xe1 || marker > 0xef)) out += raw.slice(pos, end)
    pos = end
  }
  fail()
}

// Decode then re-encode. No original file names, EXIF, location or source URLs leave this view.
export async function sanitized(file) {
  if (!file.size || file.size > 6 * 1024 * 1024) throw Error('Vyberte soubor do 6 MiB.')
  const type = rasterType(new Uint8Array(await file.slice(0, 8).arrayBuffer()))
  if (!type || (file.type && file.type !== type)) throw Error('Použijte obrázek PNG nebo JPEG.')
  const bitmap = await createImageBitmap(file)
  try {
    if (bitmap.width * bitmap.height > 24000000) throw Error('Zmenšete podklad pod 24 megapixelů.')
    const canvas = document.createElement('canvas')
    const ratio = Math.min(1, 1500 / Math.max(bitmap.width, bitmap.height))
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio))
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio))
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    for (const quality of [.9,.78,.62,.48]) {
      const src = canvas.toDataURL('image/jpeg', quality)
      if (src.length <= 2 * 1024 * 1024 && isRaster(src)) return stripJpegMetadata(src)
    }
    throw Error('Podklad je příliš velký. Zmenšete rozlišení obrázku.')
  } finally {
    bitmap.close()
  }
}
