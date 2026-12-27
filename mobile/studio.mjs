import {el,btn,card,title,box,row,fine,label,inp,select,icon,group,modal,popup,catalogPopup,close,toast,read,save} from './ui.mjs'
import {uid,selection,stats,merge,transfer,reconcile,validateJournal} from './personal.mjs'
import {request,getBase,setBase,saveFile,share} from './transport.mjs'

const split=s=>s.split(',').map(x=>x.trim()).filter(Boolean)
const currentYear=()=>String(new Date().getFullYear())
const entries=()=>read('entries',[])
const tripIds=()=>read('trip',[])
const favs=()=>read('favs',[])
const byDate=(a,b)=>b.date.localeCompare(a.date)
function accept(text,fn){
  popup('Potvrzení',el('p',{},text),btn('Potvrdit',fn,'primary'),btn('Zrušit',close))
}
async function resize(file){
  const pic=await createImageBitmap(file)
  const scale=Math.min(1,800/Math.max(pic.width,pic.height))
  const canvas=el('canvas',{width:pic.width*scale,height:pic.height*scale})
  canvas.getContext('2d').drawImage(pic,0,0)
  pic.close()
  return canvas.toDataURL('image/jpeg',.78)
}

// Only opaque colour samples cross the wire. The local file stays in the picker.
async function casePixels(file){
  if(!['image/jpeg','image/png'].includes(file.type)||file.size>8*1024*1024)
    throw Error('Vyberte JPEG nebo PNG do 8 MiB.')
  const header=new Uint8Array(await file.slice(0,8).arrayBuffer())
  if(file.type==='image/png'?header.join(',')!=='137,80,78,71,13,10,26,10':
    header[0]!==255||header[1]!==216||header[2]!==255)throw Error('Nepodporovaný obrázek.')
  const bitmap=await createImageBitmap(file).catch(()=>{throw Error('Snímek nelze otevřít.')})
  try{
    if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>24000000)throw Error('Snímek je příliš velký.')
    const scale=Math.min(1,640/Math.max(bitmap.width,bitmap.height))
    const width=Math.max(1,Math.round(bitmap.width*scale)),height=Math.max(1,Math.round(bitmap.height*scale))
    const canvas=el('canvas',{width,height})
    canvas.style.maxWidth='100%'
    const ctx=canvas.getContext('2d',{alpha:false})
    ctx.drawImage(bitmap,0,0,width,height)
    const rgba=ctx.getImageData(0,0,width,height).data
    const bytes=new Uint8Array(width*height*3)
    for(let i=0,j=0;i<rgba.length;i+=4){
      bytes[j++]=rgba[i]
      bytes[j++]=rgba[i+1]
      bytes[j++]=rgba[i+2]
    }
    let raw=''
    for(let n=0;n<bytes.length;n+=8192)raw+=String.fromCharCode(...bytes.subarray(n,n+8192))
    const rgb=btoa(raw)
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(width+'x'+height+':'+rgb))
    const sha256=[...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join('')
    return {canvas,pixels:{width,height,rgb,sha256}}
  }finally{bitmap.close()}
}

export function studio({all,find,go,openRoute,render}){
  let user,diaryMode=0,year=currentYear(),tag='',session,feedback=''
  const stop=()=>{session=null;feedback=''}
  async function api(path,body,method='POST'){
    const owner=user,server=getBase()
    if(owner&&server!==owner.server)throw Error('Změna serveru')
    try{
      const data=await request(path,{method,body,token:owner?.token})
      if(owner!==user||server!==getBase())throw Error('Přihlášení se změnilo')
      return data
    }catch(e){
      if(owner&&owner===user&&e.status===401){
        stop();user=null
        if(modal.open)close()
        render();toast('Přihlášení vypršelo')
      }
      throw e
    }
  }
  async function automatic(){
    const active=session
    if(!active||active.busy||!user||document.hidden||modal.open)return
    active.busy=true
    const current=()=>session===active&&!document.hidden&&!modal.open
    try{
      const remote=await api('/journal',undefined,'GET')
      if(!current())return
      const before=entries()
      const next=reconcile(active.baseline,before,remote)
      if(next.put)await api('/journal',next.put,'PUT')
      if(!current()||JSON.stringify(before)!==JSON.stringify(entries()))return
      if(next.local.some((x,i)=>x!==before[i])){
        save('entries',next.local)
        render()
      }
      active.baseline=next.baseline
      feedback=''
    }catch(e){
      if(session!==active)return
      if(e.name==='TypeError'||e.name==='AbortError'||e.status===0||e.status>=500||navigator.onLine===false){
        feedback='Přenos čeká na spojení'
      }else{
        stop()
        feedback='Synchronizace zastavena · zkontrolujte obě verze deníku'
        if(!modal.open)render()
      }
      toast(feedback)
    }finally{active.busy=false}
  }
  window.addEventListener('online',automatic)
  document.addEventListener('visibilitychange',automatic)
  setInterval(automatic,60000)
  function profile(){
    const base=inp('URL serveru',getBase(),'url')
    const username=inp('Uživatelské jméno'),password=inp('Heslo','','password')
    async function login(path){
      const result=await api(path,{username:username.value,password:password.value})
      stop()
      user={...result,server:getBase()}
      profile();render()
    }
    function erase(path,chosen,version){
      const secret=inp('Heslo','','password')
      popup('Vzdálený výmaz',el('p',{},path==='/account'?'Odstraníte účet a jeho vzdálené údaje.':
        chosen?'Smažete vybrané zápisy ze serveru · '+chosen.length:'Smažete synchronizovaný deník.'),
        fine(getBase()+' / '+user.username),chosen&&fine('Zápisy k výmazu · '+chosen.length),
        chosen?.map(e=>card(e.note,fine(e.type,' · ',e.date||'Bez data'))),
        fine('Automatický přenos se zastaví. Místní kopie a zálohy zůstanou. Lhůta výmazu externích záloh není určena.'),
        label('Heslo k účtu',secret),
        btn('Potvrdit výmaz',async()=>{
          stop()
          try{
            const selection=chosen?{version,ids:chosen.map(e=>e.id)}:{}
            await api(path,{password:secret.value,...selection},'DELETE')
          }catch(e){
            if(e.status!==409)throw e
            return popup('Deník se změnil',fine('Nic se nesmazalo. Zkontrolujte aktuální seznam.'),btn('Načíst znovu',manage))
          }finally{secret.value=''}
          if(path==='/account')user=null
          close();render();toast('Výmaz dokončen')
        }))
    }
    async function manage(){
      const owner=user
      const remote=validateJournal(await api('/journal',undefined,'GET'))
      if(owner!==user||!modal.open)return
      const checks=remote.entries.map(()=>el('input',{type:'checkbox'}))
      function selected(){
        const rows=remote.entries.filter((_,i)=>checks[i].checked)
        if(!rows.length)throw Error('Vyberte alespoň jeden zápis')
        return rows
      }
      popup('Zápisy na serveru',fine(getBase()+' / '+owner.username+' · verze '+remote.version),
        fine('Fotografie jsou pouze v telefonu. Výběr ze serveru můžete uložit jako čitelný soubor.'),
        remote.entries.length?[
          remote.entries.map((e,i)=>label((e.date||'Bez data')+' · '+e.type+' · '+e.note,checks[i])),
          btn('Převzít vybrané',()=>preview(selected())),
          btn('Uložit vybrané do souboru',()=>saveFile('rockfield-vyber.json',JSON.stringify(selected()))),
          btn('Smazat vybrané ze serveru',()=>erase('/journal',selected(),remote.version))
        ]:fine('Na serveru zatím nemáte žádné zápisy.'),
        btn('Zpět do profilu',profile))
    }
    async function eraseAll(){
      const current=validateJournal(await api('/journal',undefined,'GET'))
      if(!modal.open)return
      if(!current.entries.length)return toast('Na serveru zatím nemáte žádné zápisy.')
      erase('/journal',current.entries,current.version)
    }
    const installed=globalThis.Rockfield?.version?.()
    popup('Profil a nastavení',installed&&fine('Android · '+installed+' · Katalog se aktualizuje samostatně. Nové APK instalujete ručně.'),
      title('Vzhled'),group(['Lesní světlo','Břidlice','Rukavice a slunce'],['light','night','sun'].indexOf(read('theme','light')),i=>{
      save('theme',['light','night','sun'][i]);render();profile()
    }),card(label('Server průvodce',base),
      fine('Adresa včetně https://. Pro emulátor použijte http://10.0.2.2:8787. Místní obsah je oddělený podle serveru.'),
      btn('Použít server',async()=>{
      const previous=getBase()
      setBase(base.value.trim())
      if(getBase()!==previous){stop();user=null}
      close()
      render()
    })),user?[title(user.username),feedback&&fine(feedback),
      session?[fine('Automatický přenos vybraných zápisů · '+session.baseline.length),
        btn('Zastavit synchronizaci',()=>{stop();profile();render()})]:
        [fine('Synchronizace jen po výběru a potvrzení.'),btn('Synchronizace deníku',syncDialog,'primary')],
      btn('Moje hlášení',myReports),
      btn('Odhlásit',async()=>{
        stop()
        const remote=api('/logout',{})
        user=null;profile();render()
        await remote.catch(()=>{})
      }),
      btn('Spravovat zápisy na serveru',manage),
      btn('Smazat deník na serveru',eraseAll),btn('Smazat účet',()=>erase('/account'))]:
      [fine('Deník je v tomto zařízení. Přihlášení jej neodešle. Účet je volitelný.'),
        label('Jméno · 3–40 znaků, bez diakritiky',username),label('Heslo · alespoň 8 znaků',password),
        row(btn('Přihlásit',()=>login('/login'),'primary'),btn('Založit účet',()=>login('/register')))],
      btn('Záloha a obnova',backup),
      btn('Smazat místní zápisy',()=>accept('Smažete všechny místní zápisy s obrázky. Server a zálohy zůstanou.',()=>{
        stop();save('entries',[]);close();render()
      })))
  }
  function preview(data,done){
    const changes=merge(entries(),data)
    popup('Náhled sloučení',fine('Nové včetně konfliktů · '+(changes.entries.length-entries().length)+' / shodné · '+changes.same),
      fine('Konflikty · '+changes.conflicts.length+' · zůstanou obě verze.'),
      changes.conflicts.map(([a,b])=>card(a.note,el('hr'),b.note)),
      btn('Přidat do telefonu',()=>{stop();save('entries',changes.entries);close();render();done?.()},'primary'))
  }
  async function syncDialog(){
    const remote=validateJournal(await api('/journal',undefined,'GET'))
    const local=entries()
    const checks=local.map(()=>el('input',{type:'checkbox'}))
    popup('Synchronizace deníku',fine('Cíl · '+getBase()+' / '+user.username),
      btn('Převzít ze serveru · '+remote.entries.length,()=>preview(remote.entries)),
      title('Odeslat vybrané'),fine('Vyberte zápisy včetně textu a štítků. Fotky zůstanou pouze v tomto zařízení.'),
      local.map((e,i)=>label((e.date||'Bez data')+' · '+e.type+' · '+e.note,checks[i])),
      btn('Náhled odeslání',()=>{
        const chosen=transfer(local.filter((e,i)=>checks[i].checked))
        if(!chosen.length)throw Error('Vyberte zápis')
        const merged=merge(remote.entries,chosen)
        const owner=user
        let sending=false
        async function send(auto){
            if(sending||owner!==user||JSON.stringify(entries())!==JSON.stringify(local))throw Error('Zkontrolujte výběr znovu')
            sending=true
            try{
              await api('/journal',{entries:merged.entries,version:remote.version},'PUT')
              if(!modal.open||!confirm.isConnected||owner!==user)return
              stop()
              if(auto)session={baseline:chosen}
              close();render();toast(auto?'Synchronizace zapnuta':'Odesláno')
            }catch(e){
              if(e.status!==409)throw e
              popup('Novější verze',fine('Místní zápisy zůstaly zachované. Nejdřív zkontrolujte změny.'),btn('Porovnat',syncDialog))
            }finally{sending=false}
        }
        const confirm=btn('Odeslat na server',()=>send(false),'primary')
        popup('Náhled odeslání',fine('Cíl · '+getBase()+' / '+user.username),
          fine('Konflikty · '+merged.conflicts.length+' · zachovat obě verze.'),
          chosen.map(e=>card(e.note,fine(e.type,' · ',e.date,' · ',e.tags,' · ',e.routeId||'Bez vazby'))),
          confirm,!merged.conflicts.length&&[title('Automatická synchronizace'),
            fine('Odešle výběr a průběžně přenáší jeho úpravy oběma směry při používání aplikace. Nové zápisy a fotografie zůstanou v telefonu. Při smazání nebo konfliktu se přenos zastaví. Odhlášení i zavření aplikace souhlas ukončí.'),
            btn('Zapnout pro toto přihlášení',()=>send(true))])
      }))
  }
  function backup(){
    const file=inp('','','file')
    file.accept='.json'
    popup('Záloha a obnova',fine('Soukromý soubor obsahuje místní zápisy, štítky a osobní fotky bez příloh průvodce. Zápisy · '+entries().length),
      btn('Uložit zálohu',()=>saveFile('rockfield-denik.json',JSON.stringify(entries())),'primary'),
      label('Načíst vlastní zálohu',file),btn('Zkontrolovat duplicity',async()=>{
        if(!file.files[0]||file.files[0].size>10000000)throw Error('Vyberte soubor do 10 MB.')
        preview(JSON.parse(await file.files[0].text()))
      }))
  }
  function diaryRoutes(id){return select([['','Bez vazby'],...all().map(r=>[r.id,r.name])],id)}
  function refreshPicker(){
    const picker=modal.querySelector('select[data-route]')
    if(!modal.open||!picker)return
    const id=picker.value
    picker.replaceChildren(...diaryRoutes(id).options)
    if(find(id))picker.value=id
  }
  function edit(routeId='',old){
    const route=diaryRoutes(routeId)
    route.dataset.route='true'
    const type=select(['Poznámka','Pokus','Přelez'].map(t=>[t,t]),old?.type)
    const tags=inp('Oddělte čárkami',old?.tags),date=inp('',old?.date,'date')
    const note=el('textarea',{value:old?.note||'',placeholder:'Poznámka'})
    const file=inp('','','file'),remove=el('input',{type:'checkbox'})
    file.accept='image/jpeg,image/png'
    popup(old?'Upravit zápis':'Nový zápis',label('Cesta',route),row(label('Typ',type),label('Datum',date)),
      note,label('Štítky',tags),label('Soukromá fotka · zmenší se na 800 px',file),old?.photo&&label('Odebrat fotku',remove),
      btn('Uložit do telefonu',async()=>{
        const photo=file.files[0]?await resize(file.files[0]):remove.checked?undefined:old?.photo
        const e={id:old?.id||uid(),routeId:route.value,type:type.value,date:date.value,note:note.value,tags:tags.value,photo}
        save('entries',[e,...entries().filter(a=>a.id!==e.id)])
        close();render();toast('Zápis uložen')
        if(session?.baseline.some(x=>x.id===e.id))automatic()
      },'primary'),old&&btn('Smazat zápis',()=>accept('Odstranit místní zápis i s přílohou?',()=>{
        if(session?.baseline.some(x=>x.id===old.id))stop()
        save('entries',entries().filter(e=>e.id!==old.id));close();render()
      })))
  }
  function bookmark(r){
    const marked=favs().some(f=>f.id===r.id)
    return btn(icon('mark',marked),()=>{
      const before=favs(),collection=inp('Sbírka','Oblíbené')
      function toggle(){
        save('favs',marked?before.filter(f=>f.id!==r.id):[...before,{id:r.id,name:collection.value}])
        render()
        popup(marked?'Odebráno':'Uloženo',btn('Vrátit změnu',()=>{save('favs',before);close();render()}),btn('Hotovo',close,'primary'))
      }
      if(marked)toggle()
      else popup('Uložit záložku',collection,btn('Uložit',toggle,'primary'))
    },marked?'marked':'','Záložka · '+r.name)
  }
  function entryCard(e){
    return card(row(fine(e.type),fine(e.date||'Bez data')),
      e.routeId&&find(e.routeId)&&btn(find(e.routeId).name,()=>openRoute(e.routeId)),e.note,
      e.photo&&el('img',{src:e.photo,alt:'Soukromá fotografie'}),row(fine(e.tags),btn('Upravit',()=>edit(e.routeId,e))))
  }
  function history(id){
    const records=entries().filter(e=>e.routeId===id)
    return records.length?[title('Moje pokusy a zápisy'),records.sort(byDate).map(entryCard)]:[]
  }
  function diary(){
    const local=entries(),totals=stats(local,year)
    const pickYear=select([...new Set([currentYear(),...local.filter(e=>e.date).map(e=>e.date.slice(0,4))])].map(y=>[y,y]),year)
    pickYear.onchange=()=>{year=pickYear.value;render()}
    const tags=select([['','Všechny štítky'],...[...new Set(local.flatMap(e=>split(e.tags)))].map(t=>[t,t])],tag)
    tags.setAttribute('aria-label','Filtrovat podle štítku')
    pickYear.setAttribute('aria-label','Sezóna')
    tags.onchange=()=>{tag=tags.value;render()}
    return box('stack',btn([fine('Soukromý deník'),title(user?.username||'Můj profil'),
      feedback||(session?'Automatická synchronizace · '+session.baseline.length:user?'Synchronizace na přání':'Bez účtu · jen v telefonu')],profile,'profile'),
      group(['Zápisy','Oblíbené','Sezóna'],diaryMode,i=>{diaryMode=i;render()}),
      diaryMode===0?[tags,local.length?local.filter(e=>!tag||split(e.tags).includes(tag)).sort(byDate).map(entryCard):fine('Zatím tu nemáte žádný zápis.')]:
      diaryMode===1?[fine('Uložené záložky · '+favs().length),favs().map(f=>{
        const item=find(f.id)
        return card(f.name,item?row(item.kind==='route'?btn(item.name,()=>openRoute(item.id)):item.name,bookmark(item)):'Nedostupné')
      })]:[pickYear,card(row('Dny',totals.days),row('Pokusy',totals.attempts),row('Přelezy',totals.sends),row('Zápisy bez data',totals.undated))],
      btn('Záloha a obnova',backup),btn('+ Nový zápis',()=>edit(),'float'))
  }
  async function myReports(){
    if(!user)return profile()
    const {reports}=await api('/reports',undefined,'GET')
    const states={new:'Přijato k ověření',assigned:'Převzato',waiting:'Čeká na doplnění',
      forwarded:'Předáno správci',resolved:'Vyřešeno',rejected:'Zamítnuto'}
    const date=v=>v?new Date(v).toLocaleString('cs-CZ'):'Bez údaje'
    popup('Moje hlášení',fine('Stav případu nepotvrzuje bezpečnost ani změnu katalogu.'),
      btn('Aktualizovat stav',myReports),!reports.length&&fine('Zatím tu nemáte žádné hlášení.'),
      reports.map(r=>{
        const path='/reports/'+encodeURIComponent(r.id)
        const message=inp('Doplnění k případu')
        return card(title((r.type==='report'?'Pozorování':'Oprava')+' · '+(find(r.itemId)?.name||r.itemId)),
          fine('Vloženo · '+date(r.createdAt)+' / Pozorováno · '+date(r.observedAt)),
          r.field&&fine(r.field+' → '+r.value),r.reason,fine(r.source),
          el('strong',{},r.publishedRevision?'Oprava vydána · revize '+r.publishedRevision:states[r.status]),
          r.reply&&[fine('Zpráva od moderace'),el('p',{},r.reply)],
          (r.supplements||[]).map(x=>[fine('Doplněno · '+date(x.at)),el('p',{},x.message)]),
          r.status==='waiting'&&[message,btn('Odeslat doplnění',async()=>{
            if(!message.value.trim())throw Error('Doplňte odpověď')
            await api(path+'/supplement',{revision:r.revision,message:message.value.trim()})
            if(message.isConnected&&modal.open)await myReports()
          })],r.hasPhoto?[fine('Soukromá příloha nejdéle do '+date(r.photoUntil)),
            btn('Odvolat souhlas a smazat snímek',()=>accept('Smazat soukromou přílohu? Text případu zůstane.',async()=>{
              await api(path+'/photo',{},'DELETE');await myReports()
            }))]:fine('Bez přílohy'))
      }))
  }
  async function report(r,type,previous){
    if(!user)return profile()
    const author=user
    const config=await api('/reports/options',undefined,'GET').catch(e=>{
      if(e.status===404)return {photos:false}
      throw e
    })
    if(author!==user||!r||find(r.id)?.revision!==r.revision)throw Error('Otevřete aktuální záznam znovu.')
    const correction=type==='correction'
    const field=inp('Pole'),value=inp('Navržená změna'),reason=inp('Důvod'),source=inp('Zdroj'),observed=inp('','','datetime-local')
    const categories=[['other','Jiná situace'],['safety','Jištění nebo jiné riziko'],['access','Přístup a omezení'],['conditions','Podmínky']]
    const category=select(categories)
    const fields={grade:'Stupeň',scale:'Stupnice',length:'Délka',name:'Název',description:'Popis',
      protection:'Jištění',approach:'Nástup',descent:'Sestup',access:'Přístup',orientation:'Orientace'}
    const choices=el('datalist',{id:'correction-fields'},Object.entries(fields).map(([v,name])=>el('option',{value:v,label:name})))
    field.setAttribute('list',choices.id)
    const checkbox=()=>el('input',{type:'checkbox'})
    const unknown=checkbox(),file=inp('','','file')
    unknown.onchange=()=>{observed.disabled=unknown.checked;if(unknown.checked)observed.value=''}
    if(previous){
      field.value=previous.field
      value.value=previous.value
      reason.value=previous.reason
      source.value=previous.source
      category.value=previous.category
      unknown.checked=previous.unknownTime
      observed.disabled=unknown.checked
      if(previous.observedAt){
        const date=new Date(previous.observedAt)
        observed.value=new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16)
      }
    }
    file.accept='image/jpeg,image/png'
    catalogPopup(correction?'Návrh opravy':'Hlášení z terénu',r.name,
      correction?[label('Sporné pole',field),choices,value]:label('Druh problému',category),
      reason,source,label('Čas pozorování',observed),label('Čas není znám',unknown),
      fine('Bez osobních údajů. Jako zdroj lze uvést vlastní pozorování.'),
      config.photos?[label('Soukromá fotografie · pouze k tomuto případu',file),
        fine('Vyberte vlastní JPEG nebo PNG do 8 MiB. Náhled se vytvoří v telefonu a původní soubor zůstane u vás.')]:
        fine('Přílohy nejsou povoleny. Hlášení můžete odeslat bez snímku.'),
      btn('Náhled',async()=>{
        if(!reason.value.trim()||!source.value.trim()||(correction&&(!field.value.trim()||!value.value.trim())))
          throw Error('Doplňte povinné údaje')
        if(!correction&&!observed.value&&!unknown.checked)throw Error('Doplňte čas pozorování')
        if(observed.value&&Date.parse(observed.value)>Date.now())throw Error('Čas pozorování je v budoucnosti')
        const body={itemId:r.id,basis:r.revision,type,field:field.value.trim(),value:value.value.trim(),
          category:category.value,reason:reason.value.trim(),source:source.value.trim(),unknownTime:unknown.checked,
          observedAt:observed.value?new Date(observed.value).toISOString():''}
        const selected=config.photos&&file.files[0]
        const picture=selected&&await casePixels(selected)
        if(!modal.open||!reason.isConnected||author!==user)return
        const original=checkbox(),privacy=checkbox(),consent=checkbox(),proof=inp('Kód dokladu')
        const send=btn('Odeslat',async()=>{
          const active=()=>modal.open&&send.isConnected&&author===user&&find(r.id)?.revision===r.revision
          if(!active())throw Error('Otevřete záznam znovu.')
          let photo
          if(picture){
            if(!original.checked||!privacy.checked||!consent.checked||!proof.value.trim())
              throw Error('Potvrďte účel, práva a soukromí a doplňte doklad.')
            photo={...picture.pixels,proof:proof.value.trim(),consent:true,original:true,privacyChecked:true,purpose:'case-only'}
            await api('/reports/photo-check',{itemId:r.id,sha256:photo.sha256,proof:photo.proof})
            if(!active()||!original.checked||!privacy.checked||!consent.checked||proof.value.trim()!==photo.proof)return
          }
          await api('/reports',{...body,photo})
          if(send.isConnected&&modal.open){close();modal.replaceChildren();toast('Předáno k ověření')}
        },'primary')
        const displayed=Object.hasOwn(fields,body.field)?r[body.field]:null
        const digest=el('code',{},picture?.pixels?.sha256)
        digest.dataset.photoDigest=''
        digest.style.overflowWrap='anywhere'
        catalogPopup('Předat k moderaci',r.name,card(correction?
          [fields[body.field]||body.field,fine('Nyní · '+(displayed??'Bez údaje')),fine('Návrh · '+body.value)]:
          category.selectedOptions[0].textContent,body.reason,fine(body.source,' · ',body.observedAt||'Bez údaje')),
          picture&&[picture.canvas,fine('Příloha bez metadat. Přístup má jen pověřená osoba po dobu vyřízení, nejvýše sedm dní.'),
            el('details',{},el('summary',{},'Podklady pro nezávislé ověření'),
              fine('Identifikátor pro ověření · '+config.subject+' / Položka · '+r.id),digest),
            proof,label('Jsem autorem skutečného snímku a mám práva k jeho předání a úpravě.',original),
            label('Nejsou rozpoznatelné osoby, soukromé údaje ani citlivá místa.',privacy),
            label('Pouze pro posouzení tohoto případu povoluji přenos, uložení a zobrazení. Bez zveřejnění.',consent),
            fine('Nejdříve se ověří oprávnění podle otisku. Poté se přenese zmenšená kopie.')],
          send,btn('Upravit',()=>report(r,type,body)))
      }))
  }
  function addTrip(ids){save('trip',[...new Set([...tripIds(),...ids])]);go(4)}
  function shareable(r){
    if(r?.kind!=='route')return false
    for(let i=0;i<4;i++){
      if(r?.rights?.share!==true||r.stale||r.expiresAt!=null&&!(Date.now()<Date.parse(r.expiresAt)))return false
      if(i===3)return r.kind==='area'
      r=find(r.parentId)
    }
  }
  function recheck(items){
    if(items.some(r=>!shareable(find(r.id))||find(r.id).revision!==r.revision||find(r.id).name!==r.name)){
      close()
      throw Error('Oprávnění se změnila. Vyberte cesty znovu.')
    }
  }
  async function polls(){
    if(!user)return profile()
    const {polls:items}=await api('/polls',undefined,'GET')
    const names=inp('Jména účtů oddělte čárkami'),topic=inp('Otázka')
    const candidates=tripIds().map(find).filter(shareable)
    const options=candidates.map(r=>r.name)
    catalogPopup('Soukromé hlasování',fine('Možnosti z plánu · '+options.join(', ')),topic,names,
      btn('Pozvat k hlasování',async()=>{recheck(candidates);await api('/polls',{title:topic.value,options,invitees:split(names.value)});await polls()}),
      items.map(p=>{
        const path='/polls/'+encodeURIComponent(p.id)
        const update=async data=>{await api(path,data,'PUT');await polls()}
        const members=inp('Pozvaní',p.invitees.join(', '))
        return card(title(p.title),p.options.map(v=>btn(v+' · '+Object.values(p.votes).filter(x=>x===v).length,()=>update({vote:v}))),
          p.owner===user.username&&[members,btn('Upravit pozvané',()=>update({invitees:split(members.value)})),
            btn('Ukončit hlasování',()=>accept('Odstranit hlasování?',async()=>{await api(path,undefined,'DELETE');await polls()}))])
      }))
  }
  function trip(){
    const ids=tripIds(),tasks=read('tasks',[]),task=inp('Úkol')
    function change(next){save('tasks',next);render()}
    function move(i,n){const [id]=ids.splice(i,1);if(n!==null)ids.splice(n,0,id);save('trip',ids);render()}
    const choices=[['','Vyberte cestu'],...all().map(r=>[r.id,r.name])]
    const pick=select(choices)
    pick.setAttribute('aria-label','Cesta do plánu')
    task.setAttribute('aria-label','Nový úkol')
    const add=btn('Přidat',()=>{if(pick.value)addTrip([pick.value])})
    add.disabled=!pick.value
    pick.onchange=()=>{add.disabled=!pick.value}
    return box('stack rf-trip',row(btn('Můj plán',()=>task.focus()),btn('Hlasování',polls),btn('Hlášení',()=>{
      const target=select(choices,pick.value)
      catalogPopup('Hlášení z terénu',all().length?[label('Cesta',target),
        btn('Pokračovat',()=>{if(target.value)report(find(target.value),'report');else toast('Vyberte cestu.')})]:
        fine('K hlášení potřebujete cestu z katalogu.'))
    })),title('Pořadí cest'),all().length?row(pick,add):fine('Cesty přidáte po načtení katalogu.'),
    ids.map((id,i)=>row(find(id)?btn(find(id).name,()=>openRoute(id)):'Nedostupné',i>0&&btn('↑',()=>move(i,i-1)),
      i<ids.length-1&&btn('↓',()=>move(i,i+1)),btn('×',()=>move(i,null),'','Odstranit z plánu'))),
    ids.length>0&&box('warning',icon('warn'),'Přístup a omezení neověřeny'),title('Moje příprava'),
    tasks.map((t,i)=>row(label(t.text,el('input',{type:'checkbox',checked:t.done,onchange(){t.done=this.checked;change(tasks)}})),
      btn('×',()=>change(tasks.filter((_,k)=>k!==i)),'','Odebrat úkol '+t.text))),
    row(task,btn('Přidat úkol',()=>{if(task.value.trim())change([...tasks,{text:task.value,done:false}])})),
    btn('Uložit jako šablonu',()=>{save('template',tasks.map(t=>t.text));toast('Šablona uložena')}),
    btn('Přidat úkoly ze šablony',()=>change([...tasks,...read('template',[]).map(text=>({text,done:false}))])),
    btn('Náhled sdílení',()=>{
      const text=inp('Vlastní zpráva')
      const items=ids.map(find).filter(shareable)
      const choices=items.map(()=>el('input',{type:'checkbox'}))
      catalogPopup('Sdílet výběr',fine('Zaškrtněte cesty, které chcete sdílet. Úkoly, deník a fotografie zůstanou v telefonu.'),
        !getBase().startsWith('https://')&&fine('Místní server · přidají se pouze názvy bez odkazů.'),
        items.map((r,i)=>label(r.name,choices[i])),text,btn('Náhled',()=>{
        const base=getBase()
        const chosen=items.filter((_,i)=>choices[i].checked)
        if(!chosen.length&&!text.value.trim())throw Error('Vyberte cestu nebo napište zprávu')
        recheck(chosen)
        const msg=selection(chosen,text.value,base.startsWith('https://')?base:'')
        catalogPopup('Náhled sdílení',el('pre',{},msg),btn('Sdílet',()=>{recheck(chosen);return share(msg)},'primary'))
      }))
    },'float'))
  }
  return {profile,edit,report,bookmark,history,diary,trip,addTrip,refreshPicker}
}
