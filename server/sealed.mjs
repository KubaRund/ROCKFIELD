import {createCipheriv,createDecipheriv,randomBytes,scryptSync} from 'node:crypto'

// A fixed format and domain separate local recovery archives from authenticator seeds.
// Header = salt (16), nonce (12), authentication tag (16). Never reuse the salt or nonce.
const derive=(secret,salt)=>scryptSync(secret,salt,32,{N:32768,r:8,p:1,maxmem:64*1024*1024})
export function seal(plain,password,context){
  const salt=randomBytes(16),nonce=randomBytes(12),key=derive(password,salt)
  try{
    const cipher=createCipheriv('aes-256-gcm',key,nonce)
    cipher.setAAD(Buffer.from(context))
    const data=Buffer.concat([cipher.update(plain),cipher.final()])
    return Buffer.concat([salt,nonce,cipher.getAuthTag(),data])
  }finally{key.fill(0)}
}
export function unseal(bytes,password,context){
  if(bytes.length<45)throw Error('Neúplný soubor.')
  const key=derive(password,bytes.subarray(0,16))
  try{
    const cipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(16,28),{authTagLength:16})
    cipher.setAAD(Buffer.from(context))
    cipher.setAuthTag(bytes.subarray(28,44))
    return Buffer.concat([cipher.update(bytes.subarray(44)),cipher.final()])
  }finally{key.fill(0)}
}
