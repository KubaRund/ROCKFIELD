import {readFileSync, writeFileSync, mkdirSync, lstatSync} from 'node:fs'
import {join} from 'node:path'

const files=['index.html','app.mjs','map.mjs','guide.mjs','personal.mjs','studio.mjs',
  'ui.mjs','style.css','offline.css','offline.mjs','transport.mjs',
  'geo.mjs','viewport.mjs','visibility.mjs','topo.mjs','topo.css','relief.mjs','names.mjs']
export const assetAllowed=name=>files.includes(name)
export function auditAsset(name,text){
  if(!assetAllowed(name)||/demo["']?\s*:\s*true|data:image\/[\w+.-]+;base64,[A-Za-z0-9+/]{4}|(?:lat|lon)["']?\s*:\s*-?\d|\b(?:seed|fixture)s?\b/i.test(text))
    throw Error('Forbidden packaged data: '+name)
}
export function stage(target){
  mkdirSync(target,{recursive:true})
  for(const name of files){
    const src=join('mobile',name)
    if(!lstatSync(src).isFile())throw Error('Missing asset: '+name)
    const text=readFileSync(src,'utf8')
    auditAsset(name,text)
    writeFileSync(join(target,name),text)
  }
}
export function verifyContents(names){
  const packaged=names.filter(name=>name.startsWith('assets/')).map(name=>name.slice(7))
  if(packaged.length!==files.length||!files.every(n=>packaged.includes(n))||
    names.some(n=>/\.(?:sqlite|json|db|jpeg|jpg|webp|png|svg|keystore|jks)$/i.test(n)))
    throw Error('Unexpected APK contents')
}
