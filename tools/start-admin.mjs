// Trusted local console only. No account creation endpoint on the web server.
import {spawn} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {once} from 'node:events'
import {join} from 'node:path'
import {createServer} from '../server/main.mjs'
import {ApiError,check,defaultPath,openDB} from '../server/db.mjs'
import {account} from '../server/auth.mjs'
import {base32,enroll,preflightEnrollment} from '../server/factor.mjs'
import {hidden} from '../server/prompt.mjs'

const staffExists=db=>!!db.one("SELECT 1 FROM accounts WHERE role<>'user'")
const plainOwner=db=>db.one("SELECT 1 FROM accounts a WHERE a.role='owner' AND NOT EXISTS (SELECT 1 FROM authenticators f WHERE f.username=a.username)")

async function setup(db,ask,confirm){
  const first=!staffExists(db)
  if(!first&&!plainOwner(db))return false
  const name=(await ask(first
    ?'První vlastník · zvolte jméno (3–40 znaků A–Z, a–z, 0–9, _ nebo -):'
    :'Chcete zapnout ověřovací aplikaci? Zadejte jméno vlastníka, nebo Enter pro původní přihlášení:')).trim()
  if(!first&&!name)return false
  check(/^[A-Za-z0-9_-]{3,40}$/.test(name)&&!Object.hasOwn(Object.prototype,name),422,'Neplatné jméno.')
  const password=await ask(first?'Nové heslo (12–128 znaků):':'Dosavadní heslo:')
  if(first){
    check(password.length>=12&&password.length<=128,422,'Zvolte heslo s 12 až 128 znaky.')
    check(password===await ask('Zopakujte heslo:'),422,'Hesla se neshodují.')
  }else{
    check(db.one("SELECT 1 FROM accounts WHERE role='owner' AND username=?",name),401)
    preflightEnrollment(db,name,password)
  }
  const key=randomBytes(20)
  try {
    const code=await confirm(key)
    // Never leave an operator with an unfinished second factor on cancellation.
    db.tx(()=>{
      if(first){
        check(!staffExists(db),409,'Účet správce mezitím vznikl. Spusťte správu znovu.')
        account(db,name,password,'owner')
        db.audit('console','create',name,'owner')
      }else check(db.one("SELECT 1 FROM accounts WHERE role='owner' AND username=?",name),401)
      enroll(db,name,password,key,code)
    })
    return true
  }finally{key.fill(0)}
}

async function confirmFactor(key){
  // Display the enrollment secret only in the private terminal's alternate buffer.
  process.stderr.write('\x1b[?1049h\x1b[2J\x1b[HROCKFIELD · Přidejte účet do ověřovací aplikace.\n'+
    'Ruční zadání klíče, časový kód TOTP, SHA-1, 6 číslic, 30 sekund.\n'+
    'Klíč nesdílejte. Při ztrátě ověřovače není automatická obnova.\n\n'+base32(key)+'\n\n')
  try{return await hidden('Potvrďte aktuálním kódem z aplikace:')}
  finally{process.stderr.write('\x1b[2J\x1b[H\x1b[?1049l')}
}

function announce(url,enrolled){
  if(enrolled)console.log('Ověřovací aplikace je zapnutá. Přihlaste se až dalším kódem.')
  console.log('Správa běží na '+url+'\nOkno nechte otevřené. Ukončení pomocí Ctrl+C.')
}

async function openBrowser(url,enrolled){
  announce(url,enrolled)
  if(process.platform!=='win32')return
  const child=spawn(join(process.env.SystemRoot,'explorer.exe'),[url],{
    shell:false,windowsHide:true,stdio:'ignore'
  })
  try{await once(child,'spawn');child.unref()}
  catch{console.log('Otevřete uvedenou adresu v prohlížeči.')}
}

export function launchOptions(env){
  const raw=env.RF_PORT??'8787'
  check(typeof raw==='string'&&/^[1-9]\d{3,4}$/.test(raw)&&Number(raw)>=1024&&Number(raw)<=65535,422,
    'RF_PORT musí být číslo portu od 1024 do 65535 bez úvodních nul.')
  return {port:Number(raw),browser:env.RF_NO_BROWSER!=='1'}
}

export function startupError(error){
  if(error.code==='EADDRINUSE')return 'Port '+error.port+' je obsazený. Ověřte, zda už správu nemáte spuštěnou v jiném okně.'
  if(error instanceof ApiError)return error.message
  return 'Správu se nepodařilo spustit. Zkontrolujte přístup k místní databázi a nastavení serveru.'
}

export async function startAdmin({dbPath=defaultPath(),port=8787,ask=hidden,confirm=confirmFactor,browser=true,
  open=browser?openBrowser:announce}={}){
  const server=createServer({dbPath})
  try{
    // Do not open an address merely because another process is already listening on it.
    server.listen({host:'127.0.0.1',port,exclusive:true})
    await once(server,'listening')
    const db=openDB(dbPath)
    let enrolled
    try{enrolled=await setup(db,ask,confirm)}
    finally{db.close()}
    await open('http://127.0.0.1:'+server.address().port+'/admin/',enrolled)
    return server
  }catch(error){
    const closed=once(server,'close')
    server.close()
    await closed
    throw error
  }
}

if(import.meta.main){
  try{
    if(!process.stdin.isTTY||!process.stderr.isTTY)
      throw new ApiError(403,'Spusťte v soukromé interaktivní konzoli.')
    console.log('ROCKFIELD · místní správa\nZadané údaje se v konzoli nezobrazují.')
    await startAdmin(launchOptions(process.env))
  }catch(error){
    console.error(startupError(error))
    process.exitCode=1
  }
}
