import {el,btn,box,row,fine,icon,popup,close,read,save} from './ui.mjs'
import {groups,bounds} from './guide.mjs'

const options=read('map',{lines:true,names:true})
const view={x:0,y:0,zoom:1}
let expanded=false

export function mapView({rocks,search,filters,choose,here,panel}){
  const canvas=box('coordinate'),points=box('points')
  const map=box('land',canvas,points)
  const grip=btn('',()=>toggle(!expanded),'grip')
  const sheet=box('sheet',grip,panel)
  function toggle(value){
    expanded=value
    grip.textContent=value?'Sbalit seznam ↓':'Rozbalit seznam ↑'
    sheet.classList.toggle('up',value)
  }
  toggle(expanded)
  let clusters
  const draw=()=>{
    const ext=bounds(rocks,view)
    canvas.classList.toggle('grid',options.lines)
    canvas.replaceChildren(...(ext?[fine(ext.north.toFixed(5)+'° / '+ext.west.toFixed(5)+'°'),fine(ext.south.toFixed(5)+'° / '+ext.east.toFixed(5)+'°')]:[fine('Bez ověřených souřadnic')]))
    clusters=groups(rocks,view)
    points.replaceChildren(...clusters.map(g=>{
      const rock=rocks.find(r=>r.id===g.ids[0])
      const name=g.ids.length>1?'Skály · '+g.ids.length:(rock.visibility==='approximate'?'≈ ':'')+rock.name
      const mark=btn([icon(g.ids.length>1?'layers':'rock'),options.names?name:g.ids.length],
        ()=>{expanded=true;choose(g.ids)},'pin',name)
      mark.style.left=(100*g.u)+'%'
      mark.style.top=(100*g.v)+'%'
      return mark
    }))
  }
  draw()
  function drag(node,fn){
    let origin
    node.onpointerdown=e=>{
      if(e.target.closest('button:not(.grip)'))return
      origin=[e.clientX,e.clientY]
      node.setPointerCapture(e.pointerId)
    }
    node.onpointerup=e=>{
      if(!origin)return
      const [x,y]=origin
      origin=null
      if(Math.hypot(e.clientX-x,e.clientY-y)>10)fn(e.clientX-x,e.clientY-y)
    }
    node.onpointercancel=()=>origin=null
  }
  const pan=(x,y)=>{view.x+=x;view.y+=y;draw()}
  drag(map,(x,y)=>pan(x/points.offsetWidth,y/points.offsetHeight))
  drag(sheet.firstChild,(_,dy)=>{
    sheet.firstChild.onclick=null
    toggle(dy<0)
    setTimeout(()=>sheet.firstChild.onclick=()=>toggle(!expanded),250)
  })
  const zoom=n=>{view.zoom=Math.min(8,Math.max(.5,view.zoom*n));draw()}
  function layers(){
    popup('Vrstvy mapy',fine('Zeměpisná síť WGS 84. Samostatná měřítka os. 3D není dostupné bez oprávněného výškového modelu.'),
      ['lines','names'].map((key,i)=>btn((options[key]?'✓ ':'○ ')+['Souřadnicová síť','Názvy skal'][i],()=>{
        options[key]=!options[key];save('map',options);draw();layers()
      })),row(...['←','↑','↓','→'].map((n,i)=>btn(n,()=>{pan([.2,0,0,-.2][i],[0,.2,-.2,0][i]);close()},'round'))),
      btn('Obnovit výřez',()=>{Object.assign(view,{x:0,y:0,zoom:1});draw();close()}))
  }
  map.append(box('tools',search,row(btn('Obtížnost',filters,'primary'),btn([icon('layers'),'Vrstvy'],layers))),
    box('zoom',btn('+',()=>zoom(1.5),'','Přiblížit'),btn('−',()=>zoom(1/1.5),'','Oddálit')),
    box('caption',row(btn('Legenda',()=>popup('Legenda',row(icon('rock'),'Skála s polohou'),row(icon('layers'),'Skupina skal'),fine('Po posunu použijte Hledat zde. Skály bez polohy jsou jen v seznamu.'))),
      btn('Hledat zde',()=>here(clusters.flatMap(g=>g.ids)))),fine('WGS 84 • bez navigace')))
  return box('atlas',map,sheet)
}
