import {crc32,inflateSync} from 'node:zlib'
import {checkApproval,digest,requireValid} from '../data-quality/catalog.mjs'
import {instant} from '../data-quality/time.mjs'
import {text} from './db.mjs'
import {digest as sha} from './auth.mjs'

// A narrow profile for re-encoded copies. Actual identity, privacy and rights
// are human judgements in the independently maintained register.
const valid=condition=>requireValid(condition,'media review')
const dimensions=(w,h)=>valid(w>0&&h>0&&w*h<=24000000)
function png(bytes){
  let at=8, stride, height
  const blocks=[]
  for(let n=0;n<256&&at+12<=bytes.length;n++){
    const length=bytes.readUInt32BE(at)
    const tag=bytes.toString('latin1',at+4,at+8)
    const end=at+8+length
    valid(end+4<=bytes.length&&crc32(bytes.subarray(at+4,end))===bytes.readUInt32BE(end))
    const data=bytes.subarray(at+8,end)
    at=end+4
    if(!n){
      valid(tag==='IHDR'&&length===13&&data[8]===8&&[2,6].includes(data[9])&&
        data[10]===0&&data[11]===0&&data[12]===0)
      const width=data.readUInt32BE(0)
      height=data.readUInt32BE(4)
      dimensions(width,height)
      stride=width*(data[9]===6?4:3)+1
    }else if(tag==='IDAT')blocks.push(data)
    else if(tag==='IEND'){
      valid(length===0&&at===bytes.length&&blocks.length)
      const compressed=Buffer.concat(blocks)
      const {buffer,engine}=inflateSync(compressed,{maxOutputLength:height*stride,info:true})
      valid(buffer.length===height*stride&&engine.bytesWritten===compressed.length)
      for(let y=0;y<buffer.length;y+=stride)valid(buffer[y]<=4)
      return
    }else valid(false)
  }
  valid(false)
}

function jpeg(bytes){
  // Single baseline JFIF scan, no thumbnail, APP metadata, comments or trailer.
  let at=2,frame=false,tables=false,quant=false,jfif=false
  for(let n=0;n<128&&at+4<=bytes.length;n++){
    valid(bytes[at]===255)
    const marker=bytes[at+1]
    const len=bytes.readUInt16BE(at+2)
    valid(len>=2&&at+2+len<=bytes.length)
    const data=bytes.subarray(at+4,at+2+len)
    at+=2+len
    if(marker===0xe0){
      valid(!jfif&&n===0&&len===16&&data.toString('hex',0,5)==='4a46494600'&&data[12]===0&&data[13]===0)
      jfif=true
    }else if(marker===0xc0){
      valid(!frame&&data[0]===8&&data[5]===3&&len===17)
      dimensions(data.readUInt16BE(3),data.readUInt16BE(1))
      frame=true
    }else if(marker===0xdb&&len>=67)quant=true
    else if(marker===0xc4&&len>=20)tables=true
    else if(marker===0xda){
      valid(frame&&quant&&tables&&len===12&&data[0]===3&&at<bytes.length-2)
      while(at<bytes.length-2)if(bytes[at++]===255)valid(bytes[at++]===0)
      valid(at===bytes.length-2&&bytes.readUInt16BE(at)===0xffd9)
      return
    }else valid(false)
  }
  valid(false)
}

function inspect(photo){
  const payload=photo.src.split(',')[1]
  const bytes=Buffer.from(payload,'base64')
  valid(bytes.toString('base64')===payload)
  if(photo.src.startsWith('data:image/png;'))png(bytes)
  else jpeg(bytes)
}

// The parent grant binds the private draft. Individual grants bind the
// stripped image plus the exact reviewed lines and their route revisions.
export function reviewedMedia(item,raw,map,approval,media,at,inspectBytes){
  const photos=raw.photos||[]
  valid(Array.isArray(media)&&media.length===photos.length&&
    new Set(photos.map(p=>p.id)).size===photos.length)
  return photos.map(({proof,...p})=>{
    const {privacyChecked,topoApproved,topoAuthentic,topoEvidence,topoSha256,...g}=media.find(x=>x.id===p.id)
    p.lines??=[]
    valid(p.verified===true&&privacyChecked===true&&g.evidence===proof&&g.scope===approval.scope&&
      g.reviewer===approval.reviewer&&g.license===p.license&&text(p.source)&&p.source.split(' · ').includes(p.author))
    valid(!/\b(demo|synthetic|fixture)\b|syntetick|smyšlen/i.test(p.source))
    checkApproval(g,p,instant(at),item.checkedAt)
    valid(instant(g.until)>=instant(item.expiresAt)&&(!p.takenAt||instant(p.takenAt)<=instant(g.checkedAt)))
    valid(!p.rights.export&&['online','offline','print','share'].every(k=>
      !p.rights[k]||(item.rights[k]===true&&g.rights[k]===true)))
    if(p.lines.length){
      valid(topoApproved===true&&topoAuthentic===true&&text(topoEvidence)&&
        new Set(p.lines.map(l=>l.routeId)).size===p.lines.length)
      const lines=p.lines.map(l=>{
        const route=map.get(l.routeId)
        valid(l.verified===true&&route&&!route.archived&&route.data.kind==='route'&&route.data.parentId===item.id)
        valid(instant(route.data.checkedAt)<=instant(g.checkedAt))
        valid(l.points.some(([x,y])=>x!==l.points[0][0]||y!==l.points[0][1]))
        return {...l,revision:route.data.revision}
      })
      valid(topoSha256===digest(lines))
    }
    if(inspectBytes)inspect(p)
    return {...p,bytes:Buffer.byteLength(p.src),sha256:sha(p.src).toString('hex')}
  })
}
export function attachMedia(row,photos,lite,offlineIds){
  if(!photos?.length)return row
  const output=[]
  for(const p of photos){
    if(offlineIds&&!p.rights.offline)continue
    const copy={...p}
    if(lite)delete copy.src
    if(offlineIds)copy.lines=p.lines.filter(l=>offlineIds.has(l.routeId))
    output.push(copy)
  }
  return {...row,photos:output}
}
