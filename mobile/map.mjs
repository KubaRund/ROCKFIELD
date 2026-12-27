import { el, btn, box, fine, icon, popup, close, read, save } from './ui.mjs'
import { projectPoint, fitBounds } from './geo.mjs'
import { layoutPins, panBy, zoomAt } from './viewport.mjs'
import { getBase } from './transport.mjs'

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
  const sheet = box('rf-sheet', grip, panel)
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
  const settings = () => popup('Vrstvy mapy',
    el('p', {}, 'Mapový podklad a výškový model nejsou k dispozici. Bez nich nelze zobrazit terén ani 3D.'),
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
    const bounds = fitBounds(rocks, width/height)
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
    if (!visible.length) points.append(btn('Obnovit výřez', reset, 'primary'))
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
    fine('Pouze polohy bez podkladu · bez navigace'))
  const observer = new ResizeObserver(draw)
  observer.observe(points)
  cleanup = () => observer.disconnect()
  return root
}
