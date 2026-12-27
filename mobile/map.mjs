import { el, btn, box, fine, icon, catalogPopup as popup, close, read, save, row, label, inp, select, modal, toast } from './ui.mjs'
import { projectPoint, fitBounds } from './geo.mjs'
import { layoutPins, panBy, zoomAt } from './viewport.mjs'
import { getBase, request, locate } from './transport.mjs'
import { validLayer, project, unproject, paintRelief } from './relief.mjs'

let active=null
const source=m=>'© ČÚZK · '+m.series+(m.heights?' + DMR 5G':'')+' · CC BY 4.0'
const stored=()=>{
  try{
    const m=read('cuzk',null)
    if(validLayer(m))return m
  }catch{}
}
function layerBounds(m,aspect){
  const [x,y]=project(m)
  const half=m.span/2,dx=half*Math.max(1,aspect),dy=half*Math.max(1,1/aspect)
  const a=unproject(x-dx,y-dy),b=unproject(x+dx,y+dy)
  return {west:a.lon,east:b.lon,north:b.lat,south:a.lat}
}

async function showLayer(m,attach){
  if(!validLayer(m))throw Error('Chybná odpověď mapové služby.')
  const img=new Image()
  img.src=m.image
  await img.decode()
  if(!modal.open)return
  if(img.width!==512||img.height!==512)throw Error('Rozměry výřezu nelze ověřit.')
  const canvas=el('canvas',{width:640,height:640})
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  canvas.setAttribute('aria-label','Topografická mapa · bez navigace')
  canvas.style.width='100%'
  canvas.style.height='auto'
  paintRelief(canvas,m,img,0,0)
  if(!ctx.getImageData(0,0,640,640).data.some((v,i)=>i%4===3&&v>0))
    throw Error('V tomto výřezu nejsou dostupná mapová data.')
  const yaw=inp('','0','range'),pitch=inp('','45','range')
  Object.assign(yaw,{max:360,step:5})
  Object.assign(pitch,{min:15,max:75,step:5})
  const controls=box('',label('Otočení',yaw),label('Náklon',pitch))
  controls.hidden=true
  function draw(){
    paintRelief(canvas,m,img,+yaw.value,controls.hidden?0:+pitch.value)
  }
  yaw.oninput=pitch.oninput=draw
  const toggle=btn('3D terén',()=>{
    controls.hidden=!controls.hidden
    toggle.textContent=controls.hidden?'3D terén':'Zpět na 2D'
    draw()
  })
  const offline=btn('Uložit výřez do telefonu',()=>{
    if(stored()&&!confirm('Nahradit předchozí uložený výřez?'))return
    save('cuzk',m)
    toast('Výřez uložen včetně souřadnic.')
  })
  popup('Mapa ČR',canvas,fine(source(m)+' · staženo '+new Date(m.received).toLocaleString('cs-CZ')),
    row(m.heights&&toggle,attach&&btn('Podložit značky',()=>{close();attach(m)},'primary')),
    m.heights?controls:fine('Bez výškového modelu.'),
    fine('Výřez a projekce ROCKFIELD. '+(m.heights?'Terén z 33 × 33 vzorků, bez výškového převýšení. ':'')+
      'Bez navigace. Mapa nepotvrzuje přístup.'),
    fine('https://ags.cuzk.gov.cz/opendata/ · https://creativecommons.org/licenses/by/4.0/'),
    btn('Upravit výřez',()=>openLayer(m,attach)),
    fine('V zařízení může zůstat jeden výřez včetně středu. Velikost dat přibližně '+
      Math.ceil(JSON.stringify(m).length/1024)+' kB. Uloženou kopii lze smazat ve vrstvách.'),
    offline)
}

export function openLayer(center=active,attach){
  const lat=inp('Sever',center?.lat?.toFixed(6)||''),lon=inp('Východ',center?.lon?.toFixed(6)||'')
  lat.inputMode=lon.inputMode='decimal'
  const span=select([800,1600,3200,6400,12800].map(s=>[s,'cca '+Math.round(s*.64)+' m']),center?.span||3200)
  const terrain=inp('','','checkbox')
  terrain.checked=!!center?.heights
  const state=fine('')
  state.setAttribute('role','status')
  const local=stored()
  popup('Mapa ČR a terén',
    local&&row(btn('Otevřít uložený výřez',()=>showLayer(local,attach)),
      btn('Smazat výřez',()=>{save('cuzk',null);openLayer(center,attach)})),
    fine('Střed mapy v desetinných stupních WGS 84. Po načtení obdrží server a ČÚZK zvolený výřez.'),
    row(label('Šířka',lat),label('Délka',lon)),
    btn('Vyplnit z polohy zařízení',async()=>{
      const pos=await locate()
      lat.value=pos.lat.toFixed(6)
      lon.value=pos.lon.toFixed(6)
    }),
    label('Šířka výřezu',span),label('Načíst také 3D terén',terrain),
    btn('Načíst výřez ČÚZK',async()=>{
      const value=field=>/^\d{2}([.,]\d+)?$/.test(field.value.trim())?Number(field.value.replace(',','.')):NaN
      const body={lat:value(lat),lon:value(lon),span:Number(span.value),terrain:terrain.checked}
      if(!(body.lat>=48.5&&body.lat<=51.1&&body.lon>=12&&body.lon<=19))
        throw Error('Zadejte souřadnice v Česku.')
      state.textContent='Načítám mapu…'
      try{
        const m=await request('/map',{method:'POST',body})
        if(!state.isConnected||!modal.open)return
        if(m.lat!==body.lat||m.lon!==body.lon||m.span!==body.span)throw Error('Rozsah mapy se neshoduje.')
        await showLayer(m,attach)
      }catch(e){state.textContent=e.message}
    },'primary'),state)
}

const home = { x: 0, y: 0, zoom: 1 }
let view = home
let expanded = false
let scroll = 0
let names = read('map', {}).names !== false
let grid = read('map', {}).grid === true
let cleanup = () => {}

function pointGestures(node, redraw) {
  const fingers = new Map()
  const distance = () => {
    const [a,b] = fingers.values()
    return Math.hypot(a.x-b.x, a.y-b.y)
  }
  node.onpointerdown = e => {
    if (e.target.closest('button') || fingers.size >= 2) return
    node.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  node.onlostpointercapture = e => fingers.delete(e.pointerId)
  node.onpointermove = e => {
    const old = fingers.get(e.pointerId)
    if (!old) return
    const rect = node.getBoundingClientRect()
    const before = fingers.size === 2 ? distance() : 0
    const dx = (e.clientX-old.x)/rect.width/fingers.size
    const dy = (e.clientY-old.y)/rect.height/fingers.size
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    view = panBy(view, dx, dy)
    if (before > 0) {
      const [a,b] = fingers.values()
      view = zoomAt(view, view.zoom * distance()/before,
        ((a.x+b.x)/2-rect.x)/rect.width, ((a.y+b.y)/2-rect.y)/rect.height)
    }
    redraw()
  }
}

function drawer(panel) {
  let start, dragged = false
  const grip = btn('', e => {
    if (!dragged || !e.detail) toggle(!expanded)
    dragged = false
  }, 'rf-grip')
  const sheet = box('rf-sheet', grip, box('warning',icon('warn'),'Přístup a omezení neověřeny'), panel)
  function toggle(value) {
    expanded = value
    sheet.classList.toggle('expanded', value)
    grip.textContent = value ? 'Sbalit seznam ↓' : 'Rozbalit seznam ↑'
    grip.setAttribute('aria-expanded', String(value))
  }
  grip.onpointerdown = e => {
    start = e.clientY
    dragged = false
    grip.setPointerCapture(e.pointerId)
  }
  grip.onpointerup = e => {
    if (Math.abs(e.clientY-start) > 12) {
      dragged = true
      toggle(e.clientY < start)
    }
  }
  panel.onscroll = () => { scroll = panel.scrollTop }
  toggle(expanded)
  requestAnimationFrame(() => { panel.scrollTop = scroll })
  return sheet
}

export function mapView({ rocks, search, filters, choose, here, panel, online, refresh, profile, showList }) {
  cleanup()
  const points = box('rf-points')
  const frame = box('rf-frame', points)
  const sheet = drawer(panel)
  const root = box('rf-atlas', frame, sheet)
  const credit=fine('')
  const attach=m=>{active=m;view=home;draw()}
  const current=()=>{
    const b=active?layerBounds(active,1):fitBounds(rocks)
    if(!b)return
    const [x,y]=project({lat:b.north,lon:b.west}),[x2,y2]=project({lat:b.south,lon:b.east})
    return {...unproject((x+x2)/2,(y+y2)/2),span:active?.span}
  }
  const settings = () => popup('Vrstvy mapy',
    btn('Mapa ČR a terén',()=>openLayer(current(),fitBounds(rocks)?attach:null),'primary'),
    active&&btn('Prohlédnout výřez',()=>showLayer(active,attach)),
    active&&btn('Skrýt podklad',()=>{close();attach(null)}),
    btn(names ? 'Skrýt názvy skal' : 'Zobrazit názvy skal', () => {
      names = !names
      save('map', { names, grid })
      close()
      draw()
    }), fitBounds(rocks)&&btn(grid ? 'Skrýt mřížku' : 'Zobrazit mřížku',()=>{
      grid=!grid
      save('map',{names,grid})
      close()
      draw()
    }), btn('Přejít na seznam', showList))
  frame.prepend(box('rf-tools', search, box('rf-action-row',
    btn('Obtížnost', filters, 'primary'), btn([icon('layers'), 'Vrstvy'], settings),
    btn('Legenda', () => popup('Legenda',
      box('row', icon('rock'), 'Skála s doloženou polohou'),
      box('row', icon('layers'), 'Více skal ve skupině'),
      fine('Znak ≈ označuje přibližnou polohu. Skály bez polohy najdete pouze v seznamu.'),
      fine('Volitelná mřížka dělí promítnutý výřez. Neudává vzdálenost v metrech.'),
      fine('Posun mapy potvrdíte tlačítkem Hledat zde.'))))))
  if (!fitBounds(rocks)) {
    const unconfigured = !getBase()
    const heading = rocks.length ? 'Bez ověřených souřadnic' : !online ? 'Mapa není dostupná' : 'Zatím tu nejsou skály'
    const hint = rocks.length ? 'Skály bez ověřené polohy najdete v seznamu.' :
      unconfigured ? 'Pro načtení katalogu nastavte adresu serveru. Účet nepotřebujete.' :
      online ? 'Jakmile budou k dispozici ověřené polohy, uvidíte je tady.' :
      'V telefonu nejsou dostupné polohy skal. Zkuste obnovit připojení.'
    points.replaceWith(box('rf-empty', icon('map'), el('h1', {}, heading), el('p', {}, hint),
      rocks.length ? btn('Zobrazit seznam', showList, 'primary') :
        unconfigured ? btn('Nastavit server', profile, 'primary') :
          btn('Obnovit katalog', refresh, 'primary')))
    return root
  }

  let visible = []
  function draw() {
    const width = points.clientWidth, height = points.clientHeight
    if (!width || !height) return
    const bounds = active?layerBounds(active,width/height):fitBounds(rocks, width/height)
    credit.textContent=active?source(active)+' · výřez bez navigace · '+new Date(active.received).toLocaleDateString('cs-CZ'):
      'Pouze polohy bez podkladu · bez navigace'
    // Divisions of the fitted Web Mercator frame, fixed to the pan/zoom transform.
    points.classList.toggle('grid',grid)
    if(grid){
      const step=width*view.zoom/6
      points.style.backgroundSize=step+'px '+step+'px'
      points.style.backgroundPosition=(width*(.5+view.x))+'px '+(height*(.5+view.y))+'px'
    }
    const all = []
    const byId = new Map()
    for (const rock of rocks) {
      const pos = projectPoint(rock, bounds)
      if (!pos) continue
      const u = .5 + view.x + (pos.u-.5)*view.zoom
      const v = .5 + view.y + (pos.v-.5)*view.zoom
      if (u < 0 || u > 1 || v < 0 || v > 1) continue
      byId.set(rock.id, rock)
      all.push({ u, v, ids: [rock.id] })
    }
    visible = [...byId.keys()]
    const chipWidth = Math.min(names ? 124 : 72, width)
    const pinHeight = parseFloat(getComputedStyle(points).getPropertyValue('--hit')) || 48
    const pins = layoutPins(all, width, height, chipWidth, pinHeight)
    points.replaceChildren(...pins.map(({x, y, ids}) => {
      const r = byId.get(ids[0])
      const stack = ids.length > 1
      const approx = r.visibility === 'approximate'
      const name = stack ? 'Skály · ' + ids.length : (approx ? '≈ ' : '') + r.name
      const text = el('span', {}, names ? name : String(ids.length))
      const marker = btn([icon(stack ? 'layers' : 'rock'), text], () => {
        expanded = true
        scroll = 0
        choose(ids)
      }, stack ? 'pin rf-pin stack-pin' : 'pin rf-pin', !stack && approx ? 'Přibližná poloha · ' + r.name : name)
      Object.assign(marker.style, { left: x+'px', top: y+'px', maxWidth: chipWidth+'px' })
      return marker
    }))
    if(active){
      const side=Math.min(width,height)*view.zoom
      const img=el('img',{src:active.image,alt:'Topografická mapa',draggable:false})
      Object.assign(img.style,{position:'absolute',pointerEvents:'none',zIndex:'-1',maxWidth:'none',
        width:side+'px',height:side+'px',left:(width*(.5+view.x)-side/2)+'px',top:(height*(.5+view.y)-side/2)+'px'})
      points.prepend(img)
      if(grid){
        const overlay=box('rf-points grid')
        Object.assign(overlay.style,{position:'absolute',inset:'0',pointerEvents:'none',zIndex:'-1',
          backgroundPosition:points.style.backgroundPosition,backgroundSize:points.style.backgroundSize})
        img.after(overlay)
      }
    }else if (!visible.length) points.append(btn('Obnovit výřez', reset, 'primary'))
  }
  function reset() { view = home; draw() }
  function zoom(factor) { view = zoomAt(view, view.zoom * factor); draw() }
  const move = () => popup('Posun mapy',
    box('rf-action-row', ...[['←','západ',.2,0],['↑','sever',0,.2],['↓','jih',0,-.2],['→','východ',-.2,0]]
      .map(([symbol,dir,x,y]) => btn(symbol, () => {
        view = panBy(view,x,y); draw(); close()
      }, '', 'Posunout na ' + dir))),
    btn('Obnovit výřez', () => { reset(); close() }))
  pointGestures(points, draw)
  frame.append(box('rf-action-row rf-zoom', btn('−',()=>zoom(1/1.5),'','Oddálit'),
    btn('+',()=>zoom(1.5),'','Přiblížit'), btn('Posun',move),
    btn('Hledat zde',()=>{ expanded = true; scroll=0; here(visible) },'primary')),
    credit)
  const observer = new ResizeObserver(draw)
  observer.observe(points)
  cleanup = () => observer.disconnect()
  return root
}
