import {check,ApiError} from './db.mjs'

// Single requested view, never a tile collector. No request headers, cookies,
// credentials or arbitrary URLs from the client pass through.
const host='https://ags.cuzk.gov.cz/'
const unavailable='Výřez není dostupný nebo se nepodařilo ověřit jeho formát.'
const expect=value=>check(value,502,unavailable)
const size=33
const valid=({lat,lon,span,terrain})=>Number.isFinite(lat)&&lat>=48.5&&lat<=51.1&&
  Number.isFinite(lon)&&lon>=12&&lon<=19&&[800,1600,3200,6400,12800].includes(span)&&typeof terrain==='boolean'

export function decodeElevation(b,bounds){
  // Only ArcGIS uncompressed, single-tile, one-band Float32 GeoTIFF.
  expect(b.length>=8 && b.readUInt32LE(0)===0x002a4949)
  const offset=b.readUInt32LE(4)
  expect(offset>=8&&offset+2<=b.length)
  const n=b.readUInt16LE(offset),tags=new Map()
  expect(n<=64&&offset+2+12*n<=b.length)
  for(let i=0;i<n;i++){
    const p=offset+2+i*12
    const id=b.readUInt16LE(p),type=b.readUInt16LE(p+2),count=b.readUInt32LE(p+4)
    expect(!tags.has(id))
    tags.set(id,{type,count,value:type===3&&count===1?b.readUInt16LE(p+8):b.readUInt32LE(p+8)})
  }
  const tag=id=>{
    const t=tags.get(id)
    expect(t?.count===1&&[3,4].includes(t.type))
    return t.value
  }
  expect(tag(256)===size&&tag(257)===size&&tag(258)===32&&tag(259)===1&&tag(277)===1&&tag(339)===3)
  const width=tag(322),height=tag(323),start=tag(324)
  expect(width>=size&&height>=size&&width<=256&&height<=256&&tag(325)===width*height*4&&start+tag(325)<=b.length)
  function values(id,count){
    const t=tags.get(id)
    expect(t?.type===12&&t.count===count&&t.value+count*8<=b.length)
    return Array.from({length:count},(_,i)=>b.readDoubleLE(t.value+i*8))
  }
  const [dx,dy]=values(33550,3),[u,v,,west,north]=values(33922,6)
  expect(u===0&&v===0&&Math.abs(west-bounds[0])<.01&&Math.abs(north-bounds[3])<.01&&
    Math.abs(dx*size-(bounds[2]-west))<.01&&Math.abs(dy*size-(north-bounds[1]))<.01)
  return Array.from({length:size*size},(_,i)=>{
    const value=b.readFloatLE(start+4*(Math.floor(i/size)*width+i%size))
    expect(Number.isFinite(value)&&value>=100&&value<=1700)
    return value
  })
}

async function read(fetcher,path,params,mime,limit){
  const url=new URL(path,host)
  url.search=new URLSearchParams({bboxSR:3857,imageSR:3857,f:'image',...params})
  const response=await fetcher(url,{redirect:'error',signal:AbortSignal.timeout(7500),
    headers:{'User-Agent':'ROCKFIELD/0.2 (+https://github.com/KubaRund/ROCKFIELD)'}})
  expect(response.ok&&response.headers.get('content-type')?.split(';')[0]===mime&&
    Number(response.headers.get('content-length'))<=limit)
  const chunks=[]
  let bytes=0
  for await(const part of response.body){
    bytes+=part.byteLength
    expect(bytes<=limit)
    chunks.push(part)
  }
  return Buffer.concat(chunks)
}
export function mapService(fetcher=fetch){
  let ready=0,running=false
  return async query=>{
    check(Object.keys(query).length===4&&valid(query))
    check(!running&&Date.now()>=ready,429,'Počkejte chvíli před dalším výřezem.')
    running=true
    ready=Date.now()+1500
    const {lat,lon,span,terrain}=query
    const x=6378137*lon*Math.PI/180,y=6378137*Math.asinh(Math.tan(lat*Math.PI/180))
    const bounds=[x-span/2,y-span/2,x+span/2,y+span/2]
    const bbox=bounds.join(','),series=span<=3200?'ZTM10':'ZTM50'
    try{
      const png=await read(fetcher,'arcgis1/rest/services/ZTM/'+series+'/MapServer/export',
        {bbox,size:'512,512',format:'png32',transparent:true},'image/png',1300000)
      expect(png.length>32&&png.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&
        png.readUInt32BE(16)===512&&png.readUInt32BE(20)===512)
      let heights=null
      if(terrain){
        try{
          const grid=await read(fetcher,'arcgis2/rest/services/dmr5g/ImageServer/exportImage',
            {bbox,size:size+','+size,format:'tiff',pixelType:'F32',compression:'NONE',
              renderingRule:JSON.stringify({rasterFunction:'None'})},'image/tiff',300000)
          heights=decodeElevation(grid,bounds)
        }catch{ /* No elevation layer if even one sample or its registration is missing. */ }
      }
      return {lat,lon,span,series,heights,image:'data:image/png;base64,'+png.toString('base64'),
        received:new Date().toISOString()}
    }catch{throw new ApiError(502,unavailable)}
    finally{running=false}
  }
}
