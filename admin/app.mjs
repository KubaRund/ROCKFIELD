import {reviewGroups,reviewPayload,reviewPreview,exportable,exportText,duration,ruleContent,ruleText,setDuration} from './form.mjs'
import {definitionRequest,itemArea,conversionRequest} from './form.mjs'
import {client,actions,permits,packageRequest,roleChange,reportChange,parseCSV,readCSV,mapHeaders,reviewRows,selectedItems,states,labels} from './api.mjs'
import {esc as e,changed,validateSubmission,fromHistory,reviewImage,mediaPayload,preflight,locatePoint,editLine,sanitized,rulesSummary,branch,matches,numeric} from './form.mjs'

const $=q=>document.querySelector(q)
const shell=$('#shell')
const brand='<div class="brand">ROCKFIELD</div>'
// Rendering only uses trusted templates and escaped user content.
const pages={home:'Přehled',catalog:'Katalog',workspace:'Pracovní katalog',rules:'Omezení',reports:'Moderace',topo:'Fotky a topo',import:'Import',drafts:'Návrhy a vydání',offline:'Offline balíčky',roles:'Role a přístup',audit:'Historie změn',export:'Export'}
pages.tasks='Úkoly'
pages.definitions='Číselníky'
const icons=['▤','⌘','✎','△','◫','▧','↓','✓','▦','◎','↺','⇩','◷','≡']
const kinds={area:'Oblast',sector:'Sektor',rock:'Skála',route:'Cesta'}
const roles={owner:'Vlastník',editor:'Editor',reviewer:'Kontrolor',publisher:'Vydavatel',moderator:'Moderátor',disabled:'Pozastaveno'}
const statuses={submitted:'V kontrole',approved:'Schváleno',draft:'Návrh',returned:'Vráceno',published:'Vydáno'}
const queue={new:'Nové',assigned:'Převzato',waiting:'Čeká na podklady',forwarded:'Předáno',resolved:'Vyřešeno',rejected:'Zamítnuto'}
const label={name:'Název',grade:'Stupeň',scale:'Stupnice',length:'Délka (m)',source:'Zdroj',parentId:'Nadřazený objekt',access:'Přístup',orientation:'Orientace',protection:'Jištění',height:'Výška (m)',width:'Šířka (m)',inclination:'Sklon',terrain:'Terén',material:'Hornina',description:'Popis',surface:'Povrch',descent:'Sestup',approach:'Nástup',routeType:'Typ lezení',checkedAt:'Kontrola',changedAt:'Změna zdroje',expiresAt:'Expirace',aliases:'Aliasy',gradeOrder:'Řazení stupňů',restrictions:'Omezení',photos:'Galerie',rights:'Oprávnění',order:'Pořadí',lat:'Šířka WGS 84',lon:'Délka WGS 84'}
const rights={online:'Zobrazení',offline:'Offline',print:'Tisk',share:'Sdílení'}
icons.push('☷')
icons.push('⇄')
label.attributes='Další údaje'
let me,api,state,page='home',area='',q='',record,dirty=false,notifyTimer,busy=false
let pending,photo=0,line=0,undo=[],zoom=false,locked=false,selectedDraft='',caseId='',status=''
let callbacks=[]
let distribution=null,auditQuery='',auditAction='',sessionEnd,session
const bind=(fn,event='click')=>'data-'+event+'="'+(callbacks.push(fn)-1)+'"'
const btn=(text,fn,cls='')=>`<button type="button" class="${cls}" ${bind(fn)}>${text}</button>`
const panel=(title,body)=>`<section class="panel">${title?'<h2>'+title+'</h2>':''}${body}</section>`
const note=t=>'<p class="warning">△ '+t+'</p>'
const empty=t=>'<p class="muted">'+t+'</p>'
const list=rows=>'<div class="list">'+(rows.join('')||empty('Žádné položky ve výběru.'))+'</div>'
const row=(a,b)=>'<div class="row"><div>'+a+'</div><div>'+b+'</div></div>'
const opt=(values,current)=>Object.entries(values).map(([v,t])=>`<option value="${e(v)}"${v===current?' selected':''}>${e(t)}</option>`).join('')
const options=(items)=>Object.fromEntries(items.map(i=>[i.id,i.name+' · '+i.id]))
const text=(name,title,type='text',extra='required')=>`<label>${title}<input name="${name}" type="${type}" ${extra}></label>`
const item=id=>state.items.find(i=>i.id===id)
const restricted=()=>state.restricted!==false
const can=action=>permits(state,me.role,action)
const own=()=>me.role==='owner'
const editor=()=>own()||['editor','reviewer'].includes(me.role)
const publisher=()=>own()||me.role==='publisher'
const allowed=p=>own()||p==='definitions'&&state.definitionManager||(['home','catalog','rules','topo','offline','roles','tasks'].includes(p)||p==='reports'&&me.role==='moderator'||p==='drafts'&&me.role!=='moderator')
const inWorkspace=()=>page==='workspace'
const personal=id=>state.personal?.get(id)
const editingItems=()=>inWorkspace()?state.workItems:state.items
const scoped=()=>branch(editingItems(),area)
const byOrder=(a,b)=>(a.order??Infinity)-(b.order??Infinity)||a.name.localeCompare(b.name,'cs',{numeric:true})
let editVersion=0
const filtered=()=>scoped().filter(i=>matches(i,q))
const badge=v=>'<span class="badge">'+e(v)+'</span>'
const date=v=>v?new Date(v).toLocaleString('cs-CZ'):'Bez údaje'
const replace=i=>{
 record=structuredClone(i)
 editVersion=personal(i?.id)?.version??0
 photo=line=0;undo=[];zoom=locked=false
}
const permit=()=>!dirty||confirm('Zahodit rozpracované změny? Zrušením se vrátíte k úpravám.')
let focusAfter,correction,focusHeading=false
function focusControl(el){
 if(!el)return
 if(shell.inert){focusAfter=el;return}
 for(let parent=el.parentElement;parent;parent=parent.parentElement)if(parent.localName==='details')parent.open=true
 el.focus({preventScroll:true})
 el.scrollIntoView({block:'nearest',inline:'nearest'})
}
function revealSection(){
 const current=$('nav button.on')
 if(!current)return
 const nav=current.closest('nav')
 const rect=current.getBoundingClientRect(),bounds=nav.getBoundingClientRect()
 if(rect.right>bounds.right)nav.scrollLeft+=rect.right-bounds.right+10
 else if(rect.left<bounds.left)nav.scrollLeft-=bounds.left-rect.left+10
 if(rect.bottom>bounds.bottom)nav.scrollTop+=rect.bottom-bounds.bottom+10
 else if(rect.top<bounds.top)nav.scrollTop-=bounds.top-rect.top+10
}
window.addEventListener('resize',revealSection)
// Capture the current control before replacing the shell. Complete only after
// the view has rendered and wait for async actions to release the inert shell.
function prepareViewFocus(){
 clearNotice()
 const navigate=focusHeading||$('#admin-heading')?.dataset.view!==page||shell.inert
 const active=document.activeElement
 const restore=!navigate&&shell.contains(active)&&active.matches(':focus-visible')
 const index=restore?[...shell.querySelectorAll(active.localName)].indexOf(active):-1
 return ()=>{
   const heading=$('main h1')||$('main')
   if(!heading)return
   heading.id='admin-heading'
   heading.tabIndex=-1
   heading.dataset.view=page
   $('#skip').hidden=false
   const current=$('nav button.on')
   if(current){
     current.setAttribute('aria-current','page')
     revealSection()
   }
   document.title=(heading.localName==='h1'?heading.textContent+' · ':'')+'Správa ROCKFIELD'
   focusHeading=false
   if(navigate)focusControl(heading)
   else if(restore){
     const next=shell.querySelectorAll(active.localName)[index]
     focusControl(next&&next.type===active.type&&next.name===active.name&&
       (active.localName!=='button'||next.textContent===active.textContent)?next:heading)
   }
 }
}
function clearNotice(){
 clearTimeout(notifyTimer)
 if(correction?.getAttribute('aria-describedby')==='notice-message'){
   correction.removeAttribute('aria-describedby')
   correction.removeAttribute('aria-invalid')
 }
 correction=null
 $('#notice').hidden=true
 $('#notice-message').textContent=''
}
function returnToField(){
 const target=correction?.isConnected?correction:$('#admin-heading')||$('.login input')
 focusControl(target)
}
$('#skip').onclick=event=>{event.preventDefault();focusControl($('#admin-heading'))}
$('#notice-return').onclick=returnToField
$('#notice').onkeydown=event=>{
 if(event.key==='Escape'){event.preventDefault();returnToField()}
}
const invalidFields='input:invalid,textarea:invalid,select:invalid'
shell.addEventListener('invalid',event=>{
 event.preventDefault()
 const field=event.target
 if(field.form&&field.form.querySelector(invalidFields)!==field)return
 const label=field.labels?.[0]?.innerText.trim()||field.getAttribute('aria-label')||'povinný údaj'
 notify((field.validity.valueMissing?'Doplňte pole „':'Zkontrolujte pole „')+label+'“.',true,field)
},true)
shell.addEventListener('input',()=>{if(correction)clearNotice()},true)
shell.addEventListener('focusin',event=>{
 if(event.target.matches(':focus-visible'))event.target.scrollIntoView({block:'nearest',inline:'nearest'})
})
function go(p,i){
 if(!permit())return
 focusHeading=true
 const switchContext=(p==='workspace')!==inWorkspace()
 if(switchContext)area=q=''
 dirty=false;pending=null;page=p;status=''
 replace(i||filtered().find(r=>r.id===record?.id)||filtered()[0])
 if(p==='collections')return reload()
 if(p==='merges')return reload()
 if(p==='offline'&&can('packages'))return loadDistribution()
 render()
}
function notify(msg,error=false,control){
 clearNotice()
 const el=$('#notice')
 el.className=error?'error':''
 el.setAttribute('role',error?'alert':'status')
 $('#notice-message').textContent=msg
 $('#notice-return').hidden=!error
 el.hidden=false
 if(!error){notifyTimer=setTimeout(clearNotice,6500);return}
 correction=control?.isConnected?control:$('.login input')||$('#admin-heading')
 if(correction?.matches(invalidFields)){
   correction.setAttribute('aria-invalid','true')
   correction.setAttribute('aria-describedby','notice-message')
 }
 focusControl(el)
}
function login(){
 clearNotice()
 document.title='Správa průvodce · ROCKFIELD'
 $('#skip').hidden=true
 focusAfter=null
 clearTimeout(sessionEnd)
 session?.abort()
 session=null
 distribution=null;auditQuery=auditAction=''
 me=api=state=record=pending=null
 callbacks=[];page='home';q=area=selectedDraft=caseId=status='';dirty=false;undo=[]
 shell.innerHTML=`<section class="panel login"><div class="hero">${brand}</div><form class="stack" ${bind(async f=>{
  const data=Object.fromEntries(new FormData(f))
  f.reset()
  me=await client()('/login',data)
  session=new AbortController()
  const {signal}=session
  const request=client(me.token,'',signal)
  delete me.token
  const expires=Date.now()+8*3600_000
  api=async(...args)=>{
   const result=await request(...args)
   signal.throwIfAborted()
   clearTimeout(sessionEnd)
   sessionEnd=setTimeout(()=>{login();notify('Platnost relace skončila. Přihlaste se znovu.',true)},
     Math.min(15*60000,expires-Date.now(),me.expiresAt?Date.parse(me.expiresAt)-Date.now():Infinity))
   return result
  }
  await reload()
 },'submit')}>
 <div class="cap">Redakce průvodce</div>
 <h1>Správa průvodce</h1>
 ${text('username','Jméno správce','text','required autocomplete="username"')}
 ${text('password','Heslo','password','required autocomplete="current-password"')}
 ${text('otp','Jednorázový kód','text','required inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code"')}
 <button class="primary">Přihlásit se →</button>
 <small>Použijte aktuální kód z ověřovací aplikace nebo místní konzole správce.</small></form></section>`
}
async function showSecurity(){
 if(!permit())return
 const status=await api('/security')
 page='security';dirty=false;pending=null
 replace(item(record?.id)||scoped()[0])
 state.security=status
 render()
 requestAnimationFrame(()=>$('#security-heading')?.focus())
}
function securityPage(){
 const info=state.security
 if(!info)return panel('Zabezpečení',btn('Načíst stav',showSecurity))
 const perform=async(change)=>{
   const f=$('#security-form')
   const data=Object.fromEntries(new FormData(f))
   f.reset()
   if(!data.password||!/^\d{6}$/.test(data.otp))throw Error('Zadejte dosavadní heslo a šestimístný kód.')
   const b={password:data.password,otp:data.otp}
   if(change){
     if(data.newPassword.length<12||data.newPassword!==data.repeat)throw Error('Nové heslo musí mít nejméně 12 znaků a oba zápisy se musí shodovat.')
     await api('/security/password',{...b,newPassword:data.newPassword})
     login();notify('Heslo změněno. Přihlaste se novým heslem a dalším kódem.')
   }else{
     await api('/security/revoke',b)
     await showSecurity()
     notify('Ostatní relace byly ukončeny.')
   }
 }
 return panel('Přihlášení správce',`<div class="stack">
   <strong id="security-heading" tabindex="-1">Aktivní relace · ${e(info.sessions)}</strong>
   ${row('Nejzazší konec relace',date(info.expiresAt))}
   <p>${info.factor==='totp'?'Ověřovací aplikace · na každou akci použijte další kód.':'Kód z místní konzole. Ověřovací aplikaci lze zapnout v soukromé konzoli příkazem node server/manage.mjs enroll a jménem správce.'}</p>
   <form id="security-form" class="stack" ${bind(()=>{},'submit')}>
     ${text('password','Dosavadní heslo','password','required autocomplete="current-password"')}
     ${text('otp','Nový ověřovací kód','text','required inputmode="numeric" autocomplete="one-time-code" maxlength="6"')}
     ${btn('Ukončit ostatní relace',()=>perform(false))}
     <h3>Změna hesla</h3><small>12 až 128 znaků. Skončí všechna přihlášení včetně tohoto.</small>
     ${text('newPassword','Nové heslo','password','autocomplete="new-password" maxlength="128"')}
     ${text('repeat','Zopakujte nové heslo','password','autocomplete="new-password" maxlength="128"')}
     ${btn('Změnit heslo a odhlásit',()=>perform(true),'primary')}
   </form></div>`)
}
async function reload(){
 const next=await api('/state')
 if(own()&&!next.fieldPolicy){
   const {items}=await api('/workspace')
   next.personal=new Map(items.map(row=>[row.item.id,row]))
   const joined=new Map(next.items.map(i=>[i.id,i]))
   for(const row of items)if(!row.published)joined.set(row.item.id,row.item)
   next.workItems=[...joined.values()]
   if(inWorkspace()){
     state=next
     if(area&&!joined.has(area))area=''
     if(!dirty)replace(scoped().find(r=>r.id===record?.id)||filtered()[0])
     return render()
   }
 }
 if(page==='security')next.security=await api('/security')
 if(page==='collections'&&own()&&next.restricted)next.editorial=await api('/collections')
 if(page==='merges'&&own()&&next.restricted)next.merging=await api('/merges')
 state=next;if(area&&!item(area))area=""
 if(!dirty)replace(item(record?.id)||scoped()[0])
 if(page==='offline'&&can('packages'))return loadDistribution()
 render()
}
async function loadDistribution(){
 distribution=null
 render()
 distribution=await api('/packages')
 render()
}
async function send(path,body,target=page,method){
 const result=await api(path,body,method)
 dirty=false;pending=null;page=target
 if(result.id)selectedDraft=result.id
 try{await reload()}catch(err){notify('Změna uložena, ale přehled se nepodařilo obnovit.',true);throw err}
 notify('Hotovo · '+(result.ids?'Počet návrhů '+result.ids.length:'Změna zaznamenána'))
}
function render(){
 const finishFocus=prepareViewFocus()
 callbacks=[]
 if(state.fieldPolicy){renderLimited();finishFocus();return}
 const views={export:exportView,home,catalog:catalog,workspace:catalog,rules:catalog,topo:catalog,drafts,reports,import:imports,roles:users,audit,offline,tasks:workQueue}
 views.definitions=definitionsPage
 views.security=securityPage
 if(own()&&restricted())pages.collections='Kolekce'
 else delete pages.collections
 views.collections=collectionPage
 if(own()&&restricted())pages.merges='Duplicity'
 else delete pages.merges
 views.merges=mergePage
 const content=views[page]()
 shell.innerHTML=`<nav aria-label="Správa">${brand}
 ${Object.keys(pages).map((p,n)=>allowed(p)?btn('<span aria-hidden="true">'+icons[n]+'</span>'+pages[p],()=>go(p),page===p?'on':''):'').join('')}
 <div class="cap">${e(roles[me.role])}</div></nav>
 <div><header><div class="tools">
 <select aria-label="Oblast" ${bind(el=>{
   if(!permit()){el.value=area;return}
   area=el.value;dirty=false;q='';pending=null;replace(scoped()[0]);render()
 },'change')}>${opt({'':'Všechny oblasti',...options(editingItems().filter(i=>i.kind==='area'))},area)}</select>
 <form ${bind(f=>{if(permit()){dirty=false;q=f.elements.q.value;replace(filtered()[0]);go(inWorkspace()?'workspace':'catalog',record)}},'submit')}>
 <input name="q" type="search" aria-label="Hledat" placeholder="Hledat…" title="Název, ID, stupeň nebo zdroj" value="${e(q)}"></form></div>
 <div class="tools"><code>v${e(state.version)} · ${e(me.username)}</code>
 ${btn('Zabezpečení',showSecurity)}
 ${btn('↻ Obnovit',async()=>{if(permit()){dirty=false;pending=null;await reload()}})}
 ${btn('Odhlásit',async()=>{if(permit()){try{await api('/logout',{})}finally{login()}}})}</div></header>
 <main><div class="cap">Správa průvodce &nbsp; / &nbsp; Redakce &nbsp; / &nbsp; ${e(editingItems().find(i=>i.id===area)?.name||'Přehled')}</div>
 <div class="title"><h1>${e(page==='home'?'Přehled oblasti':page==='security'?'Zabezpečení':pages[page])}</h1>
 <div class="tools">${own()?btn('↓ Načíst soubor',()=>go('import')):''}${editor()?btn('＋ Přidat položku',()=>create(),'primary'):''}</div></div>${content}</main></div>`
 finishFocus()
}
let workFilter='all'
const late=t=>!['closed','done'].includes(t.status)&&Date.parse(t.due)<Date.now()
function workQueue(){
 const records=scoped()
 const fields=['restrictions','source','photos','access','protection','grade','rights','description']
 const staff=Object.fromEntries(state.users.filter(u=>u.role!=='disabled'&&
   (!u.expiresAt||Date.parse(u.expiresAt)>Date.now())).map(u=>[u.username,u.username]))
 const assignees={'':'Bez přiřazení',...staff}
 const states={open:'Otevřeno',waiting:'Čeká na zdroj',done:'Zpracováno',closed:'Uzavřeno'}
 const create=own()&&records.length?panel('Naplánovat kontrolu',`<form class="stack" ${bind(f=>{
   const data=Object.fromEntries(new FormData(f))
   data.due=new Date(data.due+'Z').toISOString()
   workFilter='all'
   return send('/tasks',data)
 },'submit')}>
 <label>Položka úkolu<select name="itemId">${opt(options(records))}</select></label>
 <label>Pole kontroly<select name="field">${opt(Object.fromEntries(fields.map(k=>[k,label[k]])))}</select></label>
 <label>Pověřený správce<select name="assignee">${opt(assignees)}</select></label>
 <label>Priorita<select name="priority">${opt({normal:'Běžná',urgent:'Naléhavá'})}</select></label>
 ${text('due','Termín (UTC)','datetime-local')}${text('reason','Zadání')}
 <button class="primary">Vytvořit úkol</button></form>`):''
 const filters={all:'Vše',mine:'Moje',free:'Nepřiřazené',waiting:'Čeká na zdroj',over:'Po termínu'}
 const tasks=(state.tasks||[]).filter(t=>(!area||records.some(r=>r.id===t.itemId))&&
   ({all:true,mine:t.assignee===me.username,free:!t.assignee,waiting:t.status==='waiting',over:late(t)})[workFilter])
   .sort((a,b)=>Number(b.priority==='urgent')-Number(a.priority==='urgent')||Date.parse(a.due)-Date.parse(b.due))
 const jobs=tasks.map(t=>{
   const target=item(t.itemId)
   const update=(status,extra={})=>{
     const reason=own()?prompt('Důvod změny úkolu'):undefined
     if(own()&&!reason?.trim())return
     return send('/tasks/'+t.id,{revision:t.revision,status,reason,...extra})
   }
   return '<div class="stack">'+row(target?btn(e(target.name)+' · '+e(label[t.field]),()=>go(t.field==='restrictions'?'rules':'catalog',target)):e(t.itemId),badge(states[t.status]))+
     '<p>'+e(t.reason)+'</p>'+row((t.priority==='urgent'?'Naléhavé · ':'')+e(t.assignee||'Bez přiřazení'),date(t.due))+
     (late(t)?note('Po termínu'):'')+
     (t.status==='closed'?'':'<div class="tools">'+(target?btn('Čekat na zdroj',()=>update('waiting'))+
       btn('Označit zpracované',()=>update('done')):'')+(own()?btn('Uzavřít úkol',()=>update('closed')):'')+'</div>'+
       (own()&&target?`<form class="stack" ${bind(f=>update('open',{assignee:f.elements.assignee.value,
         due:new Date(f.elements.due.value+'Z').toISOString()}),'submit')}>
         <label>Předat správci<select name="assignee">${opt(assignees,t.assignee)}</select></label>
         ${text('due','Nový termín (UTC)','datetime-local','required value="'+e(t.due.slice(0,16))+'"')}
         <button>Předat a otevřít</button></form>`:''))+'</div>'
 })
 return '<div class="cols">'+panel('Fronta kontrol','<label>Zobrazit<select '+bind(el=>{workFilter=el.value;render()},'change')+'>'+opt(filters,workFilter)+'</select></label>'+list(jobs))+create+'</div>'
}
function home(){
 const items=scoped(),routes=items.filter(i=>i.kind==='route')
 const issues=items.filter(i=>i.restrictions?.length&&rulesSummary(i.restrictions).status==='Neověřeno')
 const expiring=items.filter(i=>i.expiresAt&&Date.parse(i.expiresAt)<=Date.now()+7*86400_000)
   .sort((a,b)=>Date.parse(a.expiresAt)-Date.parse(b.expiresAt))
 const working=state.drafts.filter(d=>d.status!=='published'&&(!area||items.some(i=>i.id===d.item.id||i.id===d.item.parentId)))
 const incoming=state.reports.filter(r=>!['rejected','resolved'].includes(r.status)&&items.some(i=>i.id===r.itemId))
 const count=(n,t,p)=>btn('<strong>'+String(n).padStart(2,'0')+'</strong>'+t,()=>go(p))
 const stat=(title,pred)=>{const n=routes.filter(pred).length;return row(title,n+' / '+routes.length)+'<progress aria-label="'+title+'" max="'+routes.length+'" value="'+n+'"></progress>'}
 const tasks=[...(state.tasks||[]).filter(t=>late(t)&&items.some(i=>i.id===t.itemId)).map(t=>
   row('Po termínu · '+e(item(t.itemId).name),btn('Otevřít úkoly',()=>{workFilter='over';go('tasks')}))),
 ...issues.map(i=>row('△ '+e(i.name),btn('Ověřit omezení',()=>go('rules',i)))),
 ...expiring.map(i=>row(e(i.name)+' · '+date(i.expiresAt),btn(Date.parse(i.expiresAt)<=Date.now()?'Platnost skončila':'Vyprší do týdne',()=>go('catalog',i)))),
 ...incoming.map(r=>row(e(item(r.itemId)?.name),btn('Hlášení · '+e(queue[r.status]),()=>{caseId=r.id;go('reports')}))),
 ...working.map(d=>row(e(d.item.name),btn(e(statuses[d.status]),()=>{selectedDraft=d.id;go('drafts')})))]
 return `<div class="stack">${workCard()}<div class="stat">${allowed('reports')?count(incoming.length,'Hlášení z terénu','reports'):''}${count(issues.length,'Omezení ke kontrole','rules')}${allowed('drafts')?count(working.length,'Rozpracované změny','drafts'):''}</div>
 <div class="cols">${panel('Co vyžaduje pozornost',!items.length&&!tasks.length?empty("Katalog je prázdný. Vlastník může připravit celou oblast v pracovním katalogu. Zveřejnění vyžaduje doložený původ a nezávislou kontrolu."):list(tasks))}
 <div class="stack">${panel('Pokrytí oblasti',routes.length?stat('Cesty se stupnicí',i=>i.scale)+stat('Ověřené linie',i=>item(i.parentId)?.photos?.some(p=>p.rights?.online&&p.lines?.some(l=>l.routeId===i.id&&l.verified)))+stat('Povolený offline text',i=>i.rights?.offline):empty('Žádné vydané cesty.'))}
 ${panel('Naposledy v katalogu',list(items.slice().sort((a,b)=>b.revision-a.revision).slice(0,5).map(i=>row(btn(e(i.name),()=>go('catalog',i)),badge('v'+i.revision)))))}</div></div></div>`
}
function workCard(){
 if(!own())return ''
 const rows=[...state.personal.values()]
 const count=rows.filter(r=>!r.published).length
 const target=rows.findLast(r=>!r.published)
 return '<section class="panel workspace-card"><div><h2>Pracovní katalog'+(count?' · '+count:'')+'</h2>'+
   '<p>Oblast, sektory, skály i cesty můžete připravit sami. Uložené změny vidíte jen vy. Vydání probíhá zvlášť.</p></div>'+
   (target?btn('Pokračovat v práci',()=>go('workspace',target.item),'primary'):
   btn('Založit oblast',()=>create(true),'primary'))+'</section>'
}
function create(root=false){
 if(!permit())return
 const parent=root?null:editingItems().find(i=>i.id===record?.id)
 const kind=({area:'sector',sector:'rock',rock:'route',route:'route'})[parent?.kind]||'area'
 dirty=false;q=''
 if(!parent)area=''
 go(root||inWorkspace()?'workspace':'catalog',{name:'',kind,id:'D-'+crypto.randomUUID().slice(0,12),parentId:parent?.kind==='route'?parent.parentId:parent?.id||null,revision:0,rights:{online:false,offline:false,share:false,print:false},demo:false,verified:false,proof:''})
}
function workStatus(row){
 if(row?.stale)return 'Nutné porovnání'
 if(row?.published)return 'Shodné s vydáním'
 return row?'Rozpracováno':'Vydáno'
}
function workControls(i,previous){
 const saved=personal(i.id)
 if(!inWorkspace()&&(saved||page==='topo'||!own()||state.archived.some(a=>a.id===i.id)))return ''
 const save=async()=>{
   const {photos,...body}=i
   if((photos?.length||previous?.photos?.length)&&!inWorkspace()&&changed(previous,i).includes('photos'))throw Error('Změny snímků patří do samostatné kontroly médií.')
   validateSubmission(body,editingItems(),false)
   const reason=prompt('Důvod uložení pracovní kopie')
   if(!reason?.trim())return
   area=q=''
   await send('/workspace',{item:body,version:editVersion,reason},'workspace')
   notify('Uloženo v pracovním katalogu. Změnu vidíte jen vy.')
 }
 const canReconcile=Number.isSafeInteger(saved?.reconcileRevision)&&saved.reconcileRevision===previous?.revision
 const remove=()=>{
   if(!permit())return
   if(canReconcile){
     if(!confirm('Porovnali jste obě verze? Pracovní kopii této položky nahradí vydaná verze. Vaše rozpracované podřízené položky zůstanou uložené.'))return
     const reason=prompt('Důvod převzetí vydané verze')
     if(reason?.trim())return send('/workspace/remove',{id:i.id,version:editVersion,reason,reconcileRevision:saved.reconcileRevision})
     return
   }
   const reason=prompt('Odstranit pouze vaši pracovní kopii? Uveďte důvod. Vydaná verze i předané návrhy zůstanou beze změny.')
   if(reason?.trim())return send('/workspace/remove',{id:i.id,version:editVersion,reason})
 }
 const promote=()=>{
   if(dirty)throw Error('Nejdříve uložte provedené změny do pracovního katalogu.')
   const candidate={...i}
   if(saved.hasMedia){
     if(!can('media')||!previous?.photos?.length)throw Error('Nejprve obnovte oprávnění k původním snímkům.')
     candidate.photos=previous.photos
   }
   validateSubmission(candidate,state.items,true)
   const reason=prompt('Vytvořit samostatný návrh pro redakci? Uveďte důvod změny a původ údajů.')
   if(!reason?.trim())return
   q=area=''
   return send('/drafts',{item:candidate,workspaceVersion:editVersion,reason},'drafts')
 }
 const saveButton=btn('Uložit rozpracované',save,inWorkspace()?'primary':'')
 if(!inWorkspace())return saveButton
 let controls=saved?.published||saved?.stale?'':saveButton
 if(saved){
   const open=saved.draftId&&state.drafts.find(d=>d.id===saved.draftId&&d.author===me.username)
   let ancestor=i.parentId,blocked=false
   for(let depth=0;depth<3&&ancestor;depth++){
     if(!item(ancestor)||personal(ancestor)&&!personal(ancestor).published){blocked=true;break}
     ancestor=item(ancestor).parentId
   }
   if(open)controls+=btn('Otevřít předaný návrh',()=>{selectedDraft=open.id;go('drafts')})
   else if(!saved.stale&&!saved.published)controls+=blocked?
     empty('Před vytvořením návrhu vydejte nadřazené položky od oblasti dolů.'):
     btn('Vytvořit návrh pro redakci',promote)
   if(canReconcile)controls+=btn('Převzít vydanou verzi a zachovat potomky',remove,'primary')
   else if(!saved.stale||!state.workItems.some(r=>r.parentId===i.id&&personal(r.id)))
     controls+=btn('Odstranit pracovní kopii',remove,'danger')
 }
 return '<div class="workspace-actions">'+controls+'</div>'
}
function workHeader(i,previous){
 const saved=personal(i.id)
 const add={area:'Přidat sektor',sector:'Přidat skálu',rock:'Přidat cestu',route:'Přidat další cestu'}
 return '<div class="soft stack">'+
   row(badge(saved||previous?workStatus(saved):'Nová položka'),saved?'Uloženo · '+date(saved.updatedAt):'')+
   (saved?.stale?note(saved.reconcileRevision!=null&&saved.reconcileRevision===previous?.revision?
     'Porovnejte svou kopii s vydanou verzí '+e(previous.revision)+'. Převzetí odstraní úpravy jen v této kopii. Rozpracované položky pod ní zůstanou zachované.':
     'Změnila se vydaná verze nebo nadřazená položka. Nejdříve porovnejte změny od oblasti směrem k cestě. Při nejasné vazbě nelze podřízené kopie automaticky přesunout.'):
   saved?.published?empty('Kopie už byla vydána. Před další úpravou ji odeberte.'):
   empty('Pracovní kopii vidíte jen vy. Zadejte pouze doložené údaje. Co neznáte, nechte prázdné.'))+
   (saved?.hasMedia||previous?.photos?.length?empty('Snímky se nekopírují. Jejich úpravy patří do sekce Fotky a topo.'):'')+
   (!saved?.stale&&(previous||saved)?btn(add[i.kind],()=>create()):'')+'</div>'
}
function catalogTree(active){
 const nodes=scoped().slice().sort(byOrder)
 const byId=new Map(nodes.map(i=>[i.id,i]))
 const selected=new Set(active)
 const visible=new Set(selected)
 for(const i of active){
   let p=byId.get(i.parentId)
   while(p&&!visible.has(p)){visible.add(p);p=byId.get(p.parentId)}
 }
 const children=new Map()
 for(const i of nodes){
   if(!visible.has(i))continue
   const key=byId.has(i.parentId)?i.parentId:null
   if(!children.has(key))children.set(key,[])
   children.get(key).push(i)
 }
 const tree=parentId=>(children.get(parentId)||[]).map(i=>{
   const saved=inWorkspace()?personal(i.id):null
   const tag=saved?'<span class="working'+(saved.stale?' conflict':'')+'">'+workStatus(saved)+'</span>':''
   const title=e(i.name)+' '+e(i.grade||'')+tag
   return (selected.has(i)?btn(title,()=>go(page,i),i.kind+(record?.id===i.id?' on':'')):'<small>'+title+'</small>')+tree(i.id)
 }).join('')
 const archive=editor()&&!inWorkspace()?'<details><summary>Archiv ('+state.archived.length+')</summary>'+
   state.archived.map(i=>btn(e(i.name)+' · Obnovit',()=>go('catalog',archivedDraft(i)))).join('')+'</details>':''
 return panel('Strom oblasti',(q?btn('Zrušit hledání',()=>{q='';render()}):'')+
   (inWorkspace()?btn('Založit oblast',()=>create(true)):'')+
   '<div class="tree">'+(tree(null)||empty(q?'Nenalezeno.':'Zatím bez položek.'))+'</div>'+archive)
}
function invalidateCheck(obj,el){
 obj.verified=false
 const check=el.closest('[data-verified-group]')?.querySelector('[data-verification]')
 if(check)check.checked=false
}
function field(obj,key,title=label[key],type='text'){
 const rule=record?.restrictions?.includes(obj)
 const scopedCheck=rule||record?.attributes?.includes(obj)
 const val=rule&&key==='text'?ruleContent(obj):obj[key]
 const time=type==='datetime-local'
 const checkbox=type==='checkbox'
 const updater=el=>{
   let next=el.value
   if(checkbox) next=el.checked
   else if(!next.trim()) next=null
   else if(type==='number')next=Number(next)
   else if(time)next=new Date(next+'Z').toISOString()
   else if(Array.isArray(val)||['aliases','gradeOrder'].includes(key))next=next.split(',').map(s=>s.trim()).filter(Boolean)
   if(key==='parentId'&&obj===record&&state.definitions?.some(d=>d.areaId)){
     const root=itemArea({...obj,parentId:next},editingItems())
     if(obj.attributes?.some(a=>a.definition.areaId&&a.definition.areaId!==root)){
       el.value=val||''
       throw Error('Nejdříve zkontrolujte místní údaje této oblasti.')
     }
     obj.parentId=next;dirty=true;render();return
   }
   if(scopedCheck&&key!=='verified')invalidateCheck(obj,el)
   if(rule&&key==='verified'&&next&&(obj.conflict||duration(obj)==='unknown')){
     el.checked=false
     throw Error('Nejdříve vyřešte případný rozpor a doložte trvání omezení.')
   }
   if(rule&&key==='until'&&!next)setDuration(obj,'temporary')
   obj[key]=rule&&key==='text'?ruleText(next,duration(obj)):next
   dirty=true
   if(page==='topo')refreshPhotoPermissions()
   if($('#edit-preview'))$('#edit-preview').innerHTML=preview(record)
   if($('#edit-diff')&&page!=='topo')$('#edit-diff').innerHTML=editDifferences(record)
   $('#intake')?.replaceChildren()
   $('#conversion')?.replaceChildren()
 }
 const required=obj===record&&(['name','source','verified','proof','checkedAt','parentId'].includes(key)||
   key==='expiresAt'&&restricted()&&!inWorkspace())||obj===record?.rights&&key==='online'
 const binding=bind(updater,'input')+(required?' required':'')+(scopedCheck&&key==='verified'?' data-verification':'')
 if(checkbox)return '<label><input type="checkbox" '+binding+(val?' checked':'')+'>'+title+'</label>'
 if(type==='textarea')return '<label>'+title+'<textarea rows="3" '+binding+'>'+e(val)+'</textarea></label>'
 if(typeof type==='object')return '<label>'+title+'<select '+binding+'>'+opt(type,val)+'</select></label>'
 return `<label>${title}${time?' (UTC)':''}<input ${binding} type="${type}" ${type==='number'?'step="any"':''} value="${e(time?val?.slice(0,16):val)}"></label>`
}
function licenses(obj){
 return '<div class="tools">'+Object.keys(rights).map(k=>field(obj.rights,k,rights[k],'checkbox')).join('')+'</div>'+
 (obj===record?field(obj.rights,'export','Právo exportu','checkbox'):'')+
 field(obj,'proof','Odkaz na doklad práv · interní')+field(obj,'verified','Původ a oprávnění k použití jsem ověřil/a','checkbox')
}
const fieldTypes={text:'Text',number:'Číslo s jednotkou',date:'Datum',choice:'Jedna volba',multi:'Více voleb',link:'Odkaz na zdroj',scale:'Stupnice obtížnosti'}
function fieldDelegation(){
 if(!own())return ''
 const active=state.definitionDelegates||[]
 const employees=state.users.filter(u=>['editor','reviewer'].includes(u.role)&&u.areaId&&
   (active.some(a=>a.username===u.username)||item(u.areaId)&&(!u.expiresAt||Date.parse(u.expiresAt)>Date.now())))
 if(!employees.length)return ''
 const form=(staff,enabled)=>!staff.length?'':`<form class="stack" ${bind(f=>{
   const data=Object.fromEntries(new FormData(f))
   const user=staff.find(u=>u.username===data.username)
   f.reset()
   return send('/definitions/delegate',{...data,enabled,areaId:user.areaId})
 },'submit')}>
 <label>Pracovník a oblast<select name="username">${opt(Object.fromEntries(staff.map(u=>[u.username,u.username+' · '+u.areaId])))}</select></label>
 ${text('reason','Důvod pověření nebo odebrání')}
 ${text('password','Heslo vlastníka','password','required autocomplete="current-password"')}
 ${text('otp','Nový jednorázový kód','text','required inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code"')}
 <button>${enabled?'Pověřit správou polí':'Odebrat pověření'}</button></form>`
 return panel('Pověření ke správě místních polí',
   list(active.map(u=>'<strong>'+e(u.username)+' · '+e(u.areaId)+'</strong>'))+
   form(employees.filter(u=>!active.some(a=>a.username===u.username)),true)+form(active,false))
}
function batchFields(defs,areas){
 if(!own())return ''
 const fields=defs.filter(d=>d.type!=='scale')
 const labels=array=>opt({'':'Vyberte…',...Object.fromEntries(array.map(d=>
   [d.id,d.label+' · '+d.id+' · '+kinds[d.kind]+' · '+fieldTypes[d.type]+(d.unit?' ('+d.unit+')':'')]))})
 const targets=el=>{
   const from=fields.find(d=>d.id===el.value)
   el.form.elements.to.innerHTML=labels(fields.filter(d=>d.kind===from?.kind&&d.id!==from.id))
 }
 const load=async form=>{
   if(!permit())return
   const values=new FormData(form)
   const scope={from:values.get('from'),to:values.get('to')}
   const root=area||values.get('root')
   if(root)scope.areaId=root
   const ids=values.get('ids').trim()
   if(ids)scope.ids=ids.split(/[\s,]+/)
   if(!scope.ids&&!scope.areaId)throw Error('Zvolte oblast nebo zadejte ID položek.')
   const view=await api('/definitions/batch/preview',scope)
   dirty=false
   const out=$('#batch-rows')
   if(!view.rows.length){out.innerHTML=empty('V oblasti nejsou žádné vydané položky s původním údajem.');return}
   for(const input of form.elements)input.disabled=true
   const restart=()=>{
     if(!permit())return
     dirty=false
     out.replaceChildren()
     for(const input of form.elements)input.disabled=false
   }
   out.innerHTML=btn('Změnit rozsah',restart)+batchInputs(scope,view)
 }
 return panel('','<details><summary>Dávkový převod údajů</summary><div class="stack">'+
   note('Převod vyžaduje dvě ID stejné úrovně. Každý vybraný řádek vytvoří jeden neveřejný návrh.')+
   '<form class="stack" '+bind(load,'submit')+'><div class="grid">'+
   '<label>Původní ID dávky<select required name="from" '+bind(targets,'change')+'>'+labels(fields)+'</select></label>'+
   '<label>Nové ID dávky<select required name="to">'+labels([])+'</select></label></div>'+
   '<div class="grid"><label>Oblast převodu<select name="root">'+
   opt(area?{[area]:areas[area]}:{'':'Jen zadaná ID',...areas},area)+'</select></label>'+
   text('ids','ID položek','text','autocomplete="off"')+'</div>'+
   empty('Vyberte oblast, zadejte ID oddělená čárkou nebo použijte obojí. Nejvýše 100 položek.')+
   '<button>Načíst položky dávky</button></form><div id="batch-rows" class="stack"></div></div></details>')
}
function batchValue(d,id){
 const title='Nová hodnota · '+e(id)
 if(d.type==='choice')return '<label>'+title+'<select name="value">'+
   opt({'':'Vyberte…',...Object.fromEntries(d.choices.map(v=>[v,v]))})+'</select></label>'
 if(d.type==='multi')return '<label>'+title+'<textarea name="value" rows="3"></textarea></label>'+
   empty('Každou volbu na vlastní řádek v ověřeném pořadí.')
 return text('value',title,d.type==='link'?'url':d.type,d.type==='number'?'min="0" step="any"':'')
}
const batchDisplay=(d,value)=>e(JSON.stringify(value))+(d.unit?' '+e(d.unit):'')
function batchInputs(scope,view){
 const {from,to,version,rows}=view
 const describe=d=>'<div class="soft"><strong>'+e(d.label)+'</strong> · '+e(d.id)+' · v'+d.revision+
   '<p>'+fieldTypes[d.type]+' '+e(d.unit)+' · '+(d.filter?'Lze filtrovat':'Bez filtru')+' · '+e(d.areaId||'Globální')+'</p>'+
   (d.choices?'<p>'+d.choices.map(e).join(' · ')+'</p>':'')+'</div>'
 const inputs=rows.map(r=>{
   const name='<h3>'+e(r.name)+' · '+e(r.id)+' · r'+r.revision+'</h3>'
   if(r.blocked)return '<div>'+name+note(e(r.conflict))+'</div>'
   return '<section class="soft stack" data-convert="'+e(r.id)+'">'+name+
     '<p>Původní hodnota · '+batchDisplay(from,r.before.value)+'</p><small>'+e(r.before.source)+' · '+date(r.before.checkedAt)+'</small>'+
     '<div class="grid">'+batchValue(to,r.id)+text('source','Citace · '+e(r.id),'text','')+
     text('checkedAt','Kontrola v UTC · '+e(r.id),'datetime-local','step="0.001"')+
     text('proof','Doklad · '+e(r.id),'text','autocomplete="off"')+'</div>'+
     '<label><input type="checkbox" name="verified">Ověřit převod · '+e(r.id)+'</label></section>'
 }).join('')
 const invalidate=()=>{dirty=true;$('#batch-result').replaceChildren()}
 const compare=async f=>{
   invalidate()
   const entries=[]
   for(const section of f.querySelectorAll('[data-convert]')){
     const get=name=>section.querySelector('[name="'+name+'"]')
     if(!get('verified').checked)continue
     const id=section.dataset.convert
     const raw=get('value').value
     const value=to.type==='number'?(raw===''?null:Number(raw)):to.type==='multi'?raw.split('\n'):raw
     const when=get('checkedAt').value
     entries.push({id,revision:rows.find(r=>r.id===id).revision,verified:true,value,
       source:get('source').value,proof:get('proof').value,checkedAt:when?new Date(when+'Z').toISOString():null})
   }
   if(!entries.length)throw Error('Označte nejméně jeden ověřený řádek.')
   const proposal={...scope,version,fromRevision:from.revision,toRevision:to.revision,entries}
   const comparison=await api('/definitions/batch/preview',proposal)
   const out=$('#batch-result')
   out.innerHTML=batchConfirmation(proposal,comparison)
   out.scrollIntoView({block:'start'})
 }
 return '<h3>Vydání '+version+' · '+rows.length+' položek</h3><div class="grid">'+describe(from)+describe(to)+'</div>'+
   note('Zadejte pouze doložené hodnoty v cílových jednotkách. Označením řádku potvrzujete kontrolu hodnoty, celé položky, shodné citace a oprávnění. Převod nic nepřepočítá.')+
   '<form class="stack" novalidate '+bind(invalidate,'input')+' '+bind(compare,'submit')+'>'+inputs+
   (rows.some(r=>!r.blocked)?'<button>Porovnat vyplněné řádky</button>':'')+'</form><div id="batch-result"></div>'
}
function batchConfirmation(proposal,{rows,from,to,stamp,expires}){
 const save=f=>{
   const form=new FormData(f)
   const selected=form.getAll('selected').map(id=>({id,resolution:form.get('resolution-'+id)||''}))
   if(!selected.length)throw Error('Vyberte alespoň jeden návrh.')
   for(const s of selected){
     if(rows.find(r=>r.id===s.id).losses.length&&!s.resolution.trim())throw Error('Vysvětlete řešení ztrát pro položku '+s.id+'.')
   }
   return send('/definitions/batch',{proposal,stamp,confirmed:form.has('confirm'),reason:form.get('reason'),selected},'drafts')
 }
 const summary=rows.filter(r=>proposal.entries.some(x=>x.id===r.id)).map(r=>{
   const header='<h3>'+e(r.name)+' · '+e(r.id)+'</h3>'
   if(r.conflict)return '<div>'+header+note(e(r.conflict))+'</div>'
   return '<section class="soft stack">'+header+'<p>'+batchDisplay(from,r.before.value)+' → '+batchDisplay(to,r.after.value)+'</p>'+
     '<small>'+e(r.after.source)+' · '+date(r.after.checkedAt)+'</small>'+
     (r.losses.length?r.losses.map(s=>'<p class="warning">'+e(s)+'</p>').join('')+
       text('resolution-'+e(r.id),'Řešení ztrát · '+e(r.id),'text','maxlength="500"'):empty('Porovnání nezjistilo rozdíly v hodnotě ani v nastavení.'))+
     '<label><input type="checkbox" name="selected" value="'+e(r.id)+'">Převést · '+e(r.id)+'</label></section>'
 }).join('')
 return '<form class="stack" '+bind(save,'submit')+'><h3>Náhled dávky</h3>'+summary+
   (stamp?empty('Porovnání platí do '+date(expires)+'. Každá úprava hodnot vyžaduje nový náhled.')+
     text('reason','Důvod dávky','text','required maxlength="500"')+
     '<label><input type="checkbox" name="confirm" required>Potvrzuji výběr a vyřešení ztrát</label>'+
     '<button class="primary">Vytvořit vybrané návrhy převodu</button>':note('Opravte označené řádky a porovnejte je znovu.'))+'</form>'
}
function definitionsPage(){
 if(!own()&&!state.definitionManager)return note('Pověření ke správě místních polí již neplatí.')
 const defs=(state.definitions||[]).filter(d=>!d.areaId||!area||d.areaId===area)
 const areas=options(state.items.filter(i=>i.kind==='area'))
 const scopeName=d=>d.areaId?areas[d.areaId]:'Globální'
 const renderForm=d=>{
   const type=d?.type||'text'
   const selected=d?d.areaId||'':own()?area:me.areaId
   const scopes=d?{[selected]:scopeName(d)}:own()?{'':'Globální',...areas}:areas
   const types=d?{[type]:fieldTypes[type]}:own()?fieldTypes:Object.fromEntries(Object.entries(fieldTypes).filter(([k])=>k!=='scale'))
   const units=['m','cm','km','min','h','°','%','ks']
   const update=el=>{
     const f=el.form
     for(const label of f.querySelectorAll('[data-types]'))label.hidden=!label.dataset.types.split(' ').includes(el.value)
     if(el.value==='scale'){f.elements.kind.value='route';f.elements.filter.checked=false;f.elements.areaId.value=''}
     f.elements.areaId.disabled=el.value==='scale'
   }
   return `<form class="stack" ${bind(()=>dirty=true,'input')} ${bind(f=>send('/definitions',definitionRequest(f,d)),'submit')}>
     ${text('id','ID definice','text','required maxlength="40" pattern="[A-Za-z][A-Za-z0-9_\\-]{0,39}" value="'+e(d?.id)+'" '+(d?'readonly':''))}
     ${text('label','Popisek pole','text','required maxlength="80" value="'+e(d?.label)+'"')}
     <label>Platnost pole<select name="areaId" ${type==='scale'?'disabled':''}>${opt(scopes,selected)}</select></label>
     <label>Typ údaje<select name="type" ${bind(update,'change')}>${opt(types,type)}</select></label>
     <label data-types="text number date choice multi link" ${type==='scale'?'hidden':''}>Úroveň<select name="kind">${opt(d?{[d.kind]:kinds[d.kind]}:kinds,d?.kind)}</select></label>
     <label data-types="number" ${type==='number'?'':'hidden'}>Jednotka<select name="unit">${opt(Object.fromEntries(units.map(u=>[u,u])),d?.unit)}</select></label>
     <label data-types="choice multi scale" ${d?.choices?'':'hidden'}>Hodnoty po řádcích<textarea name="choices" rows="6">${e(d?.choices?.join('\n'))}</textarea></label>
     <label data-types="scale" ${type==='scale'?'':'hidden'}>Veřejná citace pořadí stupňů<input name="source" value="${e(d?.source)}"><small>Od nejnižšího stupně. Pouze pro cesty se shodnou citací.</small></label>
     <label data-types="text number date choice multi link" ${type==='scale'?'hidden':''}><input type="checkbox" name="filter" ${d?.filter?'checked':''}>Použít ve filtrech</label>
     ${text('reason','Důvod nastavení')}
     <button class="primary">Uložit definici</button>
     ${d?btn('Zrušit úpravy',()=>go('definitions')):''}
   </form>`
 }
 const edit=d=>{
   if(!permit())return
   dirty=false
   $('#definition-form').innerHTML=panel('Upravit · '+e(d.id),renderForm(d))
   $('#definition-form input[name=label]').focus()
 }
 const retire=d=>{
   if(!permit())return
   const reason=prompt('Trvale vyřadit ID '+d.id+'? Uveďte důvod.')
   if(reason?.trim())return send('/definitions',{retire:true,id:d.id,revision:d.revision,reason})
 }
 return '<style>label[data-types][hidden]{display:none}</style><div class="cols">'+panel('Pole a stupnice',
   note('Změny zde nic nezveřejní. Používané definice jsou uzamčené. Pro jiný typ založte nové ID.')+
   list(defs.map(d=>row('<strong>'+e(d.label)+'</strong><br>'+e(d.id)+' · v'+d.revision+' · '+kinds[d.kind]+' · '+fieldTypes[d.type]+'<br>'+e(scopeName(d)),
     own()||d.areaId?btn('Upravit',()=>edit(d))+btn('Vyřadit',()=>retire(d),'danger'):badge('Jen ke čtení')))))+
   '<div id="definition-form">'+panel('Nová definice',renderForm())+'</div></div>'+batchFields(defs,areas)+fieldDelegation()
}
function additionalFields(i){
 const root=itemArea(i,editingItems())
 const defs=(state.definitions||[]).filter(d=>d.kind===i.kind&&(!d.areaId||d.areaId===root))
 const scales=defs.filter(d=>d.type==='scale')
 const scale=scales.find(d=>d.id===i.scale)
 const apply=d=>{
   if(i.grade&&!d.choices.includes(i.grade))throw Error('Stávající stupeň do této stupnice nepatří. Nejprve ověřte zápis.')
   i.scale=d.id;i.gradeOrder=[...d.choices];dirty=true;render()
 }
 const options=defs.filter(d=>d.type!=='scale'&&!i.attributes?.some(a=>a.definition.id===d.id))
 const blank=d=>({definition:d,value:d.type==='multi'?[]:null,source:'',checkedAt:null,verified:false})
 const add=d=>{
   (i.attributes??=[]).push(blank(d))
   dirty=true;render()
 }
 const remove=a=>{
   if(!confirm('Odebrat údaj z návrhu?'))return
   i.attributes=i.attributes.filter(x=>x!==a)
   if(!i.attributes.length)delete i.attributes
   dirty=true;render()
 }
 const controls=(i.attributes||[]).map(a=>{
   const d=a.definition
   const targets=options.filter(x=>!item(i.id)?.attributes?.some(old=>old.definition.id===x.id))
   const convert=!inWorkspace()&&targets.length&&editor()&&item(i.id)?.attributes?.some(old=>old.definition.id===d.id)?
     '<label>Nové ID pro '+e(d.label)+'<select id="target-'+e(d.id)+'">'+opt({'':'Vyberte…',
       ...Object.fromEntries(targets.map(x=>[x.id,x.id+' · '+x.label+' · '+fieldTypes[x.type]]))})+'</select></label>'+
     btn('Převést údaj',()=>{
       const target=targets.find(x=>x.id===$('#target-'+d.id).value)
       if(!target)throw Error('Vyberte novou definici stejné úrovně.')
       if(dirty)throw Error('Převod začněte samostatně z vydané verze.')
       i.attributes=i.attributes.map(x=>x===a?blank(target):x)
       i.checkedAt=null;i.proof='';i.verified=false;dirty=true;render()
     }):''
   const title=e(d.label)+(d.unit?' ('+e(d.unit)+')':'')
   const value=d.type==='multi'?'<fieldset><legend>'+title+'</legend>'+d.choices.map(v=>
     '<label><input type="checkbox" '+(a.value.includes(v)?'checked':'')+' '+bind(el=>{
       a.value=el.checked?[...a.value,v]:a.value.filter(x=>x!==v)
       invalidateCheck(a,el)
       dirty=true;$('#intake')?.replaceChildren();$('#conversion')?.replaceChildren()
     },'change')+'>'+e(v)+'</label>').join('')+'</fieldset>':
     field(a,'value',title,d.type==='choice'?{'':'Bez údaje',...Object.fromEntries(d.choices.map(v=>[v,v]))}:d.type==='link'?'url':d.type)
   return '<div class="soft stack" data-verified-group>'+value+field(a,'source','Citace údaje · shodná s položkou')+
     field(a,'checkedAt','Datum kontroly údaje','datetime-local')+field(a,'verified','Hodnota ověřena','checkbox')+
     btn('Odebrat údaj',()=>remove(a),'danger')+convert+'</div>'
 }).join('')
 return (scales.length?'<h3>Stupnice z číselníku</h3>'+scales.map(d=>row(e(d.source),
   btn('Použít · '+e(d.label),()=>apply(d)))).join('')+(scale?field(i,'grade','Vybrat přesný stupeň',
     {'':'Bez údaje',...Object.fromEntries(scale.choices.map(v=>[v,v]))}):''):'')+
   (controls||options.length?'<h3>Další údaje</h3>'+controls+options.map(d=>btn('Přidat údaj · '+e(d.label),()=>add(d))).join(''):'')
}
function formFields(i){
 const level=Object.keys(kinds).indexOf(i.kind)
 const parentKind=Object.keys(kinds)[level-1]
 const parents=editingItems().filter(p=>p.kind===parentKind&&(!inWorkspace()||!personal(p.id)?.stale)).sort(byOrder)
 const available=Object.keys(kinds).filter((k,n)=>n===0?own():editingItems().some(p=>p.kind===Object.keys(kinds)[n-1]))
 const attrs={area:[],sector:['terrain','orientation'],rock:['height','width','material','inclination','surface','orientation','lat','lon'],route:['grade','scale','length','protection','routeType','orientation','gradeOrder']}[i.kind]
 return `<div class="grid">
 ${!i.revision&&!(inWorkspace()&&personal(i.id))?`<label>Typ<select ${bind(el=>{
   if(i.attributes?.length){el.value=i.kind;throw Error('Před změnou typu odeberte další údaje.')}
   const keys={area:[],sector:['terrain','orientation'],rock:['height','width','material','inclination','surface','orientation','lat','lon','visibility'],route:['grade','scale','length','protection','routeType','orientation','gradeOrder']}
   const removed=keys[i.kind].filter(k=>!keys[el.value].includes(k)&&i[k]!=null)
   if(removed.length&&!confirm('Změnou typu odeberete údaje mimo novou úroveň. Pokračovat?')){el.value=i.kind;return}
   for(const k of removed)delete i[k]
   i.kind=el.value;i.parentId=null;dirty=true;render()
 },'change')}>${opt(Object.fromEntries(available.map(k=>[k,kinds[k]])),i.kind)}</select></label>`:
 '<div>'+badge(kinds[i.kind])+'</div>'}
 ${level?field(i,'parentId','Nadřazený objekt',{'':'Vyberte…',...options(parents)}):''}
 ${field(i,'name')}${field(i,'aliases','Aliasy oddělené čárkou')}
 ${[...attrs,'order'].map(k=>field(i,k,k==='gradeOrder'?'Doložené řazení, oddělte čárkou':label[k],numeric.includes(k)?'number':'text')).join('')}
 ${i.kind==='rock'?field(i,'visibility','Viditelnost polohy',{'':'Neurčeno',exact:'Přesná',approximate:'Přibližná',hidden:'Skrytá'}):''}
 </div>${additionalFields(i)}${field(i,'description','Popis','textarea')}
 <details><summary>Přístup, nástup a sestup</summary>${['access','approach','descent'].map(k=>field(i,k,label[k],'textarea')).join('')}</details>`
}
function rules(i){
 const change=(r,el)=>{
   if(r.until&&el.value!=='temporary'&&!confirm('Změnou trvání odeberete datum konce. Pokračovat?')){
     el.value=duration(r);return
   }
   setDuration(r,el.value)
   dirty=true;render()
 }
 return (i.restrictions||[]).map((r,n)=>`<section class="soft stack" data-verified-group><h3>Omezení ${n+1}</h3>
 <label>Trvání omezení<select ${bind(el=>change(r,el),'change')}>${opt({unknown:'Neurčeno',temporary:'Dočasné',permanent:'Trvalé'},duration(r))}</select></label>
 ${duration(r)==='unknown'?empty('Bez doloženého trvání zůstane pravidlo neověřené.'):''}
 ${field(r,'text','Obsah a rozsah pravidla','textarea')}${field(r,'source')}
 <div class="grid">${Object.entries({from:'Platí od',...(duration(r)==='temporary'?{until:'Končí v'}:{}),checkedAt:'Ověřeno',reviewAt:'Další kontrola'}).map(([k,t])=>field(r,k,t,'datetime-local')).join('')}</div>
 ${field(r,'verified','Ověřeno podle podkladu','checkbox')}${field(r,'conflict','Rozpor mezi zdroji','checkbox')}
 ${btn('Odebrat pravidlo',()=>{if(confirm('Odebrat pravidlo v tomto návrhu?')){i.restrictions.splice(n,1);dirty=true;render()}},'danger')}</section>`).join('')+
 btn('＋ Přidat omezení',()=>{(i.restrictions??=[]).push({text:'',source:'',verified:false,conflict:false});dirty=true;render()})
}
function preview(i){
 const summary=rulesSummary(i.restrictions,Date.now(),navigator.onLine&&(!i.expiresAt||Date.parse(i.expiresAt)>Date.now()))
 return '<div class="preview"><div class="cap">Náhled průvodce</div><h3>'+e(i.name)+'</h3>'+
 note('Přístup neověřen. Posuďte pravidla všech úrovní.')+
 summary.entries.map(({rule:r,status,conflict})=>'<div class="soft">'+badge(status)+(conflict?' · Rozpor':'')+'<p>'+e(ruleContent(r))+'</p><small>'+e(r.source)+' · Od '+date(r.from)+' · '+(duration(r)==='permanent'?'Trvalé omezení':r.until?'Do '+date(r.until):'Konec nejasný')+' · Kontrola do '+date(r.reviewAt)+'</small></div>').join('')+
 (i.kind==='route'?row('Obtížnost',e(i.grade||'Bez údaje')+' '+e(i.scale||''))+row('Jištění',e(i.protection||'Bez údaje'))+row('Délka',i.length!=null?e(i.length)+' m':'Bez údaje'):'')+
 (i.attributes||[]).map(a=>row(e(a.definition.label),e(Array.isArray(a.value)?a.value.join(', '):a.value)+' '+e(a.definition.unit))).join('')+
 '<small>'+e(i.source)+'<br>Kontrola · '+date(i.checkedAt)+'</small></div>'
}
function archivedDraft(archived,source=archived){
 // Older archives can still carry grants. Keep the last warning text and
 // scope, never verification or attachments from a previous revision.
 const draft=fromHistory({...source,restrictions:archived.restrictions},archived.revision)
 for(const key of ['photos','attributes','source','proof','checkedAt','changedAt','expiresAt'])delete draft[key]
 for(const rule of draft.restrictions||[]){
   delete rule.source
   delete rule.checkedAt
   delete rule.reviewAt
 }
 // The registry compares exact JSON. Retain the archive's field order, but
 // leave cleared values absent from the request until the editor enters them.
 const order=Object.fromEntries(Object.keys(archived)
   .filter(key=>!['photos','attributes'].includes(key))
   .map(key=>[key,archived[key]===null?null:undefined]))
 return {...order,...draft}
}
async function showConversion(i,request){
 const {stamp,before,after,losses}=await api('/definitions/preview',request)
 const describe=a=>'<strong>'+e(a.definition.label)+' · '+e(a.definition.id)+'</strong><br>'+
   fieldTypes[a.definition.type]+' · '+e(JSON.stringify(a.value))+' '+e(a.definition.unit)+
   '<br><small>'+e(a.source)+' · '+date(a.checkedAt)+'</small>'
 const submit=f=>{
   const {reason,resolution,confirmed}=Object.fromEntries(new FormData(f))
   return send('/drafts',{item:i,reason,conversion:{stamp,resolution,confirmed:!!confirmed}},'drafts')
 }
 const container=$('#conversion')
 container.innerHTML=panel('Kontrola převodu',`<form class="stack" ${bind(submit,'submit')}>
   ${row('Původní údaj',describe(before))}${row('Nový údaj',describe(after))}
   ${losses.length?list(losses.map(x=>'<p class="warning">'+e(x)+'</p>'))+
     text('resolution','Jak jste vyřešili ztráty','text','required maxlength="500"'):empty('Zápis a jednotka zůstávají stejné.')}
   ${text('reason','Důvod převodu','text','required maxlength="500"')}
   <label><input type="checkbox" name="confirmed" required>Potvrzuji převod podle podkladu</label>
   <small>Po uložení bude třeba nezávislé schválení nové revize.</small>
   <button class="primary">Potvrdit a uložit návrh</button></form>`)
 container.scrollIntoView({block:'center'})
}
function catalog(){
 if(page==='topo'&&!can('media'))return panel('Fotky a topo',note('Příjem snímků a top není povolen. Registr schvaluje pouze textová data nebo chybí oprávnění k úpravám.'))
 const active=page==='topo'?filtered().filter(i=>i.kind==='rock'):filtered()
 if((page==='topo'&&record?.kind!=='rock')||(!dirty&&q&&record?.revision&&item(record.id)&&!active.some(r=>r.id===record.id)))replace(active[0])
 const left=catalogTree(active)
 const i=record
 if(!i&&inWorkspace())return '<div class="cols">'+left+(q?panel('Žádná shoda',empty('Zkuste jiný název, ID nebo zdroj.')):panel('Začněte vlastní oblastí',empty('Zvolte Založit oblast. Po uložení můžete rovnou přidat její sektory, skály a cesty.')))+'</div>'
 if(!i)return '<div class="cols">'+left+panel('',empty('Vyberte položku ve stromu nebo ji nejprve založte v katalogu.'))+'</div>'
 const previous=item(i.id)
 const saved=inWorkspace()?personal(i.id):null
 if(saved?.stale||saved?.published)return '<div class="triple">'+left+panel(e(i.name),
   '<div class="stack">'+workHeader(i,previous)+workControls(i,previous)+'</div>')+
   panel('Rozdíly',differences(previous&&{...previous,photos:undefined},i,undefined,['Vydaná verze','Moje kopie']))+'</div>'
 const validate=()=>{
   if(i.photos?.length&&!can('media'))throw Error('Chybí oprávnění ke zpracování příloh.')
   validateSubmission(i,state.items,restricted())
 }
 const exchanging=!inWorkspace()&&previous?.attributes?.some(a=>!i.attributes?.some(b=>b.definition.id===a.definition.id))&&
   i.attributes?.some(a=>!previous.attributes.some(b=>b.definition.id===a.definition.id))
 const save=()=>{
   validate()
   if(exchanging)return showConversion(i,conversionRequest(previous,i))
   const reason=prompt('Důvod změny a původ údajů')
   if(reason?.trim())return send('/drafts',{item:i,reason},'drafts')
 }
 const archive=()=>{
  const length=branch(state.items,i.id).length
  const reason=prompt('Pozastavit celý podstrom ('+length+' položek)? Uveďte důvod.')
  if(reason?.trim())return send('/archive',{id:i.id,revision:i.revision,reason},'home')
 }
 const body=`<div class="stack"><div class="row"><code>${e(i.id)} / v${e(i.revision)}</code>
 ${!inWorkspace()&&previous&&publisher()?btn('Archivovat',archive,'danger'):''}</div>
 ${inWorkspace()?workHeader(i,previous):''}
 ${page==='topo'?topo(i):page==='rules'?rules(i):formFields(i)}
 ${page==='catalog'&&state.archived.some(a=>a.id===i.id)?
   note('Obnova vyžaduje novou kontrolu omezení, původu a práv. Přílohy a vlastní pole se nepřebírají.')+rules(i):''}
 ${(inWorkspace()||page==='catalog'&&!state.archived.some(a=>a.id===i.id))?'<h3>Omezení přístupu</h3>'+rules(i):''}
 <hr><h3>Původ a práva</h3>${restricted()?note('Vydání vyžaduje expiraci a nezávislé schválení v registru pro přesnou podobu veřejné revize a povolené použití.'):''}${field(i,'source','Veřejná citace')}
 <div class="grid">${['checkedAt','changedAt','expiresAt'].map(k=>field(i,k,label[k],'datetime-local')).join('')}</div>
 ${licenses(i)}
 ${!inWorkspace()&&editor()&&restricted()&&i.photos?.length?btn('Zobrazit podklad pro registr',()=>{validate();return showIntake(i)})+'<div id="intake"></div>':''}
 ${exchanging?note('Zadejte novou hodnotu podle podkladu a znovu ověřte zdroj, doklad a čas kontroly. Ostatní změny patří do samostatného návrhu.')+'<div id="conversion"></div>':''}
 ${editor()?'<div class="tools save">'+btn('Náhled změn',render)+workControls(i,previous)+(inWorkspace()?'':btn(exchanging?'Náhled převodu':'Uložit návrh',save,'primary'))+'</div>':empty('Můžete prohlížet, ale nemáte oprávnění k úpravám.')}</div>`
 return '<div class="triple">'+left+panel(e(i.name||'Nová položka'),body)+'<div class="stack">'+panel('Před vydáním','<div id="edit-preview">'+preview(i)+'</div>')+
 panel('Rozdíly','<div id="edit-diff">'+editDifferences(i)+'</div>')+ '</div></div>'
}
function editDifferences(i){
 const current=item(i.id)
 if(inWorkspace()&&current)return differences({...current,photos:undefined},{...i,photos:undefined})
 return differences(current,i)
}
function differences(before,i,live,[oldTitle,newTitle]=['Výchozí','Nově']){
 const titles={...label,id:'ID položky',kind:'Typ',verified:'Ověření původu',proof:'Doklad práv',visibility:'Viditelnost polohy',demo:'Ukázkový záznam'}
 const show=(key,v)=>{
   if(v==null||v==='')return 'Bez údaje'
   if(typeof v==='boolean')return v?'Ano':'Ne'
   if(key==='kind')return e(kinds[v]||v)
   if(key==='visibility')return e(({exact:'Přesná',approximate:'Přibližná',hidden:'Skrytá'})[v]||v)
   if(key==='rights')return Object.entries({...rights,export:'Export'}).filter(([k])=>v[k]===true).map(([,name])=>name).join(', ')||'Bez oprávnění'
   return typeof v==='object'?e(JSON.stringify(v,(k,val)=>k==='src'?'[obraz]':val)):e(v)
 }
 const keys=changed(before,i).filter(k=>before||!['demo','id'].includes(k))
 return list(keys.map(k=>'<div><strong>'+e(titles[k]||k)+'</strong>'+
 (before?'<p>'+oldTitle+' · '+show(k,before[k])+'</p>':'')+
 (live&&live.revision!==i.revision?'<p>Nyní · '+show(k,live[k])+'</p>':'')+
 '<p>'+(before?newTitle+' · ':'')+show(k,i[k])+'</p></div>'))
}

const photoLicenses={'':'Vyberte licenci','CC0-1.0':'CC0-1.0','CC-BY-4.0':'CC-BY-4.0'}
function photoScopePermitted(rock){
 const now=Date.now()
 const valid=i=>i?.demo===false&&i.verified===true&&i.rights?.online===true&&
   i.proof?.trim()&&i.source?.trim()&&Date.parse(i.checkedAt)<=now&&
   (i.expiresAt?Date.parse(i.expiresAt)>now:!restricted())
 // Editing the local expiry or rights cannot revive a lapsed published grant.
 if(!can('media')||!valid(item(rock.id)))return false
 let node=rock
 for(const kind of ['rock','sector','area']){
   if(node?.kind!==kind||!valid(node))return false
   if(kind==='area')return node.parentId==null
   node=item(node.parentId)
 }
 return false
}
function photoPermitted(i,p){
 const parts=p.source?.split(' · ')||[]
 if(!photoScopePermitted(i)||Object.keys(rights).some(k=>p.rights?.[k]&&!i.rights[k])||
    !p.verified||!p.rights?.online||!p.proof?.trim()||!p.author?.trim()||
    !p.license||!Object.hasOwn(photoLicenses,p.license)||!parts.includes(p.license)||!parts.includes(p.author))return false
 if(/\b(demo|synthetic|fixture)\b|syntetick|smyšlen/i.test(p.source))return false
 if(p.license==='CC0-1.0')return true
 const by='https://creativecommons.org/licenses/by/4.0/'
 return parts.includes(by)&&parts.some(part=>{
   if(part===by)return false
   try{const u=new URL(part);return u.protocol==='https:'&&!u.username&&!u.password}catch{return false}
 })
}
function photoInfo(form){
 const data=new FormData(form)
 return {author:data.get('author').trim(),license:data.get('license'),source:data.get('source').trim(),
   proof:data.get('proof').trim(),verified:data.has('verified'),
   rights:Object.fromEntries(Object.keys(rights).map(k=>[k,data.has(k)]))}
}
function refreshPhotoPermissions(){
 if(page!=='topo'||!record||!state)return
 const upload=$('#upload')
 if(upload)upload.disabled=!photoPermitted(record,photoInfo(upload.form))
 const box=$('#photo-editor'),p=record.photos?.[photo]
 if(!box||!p)return
 const visible=photoPermitted(record,p)&&/^data:image\/(png|jpeg);base64,/.test(p.src)
 if(!visible)$('#intake')?.replaceChildren()
 if(visible!==!!box.querySelector('img'))box.innerHTML=photoEditor(record,p)
}
async function addPhoto(i,el){
 const file=el.files[0]
 if(!file)return
 const info=photoInfo(el.form)
 el.value=''
 if(!photoPermitted(i,info))throw Error('Nejdříve ověřte původ, doklad a práva ke snímku.')
 const src=await sanitized(file)
 if(record!==i||!el.isConnected||!photoPermitted(i,info))return
 photo=(i.photos??=[]).push({id:'P-'+crypto.randomUUID().slice(0,8),src,...info,alt:'',lines:[]})-1
 dirty=true;line=0;undo=[];render()
}
function photoForm(i,p){
 let previous=p
 const update=form=>{
   const next=photoInfo(form)
   if(previous&&(
      ['author','license','source','proof'].some(k=>next[k]!==previous[k])||
      Object.keys(rights).some(k=>next.rights[k]!==previous.rights[k]))){
     next.verified=false;form.elements.verified.checked=false
   }
   previous=next
   if(p){
     Object.assign(p,next)
     dirty=true
     $('#intake')?.replaceChildren()
   }
   refreshPhotoPermissions()
 }
 return `<form class="stack soft" ${bind(update,'input')} ${bind(()=>{},'submit')}>
 <h3>${p?'Původ a práva snímku':'Přidat fotografii'}</h3>
 <label>Autor<input name="author" value="${e(p?.author)}"></label>
 <label>Licence<select name="license">${opt(photoLicenses,p?.license)}</select></label>
 <label>Citace snímku<input name="source" value="${e(p?.source)}"></label>
 ${empty('Oddělte údaje pomocí „ · “. Uveďte autora, držitele a licenci. U CC BY také název, adresu zdroje HTTPS, https://creativecommons.org/licenses/by/4.0/ a změny.')}
 <label>Odkaz na doklad práv · interní<input name="proof" value="${e(p?.proof)}"></label>
 <div class="tools">${Object.entries(rights).map(([k,title])=>`<label><input type="checkbox" name="${k}" ${p?.rights?.[k]?'checked':''}>${title}</label>`).join('')}</div>
 <label><input type="checkbox" name="verified" ${p?.verified?'checked':''}>${p?'Původ a oprávnění k použití jsem ověřil/a.':'Ověřil/a jsem pravost, oprávnění ke zpracování včetně úprav a zákresu i ochranu osob a míst.'}</label>
 ${p?'':empty('Soubor lze vybrat až po doložení původu a potvrzení práva k zobrazení. Ověřte také platnost a práva skály.')+
 `<label>Nová fotografie<input disabled name="upload" id="upload" type="file" accept="image/png,image/jpeg" ${bind(el=>addPhoto(i,el),'change')}></label>`}</form>`
}
function topo(i){
 const p=i.photos?.[photo]
 if(!p)return photoForm(i)
 const pick=n=>{photo=n;undo=[];line=0;render()}
 return `<div class="tools">${i.photos.map((v,n)=>btn(e(v.alt||v.id),()=>pick(n),n===photo?'on':'')).join('')}</div>
 <div class="stack" id="photo-editor">${photoEditor(i,p)}</div>
 ${field(p,'takenAt','Pořízení','datetime-local')}${field(p,'alt','Popis fotografie')}${photoForm(i,p)}
 ${btn('Odebrat snímek',()=>{if(confirm('Odebrat snímek i všechny jeho linie?')){i.photos.splice(photo,1);dirty=true;pick(0)}},'danger')}
 ${btn('＋ Přidat další snímek',el=>{el.outerHTML=photoForm(i);focusControl($('#upload').form.elements.author)})}`
}
function photoEditor(i,p){
 if(!photoPermitted(i,p)||!/^data:image\/(png|jpeg);base64,/.test(p.src))
   return note('Náhled je pozastavený. Ověřte doklad a práva snímku i platnost skály, sektoru a oblasti.')
 const routes=state.items.filter(r=>r.kind==='route'&&r.parentId===i.id&&(!r.expiresAt||Date.parse(r.expiresAt)>Date.now()))
 const change=fn=>{undo.push(structuredClone(p.lines));fn();dirty=true;render()}
 const active=(p.lines??=[])[line]
 const update=(idx,point)=>{
   const edited=editLine(active,idx,point)
   change(()=>p.lines[line]=edited)
 }
 const coordinate=el=>{
   const value=el.valueAsNumber
   if(!Number.isFinite(value)||value<0||value>100)throw Error('Zadejte obě souřadnice v rozsahu 0 až 100 %.')
   return value/100
 }
 const draw=svg=>{
  if(!active||locked)return
  const frame=svg.getBoundingClientRect()
  if(!svg.previousElementSibling.naturalWidth)return
  update(active.points.length,locatePoint(frame,lastClick))
 }
 const pick=idx=>{line=idx;render()}
 return `<div class="tools">${btn(zoom?'Celý snímek':'Zvětšit',()=>{zoom=!zoom;render()})}
 ${btn(locked?'Povolit kreslení':'Zamknout kreslení',()=>{locked=!locked;render()})}
 ${undo.length?btn('↶ Vrátit krok',()=>{p.lines=undo.pop();pick(0)}):''}</div>
 <div class="frame ${zoom?'zoom':''}"><div class="sheet"><img alt="${e(p.alt)}" src="${e(p.src)}">
 <svg role="img" aria-label="Topo" ${bind(draw)} viewBox="0 0 1000 1000" preserveAspectRatio="none">
 <g id="lines">${p.lines.map((l,n)=>`<polyline points="${l.points.map(([x,y])=>x*1000+','+y*1000).join(' ')}" fill="none" stroke="${l.verified?'#54ffdb':'#ffb835'}" stroke-width="${line===n?8:5}" stroke-dasharray="${l.verified?'none':'16 6'}"/>${l.points.map(([x,y],j)=>'<circle cx="'+x*1000+'" cy="'+y*1000+'" r="9" stroke="#142822" fill="white"/>'+(j===0?'<text x="'+x*1000+'" y="'+(y*1000-16)+'" font-size="35" stroke="white">'+(n+1)+'</text>':'')).join('')}`).join('')}</g></svg></div></div>
 <label>Krytí vrstvy<input type="range" min="0" max="100" value="100" ${bind(el=>$('#lines').setAttribute('opacity',el.value/100),'input')}></label>
 <div class="tools">${p.lines.map((l,n)=>btn(n+1+' · '+e(item(l.routeId)?.name)+' · '+(l.verified?'Ověřeno':'Návrh'),()=>pick(n),n===line?'on':'')).join('')}</div>
 <div class="tools"><select aria-label="Cesta na této skále" id="route">${opt({'':'Vyberte cestu',...options(routes)},'')}</select>
 ${btn('＋ Přidat linii',()=>{
 const routeId=$('#route').value
 if(!routeId)throw Error(routes.length?'Vyberte cestu pro tuto linii.':'Nejprve vydejte cestu na této skále.')
 if(p.lines.some(l=>l.routeId===routeId))throw Error('Tato cesta již má na snímku linii.')
 change(()=>{line=p.lines.push({routeId,points:[],verified:false})-1})
 })}</div>
 ${active?`<p>Klepněte na snímek nebo zadejte body v procentech od levého horního rohu. Přerušovaná linie není ověřená.</p>
 ${active.points.map(([x,y],j)=>`<div class="grid">${[x,y].map((v,n)=>`<label>Bod ${j+1} · ${n?'Y':'X'} (%)<input type="number" min="0" max="100" step="any" value="${(v*100).toFixed(2)}" ${bind(el=>{
   try{update(j,n?[x,coordinate(el)]:[coordinate(el),y])}
   catch(err){el.value=el.defaultValue;throw err}
 },'change')}></label>`).join('')}</div>
 <div class="tools">${j?btn('↑ Výše',()=>change(()=>{active.points.splice(j-1,0,active.points.splice(j,1)[0]);active.verified=false})):''}
 ${btn('Odebrat bod',()=>update(j,null))}</div>`).join('')}
 <div class="grid" ${bind(grid=>$('#add-point').disabled=[...grid.querySelectorAll('input')].some(el=>!el.value||!el.validity.valid),'input')}>
 ${['X','Y'].map(axis=>`<label>Nový bod · ${axis} (%)<input id="new-${axis}" type="number" min="0" max="100" step="any"></label>`).join('')}</div>
 <div class="tools"><button id="add-point" disabled type="button" ${bind(()=>{
   update(active.points.length,[coordinate($('#new-X')),coordinate($('#new-Y'))])
   focusControl($('#new-X'))
 })}>Přidat bod</button>
 ${btn('Odebrat linii',()=>change(()=>{p.lines.splice(line,1);line=0}),'danger')}</div>
 ${field(active,'verified','Vazbu i průběh linie jsem ověřil/a','checkbox')}`:''}`
}
async function showIntake(data){
 const output=$('#intake')
 const items=Array.isArray(data)?data:[data]
 const checks=await Promise.all(items.map(i=>preflight(i,state.items)))
 output.innerHTML=note('Obsahuje interní doklady. Pouze pro oprávněného nezávislého kontrolora. Nikdy nezveřejňujte.')+
  '<label>Interní JSON<textarea readonly rows="4"></textarea></label>'+
  empty('Otisky jsou pomůckou pro porovnání. Kontrolor musí nezávisle prověřit podklady i přesnou podobu každého výstupu.')+
  checks.map(c=>'<div class="soft stack"><strong>'+e(c.id)+'</strong>Vstup · intakeSha256<code>'+c.intakeSha256+'</code>'+
    'Veřejný text · sha256<code>'+c.sha256+'</code>'+
    c.media.map(m=>'Snímek '+e(m.id)+' · sha256<code>'+m.sha256+'</code>'+
      (m.lines.length?'Topo · topoSha256<code>'+m.topoSha256+'</code><label>JSON linií · '+e(m.id)+'<textarea readonly>'+e(JSON.stringify(m.lines))+'</textarea></label>':'')).join('')+
    '</div>').join('')
 output.querySelector('textarea').value=JSON.stringify(data)
 output.querySelector('textarea').select()
}
function showPayload(i,archived=false){
 if(restricted()&&archived)return preview(i)
 const text=reviewPayload(i,state.items)
 const photos=mediaPayload({...i,expiresAt:text.expiresAt},state.items)
 return preview(i)+(restricted()?'<details><summary>JSON pro nezávislou kontrolu</summary><p>Ověřte tuto veřejnou podobu a revizi v samostatném registru před vydáním. Každý jiný výběr vyžaduje nové ověření.</p><code>'+e(JSON.stringify(text))+'</code></details>':'')+
  photos.map(p=>reviewImage(p)+'<details><summary>JSON snímku · '+e(p.id)+'</summary><code>'+e(JSON.stringify(p))+'</code></details>').join('')
}
function drafts(){
 const available=branch([...state.items,...state.archived],area)
 const archived=state.archived.filter(i=>available.includes(i))
 const data=state.drafts.filter(d=>!area||available.some(i=>i.id===d.item.id||i.id===d.item.parentId))
 async function compare(input){
   const scope={...input,areaId:area}
   const output=$('#restore-preview')
   output.replaceChildren()
   const {rows,stamp,version}=await api('/restore/preview',scope)
   const save=f=>{
     const selected=new FormData(f)
     const ids=selected.getAll('id')
     if(!ids.length)throw Error('Vyberte položky bez konfliktů.')
     return send('/restore',{...scope,stamp,ids,confirmed:true,reason:selected.get('reason')})
   }
   const value=x=>x==null?'Bez údaje':e(typeof x==='object'?JSON.stringify(x):x)
   output.innerHTML='<form class="stack" '+bind(save,'submit')+'><h3>'+
     (input.batchId?'Vrácení dávky '+e(input.batchId):'Obnova archivu')+' · v'+version+'</h3>'+
     list(rows.map(r=>'<div class="soft"><strong>'+e(r.name)+' · '+e(r.id)+'</strong> · revize '+e(r.revision)+
       (r.parentId?' · rodič '+e(r.parentId):'')+
       (r.conflict?note(e(r.conflict)):r.changes.map(c=>'<p>'+e(label[c.field]||c.field)+' · '+value(c.from)+' → '+value(c.to)+'</p>').join('')+
       '<label><input type="checkbox" name="id" value="'+e(r.id)+'">Obnovit '+e(r.id)+'</label>')+'</div>'))+
     (rows.some(r=>!r.conflict)?text('reason','Důvod obnovy','text','required maxlength="500"')+
       '<button class="primary">Vytvořit opravné návrhy</button>':'')+'</form>'
 }
 const reset=()=>$('#restore-preview').replaceChildren()
 const bulk=editor()&&(archived.length||state.batches?.length)?panel('',
   '<details><summary>Hromadná obnova</summary><div class="stack">'+
   note('Vzniknou pouze návrhy bez příloh a práv. Znovu doložte původ a oprávnění. Vydávejte od rodičů k potomkům.')+
   (own()&&state.batches?.length?'<label>Importní dávka<select id="restore-batch" '+bind(reset,'change')+'>'+
     opt(Object.fromEntries(state.batches.map(x=>[x,x])))+'</select></label>'+
     btn('Porovnat dávku',()=>compare({batchId:$('#restore-batch').value}))+empty('Pouze vydané změny ve zvolené oblasti.'):'')+
   (archived.length?'<form class="stack" '+bind(f=>{
     const archive=new FormData(f).getAll('archive')
     if(!archive.length||archive.length>100)throw Error('Vyberte 1 až 100 položek.')
     return compare({archive})
   },'submit')+'><h3>Archiv · až 100 položek</h3>'+archived.map(i=>
     '<label><input type="checkbox" name="archive" value="'+e(i.id)+'" '+bind(reset,'change')+'>'+e(i.name)+' · '+e(i.id)+'</label>').join('')+
     '<button>Porovnat archiv</button></form>':'')+
   '<div id="restore-preview"></div></div></details>'):''
 const d=data.find(x=>x.id===selectedDraft)||data[0]
 const nav=list(data.map(x=>row(btn(e(x.item.name),()=>{selectedDraft=x.id;render()},d===x?'on':''),badge(statuses[x.status]))))
 if(!d)return bulk+panel('Návrhy',nav)
 const current=item(d.item.id)
 const pendingProof=d.restore?.pending
 const options=actions(me,d).filter(k=>!pendingProof||k!=='submit')
 const outputs={...rights,export:'Export'}
 const reproof=f=>{
   const form=new FormData(f)
   const utc=k=>new Date(form.get(k)+'Z').toISOString()
   return send('/drafts/'+d.id+'/reproof',{source:form.get('source'),proof:form.get('proof'),
     checkedAt:utc('checkedAt'),expiresAt:utc('expiresAt'),verified:form.has('verified'),
     rights:Object.fromEntries(Object.keys(outputs).map(k=>[k,form.has(k)]))})
 }
 const renewal=pendingProof?note('Čeká na nové doložení práv. Zkontrolujte také omezení a platnost rodiče.')+
   (d.author!==me.username||!editor()?'':d.item.parentId&&!item(d.item.parentId)?
     note('Nejprve vydejte nadřazený záznam '+e(d.item.parentId)+'.'):
     '<form class="stack soft" '+bind(reproof,'submit')+'>'+text('source','Nová citace')+text('proof','Nový doklad')+
     text('checkedAt','Nová kontrola (UTC)','datetime-local')+text('expiresAt','Platnost do (UTC)','datetime-local')+
     Object.entries(outputs).map(([k,v])=>'<label><input type="checkbox" name="'+k+'" '+(k==='online'?'required':'')+'>'+v+'</label>').join('')+
     '<label><input type="checkbox" name="verified" required>Ověřil/a jsem původ a práva</label>'+
     '<button class="primary">Doložit práva</button></form>'):''
 const groups=reviewGroups(d)
 const select=!!d.before&&(options.includes('approve')||options.includes('publish'))
 const selected=new Set()
 const selectedKeys=()=>groups.filter((_,idx)=>selected.has(idx)).flat()
 const describe=fields=>fields.map(k=>label[k]||k).join(' + ')
 const selection=select?`<section class="soft">
 <h3>${d.status==='approved'?'Vyberte schválená pole k vydání':'Vyberte pole ke schválení'}</h3>
 ${groups.map((keys,idx)=>'<label><input type="checkbox" '+bind(el=>{
   if(el.checked)selected.add(idx);else selected.delete(idx)
   $('#release-preview').innerHTML=selected.size?showPayload(reviewPreview(d,selectedKeys())):empty('Nejdříve vyberte změny.')
 },'change')+'>'+e(describe(keys))+'</label>').join('')}
 <small>Provázané změny se vybírají společně. Pro zbylá pole bude třeba vytvořit nový návrh.</small></section>`:''
 const published=d.publishedFields||d.approvedFields
 const previewItem=published?reviewPreview(d,published):d.item
 const labels={submit:'Předat ke kontrole',approve:'Schválit',publish:'Vydat',return:'Vrátit',delete:'Odstranit návrh'}
 const controls=options.map(k=>btn(labels[k],async()=>{
   const base='/drafts/'+encodeURIComponent(d.id)
   if(k==='delete'){if(confirm('Odstranit nevydaný návrh?'))return send(base,{},page,'DELETE');return}
   const reason=k==='return'?prompt('Důvod vrácení'):''
   if(k==='return'&&!reason?.trim())return
   const fields=select&&['approve','publish'].includes(k)?selectedKeys():undefined
   if(fields&&!fields.length)throw Error('Vyberte změny.')
   if(k==='publish'&&!confirm('Vydat do průvodce? '+(fields?describe(fields):'Celý záznam')))return
   await send(base+'/'+k,reason?{reason}:{fields})
 },k==='delete'||k==='return'?'danger':'primary')).join('')
 const restore=()=>{
   const archived=state.archived.find(i=>i.id===d.item.id)
   if(archived)return go('catalog',archivedDraft(archived,d.item))
   const old=d.status==='published'||current&&current.revision!==d.item.revision
   const draft=old?fromHistory(d.item,current?.revision??d.item.revision,current?.photos):structuredClone(d.item)
   draft.verified=false
   go('catalog',draft)
 }
 return bulk+`<div class="triple">${panel('Verze',nav)}${panel(e(d.item.name),`
 <div class="stack"><code>${e(d.id)} · ${e(d.author)} · ${e(statuses[d.status])}</code>
 ${d.restore?badge(d.restore.batchId?'Vrácení dávky '+d.restore.batchId:'Obnova archivu')+renewal:''}
 <p>${e(d.reason)}</p>${d.comment?note(e(d.comment)):''}
 ${d.conversion?panel('Převod · '+e(d.conversion.from)+' → '+e(d.conversion.to),
   (d.conversion.batchId?'<p>Dávka · '+e(d.conversion.batchId)+' · v'+e(d.conversion.version)+'</p>':'')+
   d.conversion.losses.map(s=>note(e(s))).join('')+'<p>'+e(d.conversion.resolution)+'</p>'):''}
 ${current&&current.revision!==d.item.revision&&d.status!=='published'?note('Mezitím se změnila vydaná verze. Porovnejte změny a připravte nový návrh.'):''}
 ${differences(d.before,d.item,current)}
 ${published?'<p class="soft">'+(d.publishedFields?'Vydáno':'Schváleno')+' · '+e(describe(published))+'</p>':''}
 ${selection}
 <div class="tools save">${controls}${editor()&&!pendingProof?btn('Nový návrh z verze',restore):''}</div></div>`)}
 ${panel('Kontrola obsahu','<div id="release-preview">'+(select?empty('Nejdříve vyberte změny.'):showPayload(previewItem,d.status==='published'))+'</div>')}</div>`
}
function privatePhoto(r,base){
 if(!r.hasPhoto)return ''
 const read=r.assignee===me.username&&r.photoAuthorized
 const open=async()=>{
   const out=$('#case-photo')
   const reason=$('#photo-reason').value
   if(!reason)throw Error('Zvolte důvod přístupu.')
   out.replaceChildren()
   const {width,height,rgb}=await api(base+'/photo',{revision:r.revision,reason})
   if(!out.isConnected||document.hidden)return
   const bytes=atob(rgb)
   if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>640||height>640||
     bytes.length!==width*height*3)throw Error('Neplatná příloha.')
   const canvas=document.createElement('canvas')
   canvas.width=width;canvas.height=height
   canvas.dataset.casePhoto=''
   canvas.style.maxWidth='100%'
   canvas.style.width='100%'
   canvas.setAttribute('aria-label','Soukromá fotografie k případu')
   const ctx=canvas.getContext('2d')
   const img=ctx.createImageData(width,height)
   for(let i=0,j=0;i<bytes.length;i+=3){
     img.data[j++]=bytes.charCodeAt(i)
     img.data[j++]=bytes.charCodeAt(i+1)
     img.data[j++]=bytes.charCodeAt(i+2)
     img.data[j++]=255
   }
   ctx.putImageData(img,0,0)
   out.replaceChildren(canvas)
   const hide=()=>{canvas.width=0;canvas.remove();document.removeEventListener('visibilitychange',hide)}
   document.addEventListener('visibilitychange',hide)
   setTimeout(hide,Math.max(0,Math.min(45000,Date.parse(r.photoUntil)-Date.now())))
 }
 const erase=()=>{
   if(confirm('Trvale smazat soukromou fotografii tohoto případu?'))
     return send(base+'/photo',{revision:r.revision,reason:'privacy'},page,'DELETE')
 }
 return '<div class="soft stack"><h3>Soukromá příloha</h3>'+
   note('Jen pro posouzení tohoto případu. Neukládejte ani nesdílejte. Výmaz nejpozději '+date(r.photoUntil)+'.')+
   (read?'<label>Důvod přístupu<select id="photo-reason">'+
     opt({'':'Vyberte…','verify-source':'Ověřit podklad','assess-safety':'Posoudit riziko'})+'</select></label>'+
     btn('Otevřít soukromou přílohu',open)+'<div id="case-photo"></div>'+
     btn('Skrýt fotografii',()=>$('#case-photo').replaceChildren()):
     empty('Čtení musí vlastník výslovně povolit přidělené osobě.'))+
   btn('Smazat soukromou přílohu',erase,'danger')+'</div>'
}

let caseType=''
function reports(){
 const data=state.reports.filter(r=>(!area||scoped().some(i=>i.id===r.itemId))&&(!status||status===r.status)&&
   (!caseType||caseType===r.type))
 const r=data.find(x=>x.id===caseId)||data[0]
 const types={report:'Pozorování',correction:'Návrh opravy'}
 const categories={safety:'Riziko',access:'Přístup',conditions:'Podmínky',other:'Jiná situace'}
 const controls='<select aria-label="Stav hlášení" '+bind(el=>{status=el.value;render()},'change')+'>'+opt({'':'Všechny stavy',...queue},status)+'</select>'+
   '<select aria-label="Druh případu" '+bind(el=>{caseType=el.value;render()},'change')+'>'+opt({'':'Obě fronty',...types},caseType)+'</select>'
 const nav=controls+list(data.map(x=>row(btn(e(item(x.itemId)?.name||x.itemId),()=>{caseId=x.id;render()},x===r?'on':'')+
   '<small>'+e(types[x.type])+' · '+date(x.createdAt)+'</small>',badge(queue[x.status])+(x.priority==='urgent'?badge('Naléhavé'):''))))
 const pane=panel('Fronta hlášení',nav)
 if(!r)return pane
 const base='/reports/'+encodeURIComponent(r.id)
 const header=row(badge(types[r.type]),'<code>'+e(r.id)+'</code>')+
   row('Pozorováno · '+date(r.observedAt),'Vloženo · '+date(r.createdAt))+
   row('Revize '+e(r.revision??0),r.updatedAt?e(r.affectedBy)+' · '+date(r.updatedAt):'')+
   (r.type==='report'?badge(categories[r.category]||'Bez kategorie'):'')
 const title=e(item(r.itemId)?.name||r.itemId)
 if(r.unclaimed){
   const take=()=>send(base,reportChange(r,'assigned','Převzetí případu'))
   return '<div class="cols">'+pane+panel(title,header+note('Podrobnosti se zobrazí po převzetí.')+
     btn('Převzít případ',take,'primary'))+'</div>'
 }
 const target=item(r.itemId)
 const workers=state.users.filter(u=>(!u.expiresAt||Date.parse(u.expiresAt)>Date.now())&&
   (u.role==='owner'||u.role==='moderator'&&branch(state.items,u.areaId).includes(target)))
 const assignees=Object.fromEntries(workers.map(u=>[u.username,u.username]))
 const related=state.reports.filter(x=>x.itemId===r.itemId&&x.id!==r.id&&!x.unclaimed)
 const publications=state.drafts.filter(d=>d.status==='published'&&d.item.id===r.itemId&&
   d.item.revision+1===target?.revision&&target.revision>r.basis&&d.publishedFields?.includes(r.field)&&
   String(target[r.field])===r.value)
 const decide=f=>{
   const form=new FormData(f)
   const body=reportChange(r,form.get('status'),form.get('comment'))
   body.reply=form.get('reply').trim()
   if(own()){
     body.assignee=form.get('assignee')
     if(r.hasPhoto)body.allowPhoto=form.has('allowPhoto')
   }
   if(form.has('relatedId'))body.relatedId=form.get('relatedId')
   if(form.get('publication'))body.publication=form.get('publication')
   return send(base,body)
 }
 const closed=['resolved','rejected'].includes(r.status)
 return '<div class="cols">'+pane+panel(title,`
 <form class="stack" ${bind(decide,'submit')}>
 ${header}
 <p class="soft">${e(r.reason)}<br><small>${e(r.source)}</small></p>
 ${r.field?row(e(Object.hasOwn(label,r.field)?label[r.field]:r.field),'Navrženo · '+e(r.value))+row('Nyní v katalogu',e(Object.hasOwn(label,r.field)&&!['rights','photos','attributes','restrictions'].includes(r.field)?(target?.[r.field]??'Bez údaje'):'Porovnejte v katalogu')):''}
 ${(r.supplements||[]).map(x=>'<p class="soft">Doplněno · '+date(x.at)+'<br>'+e(x.message)+'</p>').join('')}
 ${privatePhoto(r,base)}
 ${note('Rozhodnutí nemění vydaný katalog. Oprava vyžaduje samostatný návrh.')}
 ${own()?'<label>Přidělit<select name="assignee" '+bind(()=>{const box=$('[name=allowPhoto]');if(box)box.checked=false},'change')+'>'+
    opt({'':'Bez přidělení',...assignees},r.assignee)+'</select></label>'+
    (r.hasPhoto?'<label><input type="checkbox" name="allowPhoto" '+(r.photoAuthorized?'checked':'')+'>Povolit čtení přílohy přidělené osobě pro tento případ</label>':''):
    badge('Přiděleno · '+r.assignee)}
 ${related.length?'<label>Související případ<select name="relatedId">'+opt({'':'Bez propojení',
   ...Object.fromEntries(related.map(x=>[x.id,types[x.type]+' · '+x.id]))},r.relatedId)+'</select></label>':''}
 <label>Stav<select name="status">${opt(closed?{assigned:'Znovu otevřít'}:queue,r.status)}</select></label>
 ${publications.length&&!closed?'<label>Doklad o vydání opravy<select name="publication">'+
   opt({'':'Bez potvrzení vydání',[publications[0].id]:'Vydaná revize '+target.revision})+'</select></label>':''}
 ${r.publishedRevision?badge('Oprava vydána · '+r.publishedRevision):''}
 <label>Odůvodnění · pouze interní<textarea name="comment" maxlength="2000" required>${e(r.comment)}</textarea></label>
 ${r.reply?'<p>Předchozí zpráva oznamovateli · '+e(r.reply)+'</p>':''}
 <label>Zpráva oznamovateli<textarea name="reply" maxlength="2000"></textarea></label>
 <small>Bez interních poznámek a osobních údajů. Při zamítnutí uveďte důvod. Uzavření smaže přílohu.</small>
 <button class="primary">${closed?'Znovu otevřít':'Zapsat rozhodnutí'}</button></form>`)+'</div>'
}

function exportView(){
 if(!can('export'))return panel('Textový export',note('Export není povolen. Registr oprávnění nepokrývá tento výstup.'))
 const rows=scoped().map(i=>{
  const ok=exportable(i,state.items)
  return row('<label><input type="checkbox" name="ids" value="'+e(i.id)+'" '+(ok?'':'disabled')+'>'+e(i.name)+' · '+e(i.id)+'</label>',ok?e(i.source):badge('Chybí oprávnění'))
 })
 return panel('Výběr pro textový export',`<form class="stack" ${bind(async f=>{
  const form=new FormData(f)
  const ids=form.getAll('ids')
  if(!ids.length||ids.length>500)throw Error('Vyberte 1 až 500 položek.')
  if(!confirm('Stáhnout vybrané veřejné položky? Počet · '+ids.length))return
  const reason=form.get('reason')
  const password=form.get('password')
  const otp=form.get('otp')
  f.reset()
  const data=await api('/export',{ids,reason,password,otp})
  const url=URL.createObjectURL(new Blob([exportText(data,ids)],{type:'application/json'}))
  const link=document.createElement('a')
  link.download='ROCKFIELD-'+data.version+'.json'
  link.href=url
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
  notify('Staženo · '+data.items.length+' / Vynecháno · '+data.omitted.length)
 },'submit')}>
 ${empty('Pouze ověřené položky s oprávněním v celém stromu. Soubor obsahuje veřejné údaje a zdroje, bez příloh a interních dokladů.')}
 ${list(rows)}
 ${text('reason','Účel exportu')}${text('password','Vlastní heslo','password')}${text('otp','Nový jednorázový kód')}
 <button class="primary">Stáhnout JSON</button></form>`)
}
function imports(){
 const columns=async control=>{
   const output=$('#csv-columns')
   output.replaceChildren()
   const {file,sep}=control.form.elements
   if(!file.files.length)return
   const input=parseCSV(await readCSV(file.files[0]),sep.value)
   const suggested=mapHeaders(input.headers)
   const choices={'':'Vynechat',...labels}
   output.innerHTML='<h3>Přiřazení sloupců</h3>'+
     empty('Ověřte cílová pole podle prvních tří řádků. ID je povinné. Nepotřebné sloupce vynechte. Při změně oddělovače se výběr obnoví.')+
     list(input.headers.map((title,n)=>{
       const sample=input.rows.slice(0,3).map(cells=>e(cells[n].slice(0,80)||'—')).join(' · ')
       return '<div class="grid"><div><strong>'+e(title)+'</strong><p><small>'+sample+'</small></p></div>'+
        '<select name="fieldMap" aria-label="Sloupec '+e(title)+'">'+opt(choices,suggested[n])+'</select></div>'
     }))
 }
 if(!pending)return panel('Zdrojová sada',`<form class="stack" ${bind(parseBatch,'submit')}>
 ${!can('import')?note('V tomto režimu je povolen jen místní náhled CSV. Po nezávislé kontrole znovu načtěte oprávnění dávky.'):''}
 ${note('Pouze ověřené údaje s doloženým oprávněním ke zpracování a zveřejnění. Nezahrnujte osobní údaje.')}
 <div class="grid">${text('id','ID dávky','text','required pattern="[A-Za-z0-9_\\-]+"')}${text('proof','Doklad původu a práv · interní')}
 ${text('source','Veřejná citace zdroje')}${text('checkedAt','Kontrola (UTC)','datetime-local')}
 ${text('expiresAt','Expirace (UTC)','datetime-local',restricted()?'required':'')}</div>
 <label><input type="checkbox" required>Ověřil/a jsem data a oprávnění k příjmu a zobrazení celé sady.</label>
 <details><summary>Formát souboru</summary>
 UTF-8, max. 100 řádků a 1 MiB. Vyžaduje se id. Nové záznamy musí obsahovat kind (area, sector, rock, route), name a kromě oblasti parentId. Nadřazená položka už musí být vydaná. Prázdné pole ponechá stávající hodnotu. Zdroj i datum kontroly se převezmou z formuláře.
 <p>Podporovaná pole</p><code>${Object.keys(labels).join(', ')}</code></details>
 <div class="tools">${Object.entries({...rights,export:'Právo exportu'}).filter(([k])=>k!=='online').map(([k,t])=>'<label><input type="checkbox" name="'+k+'">'+t+'</label>').join('')}</div>
 <div class="grid"><label>Oddělovač<select name="sep" ${bind(columns,'change')}><option value=";">Středník</option><option value=",">Čárka</option><option value="&#9;">Tabulátor</option></select></label>
 <label>Desetinná značka<select name="decimal"><option value=",">Čárka</option><option value=".">Tečka</option></select></label>
 <label>Jednotky délek<select name="units"><option value="m">Metry</option><option value="cm">Centimetry</option></select></label>
 ${text('file','Soubor CSV','file','accept=".csv" required '+bind(columns,'change'))}</div>
 <div id="csv-columns" class="stack" aria-live="polite"></div>
 <button class="primary">Porovnat s katalogem</button></form>`)
 const {rows,batchId,table,mapping,settings,chosen}=pending
 const selection=()=>{
   const items=selectedItems(rows,[...chosen].sort((a,b)=>a-b).map(row=>({row})))
   if(!items.length)throw Error('Vyberte alespoň jednu změnu.')
   for(const i of items)validateSubmission(i,state.items,restricted())
   return items
 }
 const resolve=(row,value)=>{
   if(value)settings.resolutions.set(row,value==='separate'?{separate:true}:{target:value.slice(3)})
   else settings.resolutions.delete(row)
   chosen.clear()
   pending.rows=reviewRows(table,mapping,state.items,settings)
   render()
 }
 const compare=plan=>{
   const {row:n,item,id,old,status,message,candidates=[]}=plan
   const resolution=settings.resolutions.get(n)
   const pick=bind(el=>{
     if(el.checked)chosen.add(n);else chosen.delete(n)
     $('#intake')?.replaceChildren()
   },'change')
   const choice=status==='duplicate'&&plan.candidates?'<label>Shoda se záznamem<select '+bind(el=>resolve(n,el.value),'change')+'>'+
     opt({'':'Vyberte po ověření…',separate:'Samostatná položka',...Object.fromEntries(candidates.map(x=>['id:'+x.id,x.name+' · '+x.id]))})+'</select></label>':''
   return '<div>'+row(`<label><input type="checkbox" name="selected" ${pick} ${chosen.has(n)?'checked':''} ${['changed','new'].includes(status)?'':'disabled'}>${n-1} · ${e(id)} · ${e(item?.name)}</label>`,badge(states[status]))+
    (message?note(e(message)):'')+choice+(resolution?btn('Zrušit rozhodnutí o shodě',()=>resolve(n,'')):'')+
    (item?'<details><summary>Porovnat pole</summary>'+differences(old,item)+'</details>':'')+'</div>'
 }
 return panel('Porovnání před importem · '+e(batchId),`
 <form class="stack" ${bind(async f=>{
  if(!can('import'))throw Error('Povoleno pouze místní porovnání.')
  const items=selection()
  if(confirm('Vytvořit návrhy? Počet položek · '+items.length))await send('/import',{items,batchId,reason:f.elements.reason.value,confirmed:true},'drafts')
 },'submit')}>
 ${note('Pouze vybrané řádky se uloží jako neveřejné návrhy. Po změně párování vyberte řádky znovu.')}
 <details><summary>Přiřazení sloupců</summary>${list(mapping.map((key,n)=>row(e(table.headers[n]),e(labels[key]||'Vynecháno'))))}</details>
 ${list(rows.map(compare))}
 ${restricted()?'<div class="tools">'+btn('Zobrazit podklad pro registr',()=>showIntake(selection()))+
  btn('Ověřit oprávnění dávky',async()=>{
    const next=await api('/state')
    if(next.version!==state.version)throw Error('Katalog se změnil. Zrušte dávku, obnovte katalog a porovnejte znovu.')
    state=next
    render()
    notify(can('import')?'Příjem je dostupný. Server ověří každý řádek samostatně.':'Chybí schválení příjmu.')
  })+'</div><div id="intake"></div>':''}
 ${text('reason','Důvod importu')}
 <div class="tools save">${btn('Zrušit dávku',()=>{pending=null;dirty=false;render()})}${!can('import')?note('Pouze místní porovnání. Vytvoření návrhů z CSV je zablokováno.'):'<button class="primary">Vytvořit vybrané návrhy</button>'}</div></form>`)
}
async function parseBatch(f){
 const form=new FormData(f)
 const {id,proof,source,checkedAt,expiresAt,file,sep,decimal,units}=Object.fromEntries(form)
 const table=parseCSV(await readCSV(file),sep)
 const mapping=mapHeaders(table.headers,undefined,form.getAll('fieldMap'))
 const settings={source,proof,verified:true,checkedAt:new Date(checkedAt+'Z').toISOString(),
   expiresAt:expiresAt?new Date(expiresAt+'Z').toISOString():undefined,
   rights:{online:true,offline:form.has('offline'),print:form.has('print'),share:form.has('share'),...(form.has('export')?{export:true}:{})},
   areaId:area,archived:state.archived,resolutions:new Map(),strict:restricted(),decimal,units}
 pending={batchId:id,rows:reviewRows(table,mapping,state.items,settings),table,mapping,settings,chosen:new Set()}
 dirty=true
 render()
}
function users(){
 const manage=own()?panel('Změnit pověření',`<form class="stack" ${bind(f=>{
    const data=roleChange(Object.fromEntries(new FormData(f)))
    f.reset()
    if(confirm('Změnit přístup pro '+data.username+'? '+roles[data.role]+' · '+(item(data.areaId)?.name||'Bez oblasti')+' · '+(data.expiresAt?date(data.expiresAt):'Bez časového omezení')+'. Aktivní relace skončí.'))return send('/roles',data)
 },'submit')}>
 <label>Správce<select required name="username">${opt(Object.fromEntries(state.users.filter(u=>u.username!==me.username).map(u=>[u.username,u.username])))}</select></label>
 <label>Role<select required name="role">${opt({'':'Vyberte roli',...roles},'')}</select></label>
 <label>Oblast<select name="areaId">${opt({'':'Vlastník nebo pozastavený účet',...options(state.items.filter(i=>i.kind==='area'))},'')}</select></label>
 ${text('expiresAt','Konec pověření (UTC) · volitelné','datetime-local','')}
 ${text('reason','Důvod')}${text('password','Vlastní heslo','password')}${text('otp','Nový jednorázový kód')}
 <button class="primary">Potvrdit změnu</button></form>`):''
 return '<div class="cols">'+panel('Přístup ke správě',list((own()?state.users:[me]).map(u=>row(e(u.username),badge(roles[u.role])+' '+e(item(u.areaId)?.name||u.areaId||'')+(u.expiresAt?'<p>'+(Date.parse(u.expiresAt)>Date.now()?'Do ':'Vypršelo ')+date(u.expiresAt)+'</p>':''))))+
 empty('Nový účet správy lze založit výhradně z místní konzole.'))+manage+'</div>'+fieldAccessPanel()
}
const accessLabel={...label,proof:'Interní doklad',verified:'Ověření',visibility:'Viditelnost polohy',
 position:'Poloha a viditelnost',grade:'Stupeň a stupnice'}
function fieldAccessPanel(){
 if(!own()||!state.fieldColumns)return ''
 const {readable,writable}=state.fieldColumns
 const staff=state.users.filter(u=>['editor','reviewer','moderator','publisher'].includes(u.role))
 if(!staff.length)return ''
 const choose=el=>{
   const container=$('#field-settings')
   const user=staff.find(u=>u.username===el.value)
   if(!user){container.replaceChildren();return}
   const {username,role,areaId}=user
   const current=state.fieldPolicies.find(x=>x.username===username)
   const policy=current?.role===role&&current.areaId===areaId?current.policy:null
   const revision=current?.revision??0
   const submit=form=>{
     const data=new FormData(form)
     const reset=data.has('reset')
     const update={username,role,areaId,revision,reset,reason:data.get('reason'),password:data.get('password'),otp:data.get('otp')}
     if(!reset)for(const k of ['read','write','review'])update[k]=data.getAll(k)
     if(!confirm((reset?'Obnovit všechna výchozí oprávnění role':'Omezit přístup na zaškrtnutá pole')+' pro '+username+'? Aktivní relace skončí.'))return
     form.reset()
     return send('/field-access',update)
   }
   const columns=k=>{
     const canEdit=writable.includes(k)&&['editor','reviewer'].includes(role)
     const canCheck=writable.includes(k)&&['reviewer','publisher'].includes(role)
     const control=(name,caption)=>'<label><input type="checkbox" name="'+name+'" value="'+k+'" '+
       (policy?.[name].includes(k)?'checked':'')+' aria-label="'+caption+' · '+e(accessLabel[k])+'">'+caption+'</label>'
     return row(e(accessLabel[k]),'<div class="tools">'+control('read','Číst')+
       (canEdit?control('write','Upravit'):'')+(canCheck?control('review','Schválit'):'')+'</div>')
   }
   container.innerHTML=`<form class="stack" ${bind(submit,'submit')}>
    ${note('Výběr platí pro celou oblast včetně potomků. Ostatní pole, média, úkoly, obnova i vydání budou nedostupné. Pro úpravu nebo schválení zaškrtněte i čtení.')}
    ${list(readable.filter(k=>role!=='moderator'||k!=='proof').map(columns))}
    ${current?.policy?'<label><input type="checkbox" name="reset">Zrušit omezení a obnovit výchozí oprávnění role</label>':''}
    ${text('reason','Důvod omezení polí','text','required maxlength="500"')}
    ${text('password','Heslo pro změnu polí','password','required autocomplete="current-password"')}
    ${text('otp','Kód pro změnu polí','text','required autocomplete="one-time-code"')}
    <button class="primary">Uložit přístup k polím</button></form>`
 }
 return panel('Oprávnění podle polí',list(state.fieldPolicies.filter(x=>x.policy).map(x=>
   row('<strong>'+e(x.username)+' · v'+x.revision+'</strong>',badge(x.areaId))))+
   '<label>Účet pro přístup k polím<select '+bind(choose,'change')+'>'+opt({'':'Vyberte účet…',
   ...Object.fromEntries(staff.map(u=>[u.username,u.username+' · '+roles[u.role]+' · '+u.areaId]))})+
   '</select></label><div id="field-settings"></div>')
}

// Only the explicitly returned subset enters these views. No full-row preview, history or media.
function renderLimited(){
 const drafts=page==='drafts'
 const heading=page==='security'?'Zabezpečení':drafts?'Návrhy':'Katalog'
 const content=page==='security'?securityPage():drafts?limitedDrafts():limitedCatalog()
 shell.innerHTML=`<nav aria-label="Správa">${brand}${btn('Katalog',()=>go('catalog'),drafts||page==='security'?'':'on')}
   ${me.role!=='moderator'?btn('Návrhy',()=>go('drafts'),drafts?'on':''):''}</nav>
   <div><header>${badge(roles[me.role]+' · '+me.areaId)}
   ${btn('Zabezpečení',showSecurity)}
   ${btn('Obnovit',()=>{if(permit()){dirty=false;return reload()}})}
   ${btn('Odhlásit',async()=>{if(permit()){try{await api('/logout',{})}finally{login()}}})}</header>
   <main class="stack"><h1>${heading}</h1>
   ${note('Omezený přístup. Vidíte jen svěřená pole. Údaje o přístupu a omezeních ověřte samostatně.')}
   ${content}</main></div>`
}
const itemLabel=i=>e(kinds[i.kind])+' · '+e(i.name||i.id)
function limitedCatalog(){
 const tree=list(state.items.map(i=>btn(itemLabel(i),()=>go('catalog',i),i.id===record?.id?'on':'')))
 const i=record
 if(!i)return panel('Položky',tree)
 const policy=state.fieldPolicy
 const write=policy.write.flatMap(k=>state.fieldGroups[k]||[k])
 const controls=policy.read.flatMap(k=>state.fieldGroups[k]||[k]).map(k=>{
   if(!write.includes(k))return row(e(accessLabel[k]),i[k]==null?'Bez údaje':e(typeof i[k]==='object'?JSON.stringify(i[k]):i[k]))
   const type=k==='visibility'?{'':'Neurčeno',exact:'Přesná',approximate:'Přibližná',hidden:'Skrytá'}:
     numeric.includes(k)?'number':k==='description'?'textarea':'text'
   return field(i,k,accessLabel[k],type)
 })
 const save=()=>{
   const changes=Object.fromEntries(changed(item(i.id),i).filter(k=>write.includes(k)).map(k=>[k,i[k]]))
   if(!Object.keys(changes).length)throw Error('Nejdříve změňte povolený údaj.')
   const reason=prompt('Důvod změny a původ údajů')
   if(reason?.trim())return send('/drafts',{item:{id:i.id,revision:i.revision},changes,reason},'drafts')
 }
 return '<div class="cols">'+panel('Položky',tree)+panel(itemLabel(i),'<div class="stack">'+badge(i.id+' · v'+i.revision)+
   (controls.join('')||empty('Bez přidělených polí.'))+(write.length?btn('Uložit návrh',save,'primary'):'')+'</div>')+'</div>'
}
function limitedDrafts(){
 if(!state.drafts.length)return panel('Návrhy',empty('Žádné dostupné návrhy.'))
 return state.drafts.map(d=>{
   const base='/drafts/'+d.id
   const review=reviewGroups(d).filter(group=>group.every(k=>d.reviewable.includes(k)))
   const submit=f=>{
     const fields=new FormData(f).getAll('group').flatMap(n=>review[Number(n)])
     if(!fields.length)throw Error('Vyberte změnu ke schválení.')
     return send(base+'/approve',{fields})
   }
   const choices=review.length?'<form class="stack" '+bind(submit,'submit')+'>'+review.map((group,n)=>
     '<label><input type="checkbox" name="group" value="'+n+'">Schválit · '+e(group.map(k=>accessLabel[k]).join(' + '))+'</label>').join('')+
     '<button class="primary">Schválit vybraná pole</button></form>':''
   const controls=d.editable&&['draft','returned'].includes(d.status)?'<div class="tools">'+
     (d.status==='draft'?btn('Předat ke kontrole',()=>send(base+'/submit',{}),'primary'):'')+
     btn('Odstranit návrh',()=>{if(confirm('Odstranit nevydaný návrh?'))return send(base,{},'drafts','DELETE')},'danger')+'</div>':''
   return panel(itemLabel(d.item),badge(statuses[d.status])+differences(d.before,d.item)+choices+controls)
 }).join('')
}
function audit(){
 const rows=state.audit.filter(a=>(!auditAction||a.action===auditAction)&&[a.actor,a.action,a.target,a.reason].some(s=>s?.toLowerCase().includes(auditQuery.toLowerCase())))
 const select=Object.fromEntries(state.audit.map(a=>[a.action,a.action]))
 const controls=`<form class="tools" ${bind(f=>{
   auditQuery=f.elements.filter.value.trim()
   auditAction=f.elements.kind.value
   render()
 },'submit')}>
 <label>Hledat v auditu<input type="search" name="filter" value="${e(auditQuery)}"></label>
 <label>Činnost<select name="kind">${opt({'':'Všechny činnosti',...select},auditAction)}</select></label>
 <button class="primary">Filtrovat</button>${btn('Vyčistit',()=>{auditQuery=auditAction='';render()})}</form>`
 return panel('Protokol vydání a přístupů',controls+empty('Záznamů · '+rows.length)+list(rows.map(a=>row('<code>'+e(a.actor)+' · '+e(a.action)+' · '+e(a.target)+'</code><p>'+e(a.reason)+'</p>',date(a.at)))))
}
function mergePage(){
 const data=state.merging
 if(!data||data.version!==state.version)return note('Obnovte přehled před dalším rozhodnutím.')
 const ids=new Set(data.eligibleIds)
 const records=scoped().filter(r=>ids.has(r.id))
 const form=pending??={source:'',target:'',reason:''}
 const source=item(form.source)
 const targets=source?state.items.filter(x=>ids.has(x.id)&&x.kind===source.kind&&
   x.parentId===source.parentId&&x.id!==source.id):[]
 const describe=id=>ids.has(id)?item(id).name+' · '+id:id
 const choices=rows=>Object.fromEntries(rows.map(x=>[x.id,kinds[x.kind]+' · '+describe(x.id)]))
 const reason=()=>{
   if(!form.reason.trim())throw Error('Uveďte důvod rozhodnutí.')
   return form.reason.trim()
 }
 const compare=async entry=>{
   const {source,target}=entry||form
   if(!source||!target)throw Error('Vyberte dva různé záznamy.')
   const preview=await api('/merges',{action:'preview',version:data.version,source,target})
   pending={source,target,reason:'',preview,entry}
   render()
 }
 const decide=(entry,action,title)=>{
   const {id,revision,fingerprint}=entry
   const why=reason()
   if(confirm(title+' · '+entry.source+' → '+entry.target+'?'))
     return send('/merges',{id,revision,fingerprint,action,version:data.version,reason:why})
 }
 const pick=panel('Vybrat dvojici',note('Sloučení zachová obě původní ID, jejich obsah a odkazy. Položky musí mít shodný typ i rodiče. Shodu musí doložit registr a potvrdit jiný vlastník.')+
   (records.length?'<div class="stack"><label>Duplicitní záznam<select '+bind(el=>{
     pending={source:el.value,target:'',reason:''};render()
   },'change')+'>'+opt({'':'Vyberte záznam',...choices(records)},form.source)+'</select></label>'+
     '<label>Hlavní záznam<select '+bind(el=>{
       pending={source:form.source,target:el.value,reason:''};render()
     },'change')+'>'+opt({'':'Vyberte cíl',...choices(targets)},form.target)+'</select></label>'+
     (source&&!targets.length?empty('Tento záznam nemá přípustný protějšek.'):btn('Porovnat záznamy',()=>compare()))+'</div>':
     empty('Ve výběru nejsou ověřené podklady.')))
 const {preview:p,entry}=form
 const fields={...label,id:'ID',kind:'Typ',revision:'Revize',rights:'Oprávnění',visibility:'Poloha',position:'Poloha',verified:'Ověřeno'}
 const value=x=>x==null?'Bez údaje':e(typeof x==='object'?JSON.stringify(x):String(x))
 function review(){
   if(!p)return ''
   const {descendants,collections,packages,topo,tasks,drafts,reports}=p.impact
   const submit=()=>{
     const why=reason()
     if(confirm('Předat porovnanou dvojici ke schválení?'))
       return send('/merges',{action:'submit',version:data.version,source:p.source,target:p.target,fingerprint:p.fingerprint,reason:why})
   }
   const action=p.conflicts.length?note('Rozpor vyžaduje opravu a novou kontrolu podkladů · '+
     p.conflicts.map(k=>e(fields[k]||k)).join(', ')):
     !entry?btn('Předat ke schválení',submit,'primary'):
     entry.fingerprint!==p.fingerprint?note('Podklady se změnily. Zamítněte návrh a porovnejte znovu.'):
     entry.author===me.username?empty('Čeká na jiného vlastníka.'):
     btn('Potvrdit sloučení',()=>decide(entry,'approve','Potvrdit sloučení'),'primary')
   const diff=p.fields.filter(x=>x.different).map(x=>'<div class="soft"><strong>'+e(fields[x.key]||x.key)+
     '</strong><div class="grid"><div>'+value(x.left)+'</div><div>'+value(x.right)+'</div></div></div>')
   return panel('Rozdíly a dopady','<div class="stack">'+
     '<div class="grid"><strong>Původní · '+e(describe(p.source))+' · r'+p.sourceRevision+'</strong>'+
     '<strong>Hlavní · '+e(describe(p.target))+' · r'+p.targetRevision+'</strong></div>'+diff.join('')+
     empty('Beze změny · '+p.fields.filter(x=>!x.different).map(x=>e(fields[x.key]||x.key)).join(', '))+
     '<p>Potomci · '+descendants+' · Linie topo · '+topo+' · Kolekce · '+collections+' · Balíčky · '+packages+
     '<br>Úkoly · '+tasks+' · Rozpracované návrhy · '+drafts+' · Hlášení · '+reports+'</p>'+
     '<code>'+e(p.fingerprint)+'</code>'+action+'</div>')
 }
 const history=data.cases.map(record=>{
   const {id,source,target,version,fingerprint}=record
   const title={pending:'Čeká na schválení',active:record.effective?'Sloučeno':'Vazba pozastavena',rejected:'Zamítnuto',revoked:'Odvoláno'}
   const unresolved=record.status==='pending'
   return row('<strong>'+e(describe(source))+' → '+e(describe(target))+'</strong><br>'+badge(title[record.status])+
     ' · v'+version+' · r'+record.revision+' · '+date(record.updatedAt)+
     '<details><summary>Identifikace pro nezávislou kontrolu</summary><code>'+
     e(JSON.stringify({id,source,target,version,fingerprint}))+'</code></details>',
     '<div class="tools">'+(unresolved&&version===data.version&&ids.has(source)&&ids.has(target)?
       btn('Porovnat návrh',()=>compare(record)):'')+
     (unresolved?btn('Zamítnout návrh',()=>decide(record,'reject','Zamítnout návrh'),'danger'):'')+
     (record.status==='active'?btn('Zrušit sloučení',()=>decide(record,'revoke','Zrušit sloučení'),'danger'):'')+'</div>')
 })
 return '<div class="stack">'+pick+
   panel('Rozhodnutí','<label>Důvod rozhodnutí<input maxlength="500" value="'+e(form.reason)+'" '+
     bind(el=>form.reason=el.value,'input')+'></label>')+review()+panel('Historie sloučení',list(history))+'</div>'
}
function collectionPage(){
 const data=state.editorial
 if(!data||data.version!==state.version)return note('Katalog se změnil. Obnovte přehled před další úpravou.')
 const eligible=new Set(data.routeIds)
 const names={published:'Vydáno',revoked:'Odvoláno',stale:'Starší verze',blocked:'Pozastaveno'}
 const headings={areaIds:'Oblast',sectorIds:'Sektor',rockIds:'Skála',grades:'Stupeň',routeTypes:'Typ lezení'}
 const grade=([scale,value])=>value?[scale||'Stupnice neověřena',value].join(' · '):'Bez údaje'
 const describe=(key,value)=>key==='grades'?grade(value):key==='routeTypes'?value||'Bez údaje':
   (item(value)?.name||'Nedostupné')+' · '+value
 const model=entry=>({id:entry?.id||0,revision:entry?.revision||0,reason:'',
   mode:entry?.selection?.conditions?'conditions':'ids',ids:[...entry?.selection?.ids||[]],
   conditions:structuredClone(entry?.selection?.conditions||(area?{areaIds:[area]}:{}))})
 const edit=entry=>{if(permit()){dirty=false;pending=model(entry);render()}}
 const draft=pending??=model()
 const change=fn=>{fn();dirty=true;delete draft.preview;render()}
 const reason=()=>{
   if(!draft.reason.trim())throw Error('Uveďte důvod změny kolekce.')
   return draft.reason.trim()
 }
 const withdraw=entry=>{
   const why=reason()
   if(permit()&&confirm('Odvolat kolekci '+entry.id+'?'))
     return send('/collections',{action:'revoke',id:entry.id,revision:entry.revision,version:data.version,reason:why})
 }
 const summary=panel('Správa kolekcí',empty('Kolekce jsou společné pro celý katalog. Vydání nezmění soukromé předvolby ani seznamy.')+
   '<label>Důvod změny kolekce<input maxlength="500" value="'+e(draft.reason)+'" '+bind(el=>draft.reason=el.value,'input')+'></label>'+
   list(data.collections.map(entry=>row('<strong>Kolekce '+entry.id+' · revize '+entry.revision+'</strong><br>'+
     badge(names[entry.status])+' · katalog v'+entry.version+(entry.ids?' · cest '+entry.ids.length:''),
     '<div class="tools">'+(data.available?btn('Upravit kolekci',()=>edit(entry)):'')+
       (entry.status==='revoked'?'':btn('Odvolat kolekci',()=>withdraw(entry),'danger'))+'</div>'))))
 if(!data.available||!eligible.size)return summary+empty('Žádné schválené cesty k výběru.')
 const describeRoute=id=>{
   const r=item(id)
   return r&&eligible.has(id)?r.name+' · '+item(r.parentId)?.name+' · '+id:'Nedostupné · '+id
 }
 const move=(i,step)=>change(()=>draft.ids.splice(i+step,0,...draft.ids.splice(i,1)))
 const arrow=(i,step)=>'<button type="button" aria-label="Posunout '+e(item(draft.ids[i]).name)+(step<0?' nahoru':' dolů')+
   '" '+bind(()=>move(i,step))+'>'+(step<0?'↑ Nahoru':'↓ Dolů')+'</button>'
 const manual=()=>{
   const available=scoped().filter(r=>eligible.has(r.id)&&!draft.ids.includes(r.id))
   const choose=available.length?'<label>Cesta do kolekce<select id="collection-route">'+
     opt(Object.fromEntries(available.map(r=>[r.id,describeRoute(r.id)])))+'</select></label>'+
     btn('Přidat cestu',()=>change(()=>draft.ids.push($('#collection-route').value))):empty('Další cesty ve zvolené oblasti nejsou k dispozici.')
   return choose+list(draft.ids.map((id,i)=>row((i+1)+'. '+e(describeRoute(id)),
     '<div class="tools">'+(i?arrow(i,-1):'')+(i+1<draft.ids.length?arrow(i,1):'')+
       btn('Odebrat',()=>change(()=>draft.ids.splice(i,1)))+'</div>')))
 }
 const conditions=()=>empty('V jedné skupině stačí shoda s jednou volbou. Mezi skupinami platí všechny podmínky současně.')+
   Object.entries(data.options).map(([field,choices])=>'<fieldset><legend>'+headings[field]+'</legend>'+
     choices.map(value=>{
       const values=draft.conditions[field]||[]
       const index=values.findIndex(v=>JSON.stringify(v)===JSON.stringify(value))
       return '<label><input type="checkbox" '+(index>=0?'checked':'')+' '+bind(()=>change(()=>{
         if(index>=0)values.splice(index,1)
         else values.push(value)
         if(values.length)draft.conditions[field]=values
         else delete draft.conditions[field]
       }),'change')+'>'+headings[field]+' · '+e(describe(field,value))+'</label>'
     }).join('')+'</fieldset>').join('')
 const request=()=>({id:draft.id,revision:draft.revision,version:data.version,selection:{[draft.mode]:draft[draft.mode]}})
 const preview=async()=>{
   draft.preview=await api('/collections',{...request(),action:'preview'})
   render()
 }
 const publish=()=>{
   const why=reason()
   if(confirm('Vydat zobrazený výběr cest?'))return send('/collections',{...request(),action:'publish',hash:draft.preview.hash,reason:why})
 }
 const d=draft.preview
 const diff=(title,ids)=>'<p>'+title+' · '+(ids.length?ids.map(id=>e(describeRoute(id))).join(', '):'žádné')+'</p>'
 const result=d?panel('Změna počtu cest · '+d.previousCount+' → '+d.ids.length,
   diff('Přidané',d.added)+diff('Odebrané',d.removed)+diff('Jiná pozice',d.moved)+
   '<div class="preview" role="region" aria-label="Mobilní náhled"><strong>Mobilní náhled</strong>'+
   note('Přístup a omezení neověřeny')+(d.ids.map(id=>{
     const r=item(id)
     return row(e(r.name)+'<br><small>'+e(item(r.parentId).name)+'</small>',badge(grade([r.scale,r.grade])))
   }).join('')||empty('Žádné cesty neodpovídají výběru.'))+'</div>'+
   (d.ids.length?btn('Vydat kolekci',publish,'primary'):' ')):empty('Náhled a rozdíly se zobrazí po výběru.')
 const form=panel(draft.id?'Úprava kolekce '+draft.id:'Nová kolekce','<div class="stack">'+
   '<label>Způsob výběru<select '+bind(el=>change(()=>draft.mode=el.value),'change')+'>'+
   opt({ids:'Ručně řazené cesty',conditions:'Podle podmínek'},draft.mode)+'</select></label>'+
   (draft.mode==='ids'?manual():conditions())+btn('Připravit náhled',preview)+
   (draft.id?btn('Nová kolekce',()=>edit()):'')+'</div>')
 return '<div class="stack">'+summary+'<div class="grid">'+form+result+'</div></div>'
}
function offline(){
 function regions(d){
   if(!d)return ''
   const modes={text:'Text a pravidla',photos:'Text, pravidla a fotografie',topo:'Text, pravidla, fotografie a topo'}
   const labels={prepared:'Připraveno',issued:'Vydáno',revoked:'Odvoláno',stale:'Starší verze',blocked:'Pozastaveno'}
   const areas=scoped().filter(i=>i.kind==='area'&&i.rights.offline)
   const act=(title,action,edition)=>btn(title,async()=>{
     const reason=$('#region-reason').value.trim()
     if(!reason)throw Error('Uveďte důvod změny balíčku.')
     const body={action,reason,version:d.version}
     if(edition){
       if(!confirm(title+' · '+(edition.name||edition.id)+' · v'+edition.version+'?'))return
       Object.assign(body,{id:edition.id,hash:edition.hash})
     }else{
       const areaIds=Array.from(shell.querySelectorAll('input[name="region"]:checked'),x=>x.value)
       if(!areaIds.length)throw Error('Vyberte alespoň jednu oblast.')
       const mode=$('#region-mode').value
       Object.assign(body,{areaIds,withMedia:mode!=='text',withTopo:mode==='topo'})
     }
     await send('/packages/regions',body)
   },action==='revoke'?'danger':'primary')
   const prepare=d.withdrawn||state.version!==d.version?
     note('Příprava vyžaduje aktuální přehled a platnou distribuci.'):
     !areas.length?empty('Ve výběru nejsou vydané oblasti s právem offline.'):
     '<fieldset><legend>Oblasti pro balíček</legend>'+areas.map(i=>
       '<label><input type="checkbox" name="region" value="'+e(i.id)+'">'+e(i.name)+' · '+e(i.id)+'</label>').join('')+
       '</fieldset><label>Obsah balíčku<select id="region-mode">'+opt(modes,'text')+'</select></label>'
   const history=(d.regions||[]).map(r=>{
     const mode=r.withTopo?'topo':r.withMedia?'photos':'text'
     const content=r.name?'<strong>'+e(r.name)+'</strong><br>'+modes[mode]+
       '<p>Položky · '+e(r.count)+' · Fotografie · '+e(r.photos)+' · Linie · '+e(r.lines)+'</p>'+
       '<p>Manifest · '+e(r.bytes)+' B · Přílohy · '+e(r.mediaBytes)+' B<br>Další kontrola · '+date(r.reviewAt)+'</p>'+
       empty('Vynecháno podle výběru vrstev a práv včetně rodičů · položky '+e(r.omitted)+' · fotografie '+e(r.omittedPhotos)):
       '<code>'+e(r.id)+'</code>'
     return row(content+'<details><summary>Otisk vydání</summary><code>'+e(r.hash)+'</code></details>',
       '<div class="stack">'+badge(labels[r.status])+'v'+e(r.version)+' · '+date(r.prepared)+
       (r.status==='prepared'?act('Vydat výběr','issue',r):'')+
       (r.status==='revoked'?'':act(r.status==='prepared'?'Zrušit přípravu':'Odvolat vydání','revoke',r))+'</div>')
   })
   return panel('Oblastní balíčky · v'+e(d.version),'<div class="stack">'+
     empty('Sestavení je neveřejné. Před vydáním ověřte rozsah a otisk. Při změně verze sestavte výběr znovu. Mapa není součástí balíčku.')+
     prepare+'<label>Důvod změny balíčku<input id="region-reason" maxlength="500"></label>'+
     (!d.withdrawn&&d.version===state.version&&areas.length?act('Sestavit výběr','prepare'):'')+
     list(history)+'</div>')
 }
 return '<div class="stack">'+(can('packages')?packages()+regions(distribution):'')+panel('Pokrytí offline · verze '+e(state.version),empty('Přehled vydaných položek podle práv k uložení v telefonu. Nezobrazuje soukromé výběry uživatelů.')+
 list(scoped().map(i=>row(e(i.name)+'<br><small>Expirace · '+date(i.expiresAt)+'</small>',badge(i.rights.offline?'Právo offline':'Pouze online')+' '+btn('Práva',()=>go('catalog',i))))))+'</div>'
}
function packages(){
 const d=distribution
 if(!d)return panel('Distribuce katalogu',empty('Bez načteného stavu. Použijte Obnovit.'))
 const stateLabel=d.paused?'Pozastaveno':d.withdrawn?'Staženo z nabídky':d.count?'V nabídce':'Prázdný balíček'
 const action=(title,operation)=>btn(title,async()=>{
   const data=packageRequest(d,operation,$('#package-reason').value)
   if(operation!=='verify'&&!confirm(title+' pro všechny oblasti a všechna zařízení při dalším spojení?'))return
   await send('/packages',data)
 },operation==='pause'?'danger':'primary')
 return panel('Distribuce katalogu · v'+e(d.version),`<div class="stack">
 ${note('Zásah se týká všech oblastí včetně online katalogu. Změny se na odpojeném zařízení projeví až po spojení.')}
 ${row(badge(stateLabel),'Položky · '+e(d.count))}
 ${row('Velikost · '+e(d.bytes)+' B','Média · '+e(d.mediaBytes)+' B')}
 ${row('Další kontrola',date(d.reviewAt))}
 <details><summary>Otisk a poslední změny</summary><code>${e(d.hash)}</code>
 ${list(d.history.map(h=>row('v'+e(h.version),e(h.id))))}</details>
 <label>Důvod zásahu<input id="package-reason" maxlength="500" required></label>
 <div class="tools">${action('Prověřit balíček','verify')}${d.paused?action('Obnovit distribuci','resume'):action('Pozastavit distribuci','pause')}</div>
 </div>`)
}
let lastClick
for(const type of ['click','submit','change','input']){
 shell.addEventListener(type,async event=>{
   const target=event.target.closest('[data-'+type+']')
   if(!target)return
   if(type==='submit')event.preventDefault()
   if(type==='click')lastClick={clientX:event.clientX,clientY:event.clientY}
   if(busy)return
   try{
     const result=callbacks[target.dataset[type]](target)
     if(result?.then){
       busy=true;shell.inert=true
       try{await result}finally{
         busy=false;shell.inert=false
         if(focusAfter?.isConnected)focusControl(focusAfter)
         focusAfter=null
       }
     }
   }catch(err){
     if(err.name==='AbortError')return
     if(err.status===401)login()
     if(err.status===409&&record&&!inWorkspace()&&!dirty)await reload().catch(()=>{})
     const scope=target.closest('form,.stack')||target
     notify(err.message,true,scope.querySelector(invalidFields)||event.submitter||target)
   }
 })
}
window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue=true}})
document.addEventListener('visibilitychange',refreshPhotoPermissions)
setInterval(()=>{if(page==='topo')refreshPhotoPermissions()},1000)
login()
