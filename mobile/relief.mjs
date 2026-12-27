const R=6378137,rad=Math.PI/180
export const project=({lat,lon})=>[R*lon*rad,R*Math.asinh(Math.tan(lat*rad))]
export const unproject=(x,y)=>({lat:Math.atan(Math.sinh(y/R))/rad,lon:x/R/rad})
const validHeights=h=>Array.isArray(h)&&h.length===1089&&
  h.every(v=>Number.isFinite(v)&&v>=100&&v<=1700)
export function validLayer(m){
  return !!m&&Number.isFinite(m.lat)&&m.lat>=48.5&&m.lat<=51.1&&
    Number.isFinite(m.lon)&&m.lon>=12&&m.lon<=19&&[800,1600,3200,6400,12800].includes(m.span)&&
    m.series===(m.span<=3200?'ZTM10':'ZTM50')&&Number.isFinite(Date.parse(m.received))&&
    typeof m.image==='string'&&m.image.length<1800000&&/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(m.image)&&
    (m.heights===null||validHeights(m.heights))
}

// Orthographic camera. Input positions are pixel centers, not pixel edges.
// Convert the projected span to local ground meters before applying elevation.
export function terrainMesh({lat,span},heights,azimuth,tilt){
  if(!validHeights(heights))throw Error('Výšky nejsou dostupné.')
  const base=Math.min(...heights),angle=azimuth*rad,pitch=tilt*rad
  const side=span*Math.cos(lat*rad),mesh=[]
  const points=heights.map((height,i)=>{
    const u=(i%33+.5)/33,v=(Math.floor(i/33)+.5)/33
    const x=(u-.5)*side,y=(v-.5)*side,z=height-base
    const a=x*Math.cos(angle)-y*Math.sin(angle),b=x*Math.sin(angle)+y*Math.cos(angle)
    return {u,v,x:a,y:b*Math.cos(pitch)-z*Math.sin(pitch),depth:b*Math.sin(pitch)+z*Math.cos(pitch)}
  })
  const depth=tri=>tri.reduce((sum,p)=>sum+p.depth,0)
  for(let i=0;i<1056;i++){
    if(i%33===32)continue
    mesh.push([points[i],points[i+1],points[i+33]],[points[i+34],points[i+33],points[i+1]])
  }
  return mesh.sort((a,b)=>depth(a)-depth(b))
}

export function paintRelief(canvas,map,img,azimuth,tilt){
  const ctx=canvas.getContext('2d')
  ctx.clearRect(0,0,canvas.width,canvas.height)
  if(!tilt){
    ctx.drawImage(img,0,0,canvas.width,canvas.height)
    return
  }
  const mesh=terrainMesh(map,map.heights,azimuth,tilt)
  const points=mesh.flat(),xs=points.map(p=>p.x),ys=points.map(p=>p.y)
  const left=Math.min(...xs),top=Math.min(...ys),width=Math.max(...xs)-left,height=Math.max(...ys)-top
  const scale=.96*Math.min(canvas.width/width,canvas.height/height)
  const x=p=>canvas.width/2+(p.x-left-width/2)*scale,y=p=>canvas.height/2+(p.y-top-height/2)*scale
  for(const [a,b,c] of mesh){
    // Each face has axis-aligned texture edges, including reversed edges.
    const dx=(b.u-a.u)*img.width,dy=(c.v-a.v)*img.height
    const xx=(x(b)-x(a))/dx,xy=(y(b)-y(a))/dx,yx=(x(c)-x(a))/dy,yy=(y(c)-y(a))/dy
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(x(a),y(a));ctx.lineTo(x(b),y(b));ctx.lineTo(x(c),y(c));ctx.closePath()
    ctx.clip()
    ctx.transform(xx,xy,yx,yy,x(a)-a.u*img.width*xx-a.v*img.height*yx,y(a)-a.u*img.width*xy-a.v*img.height*yy)
    ctx.drawImage(img,0,0)
    ctx.restore()
  }
}
