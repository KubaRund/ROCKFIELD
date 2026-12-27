import {kinds,parents,fields,compose,changes,validate,tree,findItems,fold,descendants,roles,actions,canRestore,allowed,scope,importBody,reviewable,reviewGroups,createApi,mountImport} from './api.mjs'

import {mountRules,rulesSummary,mountTopo} from './form.mjs'

// User content is always a text node, never markup.
export function el(tag,props={},...children) {
  const node=document.createElement(tag)
  for(const [key,value] of Object.entries(props)) {
    if(value==null) continue
    if(key.startsWith('aria-')) node.setAttribute(key,value)
    else node[key]=value
  }
  node.append(...children.flat(Infinity).filter(v=>v!=null && v!==false))
  return node
}
export const div=(className,...children)=>el('div',{className},children)
export const row=(...children)=>div('row',children)
export const card=(...children)=>el('section',{className:'card'},children)
export const h=(title)=>el('h2',{},title)
export const bold=(s)=>el('strong',{},s)
export const muted=(s)=>el('p',{className:'muted'},s)
export const badge=(s,type='')=>el('span',{className:'badge '+type},s)
export const warn=(...s)=>div('warning',s)
export function label(title,input) {
  input.setAttribute('aria-label',title)
  return el('label',{},title,input)
}
export const text=(value='',props={})=>el('input',{type:'text',value:value??'',...props})
export const checkbox=(title,checked=false)=>el('label',{className:'check'},el('input',{type:'checkbox',checked}),title)
export const button=(title,onclick,className='secondary')=>el('button',{type:'button',className,onclick},title)
export function select(pairs,value,props={}) {
  const node=el('select',props,pairs.map(([k,v])=>el('option',{value:k},v)))
  if(value!=null) node.value=value
  return node
}
export function line(left,right) { return div('split',typeof left==='string'?el('span',{},left):left,typeof right==='string'?el('span',{},right):right) }
export const heading=(title,...actions)=>line(el('h1',{},title),row(actions))
export function date(t) {
  return t && Number.isFinite(Date.parse(t)) ? new Date(t).toLocaleString('cs-CZ',{dateStyle:'medium',timeStyle:'short'}) : 'Bez údaje'
}
export function credentials() {
  const password=text('',{type:'password',required:true,autocomplete:'current-password'})
  const otp=text('',{inputMode:'numeric',pattern:'[0-9]{6}',required:true,autocomplete:'one-time-code',maxLength:6})
  return {
    controls:[label('Heslo správce',password),label('Jednorázový kód',otp)],
    take() {
      const values={password:password.value,otp:otp.value}
      password.value=otp.value=''
      return values
    }
  }
}
let timer
export function notify(message,error=false) {
  const box=document.querySelector('#notice')
  box.hidden=false
  box.className=error?'error':''
  box.replaceChildren(message,button('Zavřít',()=>{box.hidden=true},'plain'))
  clearTimeout(timer)
  timer=setTimeout(()=>{box.hidden=true},error?15000:5000)
}
export const brand=()=>div('brand','ROCKFIELD')

const numeric=['length','height','width','inclination','lat','lon','order']
const lists=['aliases','gradeOrder']
const rightsLabels={online:'Zobrazení',offline:'Offline',print:'Tisk',share:'Sdílení'}
const optional = {
  area:[],sector:['terrain','orientation'],
  rock:['material','height','width','orientation','inclination','terrain','surface','lat','lon','visibility'],
  route:['grade','scale','gradeOrder','length','orientation','routeType','protection']
}
function valueString(value) {
  if(value==null||value==='') return 'Bez údaje'
  if(typeof value==='object') return JSON.stringify(value,(k,v)=>k==='src'?'[obrazová příloha]':v,2)
  return String(value)
}
export function difference(before,after,choose=false) {
  const view=div('stack')
  const selected=new Map()
  for(const g of changes(before,after)) {
    const title=choose ? checkbox(g.label,true) : bold(g.label)
    if(choose) selected.set(g.key,title.querySelector('input'))
    const side=item=>el('pre',{},g.keys.map(k=>valueString(item?.[k])).join('\n'))
    view.append(div('diff',title,div('grid',div('',muted('Před'),side(before)),div('',muted('Po'),side(after)))))
  }
  return {view,read:()=>compose(before,after,[...selected].filter(([,v])=>v.checked).map(([k])=>k))}
}

function gallery(c,item) {
  let photos=[...(item.photos||[])], current
  const root=div('stack')
  const routes=c.items.filter(v=>v.parentId===item.id && v.kind==='route')
  function show() {
    current?.destroy()
    current=null
    root.replaceChildren(h('Fotografie a topo'),muted('Každý podklad vyžaduje doložený původ a oprávnění. Nahrání ani zákres nic nezveřejní.'))
    photos.forEach((v,i)=>{
      root.append(line(div('',bold(v.alt||v.id),muted(v.author+' · '+v.license)),
        row(button('Upravit',()=>open(i)),button('Odebrat',()=>{
          if(confirm('Odebrat z návrhu fotografii včetně linií?')) {
            photos.splice(i,1)
            c.dirty()
            show()
          }
        },'danger'))))
    })
    root.append(button('Přidat podklad',()=>open(photos.length)))
  }
  function open(i) {
    if(photos[i]&&item.expiresAt&&!(Date.parse(item.expiresAt)>Date.now()))
      return notify('Zobrazení podkladu je pozastavené. Nejdříve ověřte práva a platnost.',true)
    const target=div('')
    const save=()=>{
      try {
        photos[i]=current.read()
        c.dirty()
        show()
      } catch(e) { notify(e.message,true) }
    }
    const initial=photos[i]
    const approved=c.items.find(v=>v.id===item.id)?.photos?.find(v=>v.id===initial?.id)
    root.replaceChildren(target,row(button('Převzít do návrhu',save,''),button('Zrušit úpravu podkladu',show)))
    current=mountTopo(target,{routes,initial,approved,onChange:()=>c.dirty()})
  }
  show()
  return {root,read(){
    if(current) throw Error('V části Fotografie a topo dokončete nebo zrušte úpravu podkladu.')
    return photos
  }}
}
function field(key,item,items) {
  const old=item[key]
  let input, read
  if(key==='parentId') {
    const options=items.filter(v=>v.kind===parents[item.kind]).map(v=>[v.id,v.name+' · '+v.id])
    input=select([['','Vyberte položku'],...options],old,{required:true})
  } else if(key==='visibility') {
    input=select([['','Bez údaje'],['hidden','Skrytá'],['approximate','Přibližná'],['exact','Přesná']],old)
  } else if(numeric.includes(key)) {
    input=text(old,{type:'number',step:key==='order'?'1':'any'})
    read=()=>input.value===''?null:input.valueAsNumber
  } else if(lists.includes(key)) {
    input=text(old?.join(', '),{placeholder:'Oddělte čárkou'})
    read=()=>input.value.split(',').map(s=>s.trim()).filter(Boolean)
  } else if(key.endsWith('At')) {
    input=text(old?.replace(/Z$/,''),{type:'datetime-local',step:'any',required:key==='checkedAt'})
    read=()=>input.value?new Date(input.value+'Z').toISOString():null
  } else if(['description','approach','descent','access','proof'].includes(key)) {
    input=el('textarea',{value:old??'',required:key==='proof'})
  } else {
    input=text(old,{placeholder:'Bez údaje',required:['name','source'].includes(key)})
  }
  input.name=key
  const original=input.value
  return {node:label(fields[key]+(key.endsWith('At')?' · UTC':''),input),
    read:()=>old!==undefined && input.value===original ? old : read?read():input.value.trim()||null}
}
function panel(c,initial,base,mode) {
  const body=div('stack')
  const controls={}
  function group(keys) {
    return div('grid',keys.map(k=>{
      controls[k]=field(k,initial,c.items)
      return controls[k].node
    }))
  }
  const main=[group(['name',...(initial.kind==='area'?[]:['parentId']),...(c.state.restricted===false?['order']:[]),'aliases']),
    group(optional[initial.kind].filter(k=>c.state.restricted===false||!['inclination','terrain','routeType','surface','width'].includes(k))),
    group(['description','access','approach','descent'])]
  const checks=Object.entries(c.state.restricted===false?{...rightsLabels,export:'Export'}:rightsLabels).map(([k,v])=>[k,checkbox(v,!!initial.rights?.[k])])
  const provenance=[h('Původ a oprávnění'),
    c.state.restricted!==false&&muted('Pro vydání je nutný konec platnosti, veřejná citace včetně licence a držitele práv a externí schválení přesné verze. Údaje v citaci oddělte znakem „ · “.'),
    group(['source','proof','changedAt','checkedAt','expiresAt']),
    row(checks.map(([,v])=>v)),muted('Nevyplněný údaj se nepřevede na nulu. Datum kontroly nemusí být datem změny zdroje.')]
  const rulesNode=div('stack')
  let rulesChanged=false
  const rules=mountRules(rulesNode,{initial:initial.restrictions||[],onChange(){rulesChanged=true;c.dirty()}})
  const media=initial.kind==='rock'&&c.state.restricted===false?gallery(c,initial):null
  const tabs=div('tabs'), sections=new Map()
  const areas=[['data','Údaje',[...main,...provenance]],['rules','Omezení',[rulesNode]]]
  if(media) areas.push(['photos','Fotografie a topo',[media.root]])
  function switchTo(key) {
    for(const [id,{tab,container}] of sections) {
      tab.className=id===key?'selected':'secondary'
      container.hidden=id!==key
    }
  }
  for(const [key,name,content] of areas) {
    const tab=button(name,()=>switchTo(key)),container=div('stack',content)
    sections.set(key,{tab,container})
    tabs.append(tab)
    body.append(container)
  }
  switchTo(sections.has(mode)?mode:'data')
  if(c.state.restricted!==false) controls.expiresAt.node.lastElementChild.required=true
  const reason=el('textarea',{required:true,maxLength:500,placeholder:'Proč je úprava potřebná?'})
  const verify=checkbox('Ověřil/a jsem skutečný původ, oprávnění a správnost vybraných údajů včetně případných bezpečnostních informací.')
  const preview=div('stack')
  const edit=div('stack',tabs,body,button('Porovnat změny',compare,''))
  const container=card(line(h(kinds[initial.kind]+' · '+(initial.name||'Nová položka')),badge('Revize '+initial.revision)),
    muted('ID '+initial.id),edit,preview)
  container.addEventListener('input',c.dirty)
  function compare() {
    try {
      const proposed={...initial}
      for(const [k,control] of Object.entries(controls)) {
        const input=control.node.lastElementChild
        if(!input.checkValidity()) {
          switchTo('data')
          input.reportValidity()
          return
        }
        const value=control.read()
        if(initial[k]===undefined && (value==null||Array.isArray(value)&&!value.length)) continue
        proposed[k]=value
      }
      proposed.rights=Object.fromEntries(checks.map(([k,v])=>[k,v.querySelector('input').checked]))
      if(!proposed.rights.export && initial.rights?.export==null) delete proposed.rights.export
      if(rulesChanged) proposed.restrictions=rules.read()
      if(media && (initial.photos || media.read().length)) proposed.photos=media.read()
      const restore=base && !c.state.items.some(v=>v.id===base.id)
      const diff=difference(base,proposed,!!base&&!restore)
      if(!restore && !changes(base,proposed).length) throw Error('Nic se nezměnilo.')
      const matches=[...c.state.items,...c.state.archived].filter(v=>v.id!==initial.id &&
        (fold(v.name)===fold(proposed.name)||proposed.lat!=null&&v.lat===proposed.lat&&v.lon===proposed.lon))
      verify.querySelector('input').checked=false
      const impacts=descendants(c.items,initial.id)
      const save=button('Uložit návrh',()=>{
        try {
          const item=base&&!restore?diff.read():proposed
          if(!reason.value.trim()||!verify.querySelector('input').checked) throw Error('Doplňte důvod a potvrďte kontrolu.')
          if(base&&!restore&&!changes(base,item).length) throw Error('Vyberte změnu.')
          validate(item,c.state.items)
          if(item.restrictions?.some(r=>!r.verified||r.conflict)) throw Error('Nejdřív doložte pravidlo a vyřešte případné rozpory.')
          c.mutate('/drafts',{item,reason:reason.value.trim()},'drafts')
        } catch(e) { notify(e.message,true) }
      },'')
      preview.replaceChildren(h(restore?'Obnovení z archivu':'Kontrola před uložením'),
        muted('Vybrané změny tvoří jeden návrh. Vydání vyžaduje nezávislou kontrolu.'),
        ...matches.map(v=>warn('Prověřte shodu s položkou '+v.name+' · '+v.id+'. Rozlišení popište v důvodu.')),
        ...(base&&base.parentId!==proposed.parentId?[warn('Přesun ovlivní přístup, omezení a vazby. Potomci: '+(impacts.map(v=>v.name).join(', ')||'žádní'))]:[]),
        diff.view,label('Důvod změny',reason),verify,
        row(button('Zpět k úpravám',()=>{edit.hidden=false;preview.hidden=true}),save))
      edit.hidden=true
      preview.hidden=false
      container.scrollIntoView()
    } catch(e) { notify(e.message,true) }
  }
  return container
}

function newItem(kind,parentId) {
  return {kind,id:kind+'-'+crypto.randomUUID(),parentId:parentId||null,revision:0,demo:false,verified:true}
}
export function catalog(c,page,id,override) {
  const mode=page==='photos'?'photos':page==='rules'?'rules':'data'
  const items=tree(c.items).filter(v=>mode!=='photos'||v.kind==='rock')
  const base=override?.base||items.find(v=>v.id===id)||(!override?items[0]:null)
  const item=override?.item||base
  const add=kind=>c.go('catalog',null,{item:newItem(kind,item?.kind===parents[kind]?item.id:null)})
  const addButtons=[]
  if(c.can('edit')) {
    for(const [key,name] of Object.entries(kinds)) {
      if(key==='area'?c.can('roles'):c.items.some(v=>v.kind===parents[key]))
        addButtons.push(button('+ '+name,()=>add(key)))
    }
  }
  const search=text(c.query,{type:'search',placeholder:'Název, ID nebo zdroj…','aria-label':'Hledat v katalogu'})
  const list=div('treelist')
  function filter() {
    c.query=search.value
    list.replaceChildren(...findItems(items,c.query).map(v=>button(
      [v.name,v.grade?' · '+v.grade:'',el('small',{},kinds[v.kind]+' · '+v.id)],
      ()=>c.go(page,v.id),'tree depth'+Object.keys(kinds).indexOf(v.kind)+(v.id===item?.id?' selected':''))))
    if(!list.childElementCount) list.append(muted('Žádné položky ve výběru.'))
  }
  search.oninput=filter
  filter()
  const content=div('stack')
  if(item) {
    const summary=rulesSummary(item.restrictions,Date.now(),navigator.onLine)
    content.append(warn('Přístup a omezení · '+summary.status,...summary.entries.map(({rule})=>div('',rule.text))))
    if(c.can('edit')) content.append(panel(c,item,base,mode))
    else content.append(card(h(item.name),muted(item.source),difference(null,item).view))
    if(base&&c.can('publish')&&!override) {
      const reason=text('',{placeholder:'Důvod pozastavení'})
      const impact=[base,...descendants(c.items,base.id)]
      content.append(card(h('Pozastavit zveřejnění'),muted('Do archivu se přesunou · '+impact.map(v=>v.name).join(', ')),
        label('Důvod',reason),button('Archivovat podstrom',()=>{
          if(!reason.value.trim()) return notify('Uveďte důvod.',true)
          if(confirm('Pozastavit zveřejnění všech vypsaných položek ('+impact.length+')?'))
            c.mutate('/archive',{id:base.id,revision:base.revision,reason:reason.value.trim()},'archive')
        },'danger')))
    }
  } else content.append(card(h('Zatím bez záznamů'),muted('Přidejte pouze doložený obsah. Začněte oblastí a po jejím vydání pokračujte sektorem, skálou a cestami.')))
  const title={catalog:'Katalog',photos:'Fotografie a topo',rules:'Omezení a zdroje'}[page]
  const detail=page==='photos'||mode==='rules'
  return [heading(title,...(detail?[button('Otevřít katalog',()=>c.go('catalog'))]:addButtons)),
    div('catalog',card(h('Strom oblasti'),search,list),content)]
}

const stages={draft:'Rozpracováno',submitted:'Ke kontrole',approved:'Schváleno',returned:'Vráceno',published:'Vydáno'}
const auditLabels={login:'Přihlášení',create:'Založení účtu','issue-code':'Vydání kódu',draft:'Uložení návrhu',
  submit:'Předání ke kontrole',approve:'Schválení',return:'Vrácení',publish:'Vydání',discard:'Odstranění návrhu',
  import:'Import',archive:'Archivace',moderate:'Moderace',denied:'Zamítnutý přístup',role:'Změna role'}
function auditLabel(value) {
  const [action,detail]=value.split(':')
  return (auditLabels[action]||action)+(detail?' · '+(roles[detail]||reportStages[detail]||detail):'')
}
const reportStages={new:'Nové',assigned:'Převzato',waiting:'Čeká na podklady',forwarded:'Předáno správci',resolved:'Vyřešeno',rejected:'Zamítnuto'}
const actionNames={submit:'Předat ke kontrole',approve:'Schválit',return:'Vrátit k úpravě',publish:'Vydat',delete:'Zahodit návrh'}
const pageButton=(c,key,title,count)=>button([bold(String(count).padStart(2,'0')),title],()=>c.go(key),'')
const active=r=>!['rejected','resolved'].includes(r.status)
function coverage(c) {
  const routes=c.items.filter(i=>i.kind==='route')
  if(!routes.length) return muted('Žádné vydané cesty.')
  const rocks=new Map(c.items.filter(v=>v.kind==='rock').map(r=>[r.id,r]))
  const checks=[
    ['Doložený stupeň',v=>v.grade&&v.scale&&v.source&&v.verified],
    ['Ověřená linie',v=>rocks.get(v.parentId)?.photos?.some(p=>p.verified&&p.rights.online&&p.lines?.some(l=>l.routeId===v.id&&l.verified))],
    ['Povolený offline text',v=>v.rights.offline&&(!v.expiresAt||Date.parse(v.expiresAt)>Date.now())],
    ['Poloha skály',v=>rocks.get(v.parentId)?.lat!=null&&['exact','approximate'].includes(rocks.get(v.parentId)?.visibility)]
  ]
  return checks.map(([title,test])=>{
    const missed=routes.filter(v=>!test(v))
    const count=routes.length-missed.length
    return el('details',{},el('summary',{},title+' · '+count+' / '+routes.length,el('progress',{value:count,max:routes.length})),
      !missed.length?muted('Pokryty všechny vydané cesty.'):missed.map(v=>button(v.name,()=>c.go('catalog',v.id))))
  })
}
export function overview(c) {
  const pending=c.drafts.filter(d=>d.status!=='published')
  const reports=c.reports.filter(active)
  const issues=c.items.filter(v=>v.restrictions?.length&&rulesSummary(v.restrictions,Date.now(),navigator.onLine).status==='Neověřeno'||
    Date.parse(v.expiresAt)<Date.now()+7*86400000)
  const tasks=[
    ...issues.map(v=>button([v.name,muted('Zkontrolovat omezení nebo konec platnosti')],()=>c.go('rules',v.id),'entry')),
    ...reports.map(r=>button([r.field||'Hlášení',muted(r.reason)],()=>c.go('reports',r.id),'entry')),
    ...pending.map(d=>button([d.item.name,muted(stages[d.status]+' · '+d.author)],()=>c.go('drafts',d.id),'entry'))
  ]
  return [heading('Přehled správy',button('Otevřít katalog',()=>c.go('catalog'),'')),
    div('hero',pageButton(c,'catalog','Vydané položky',c.items.length),
      c.can('moderate')?pageButton(c,'reports','Aktivní hlášení',reports.length):pageButton(c,'rules','Nutná kontrola',issues.length),
      c.user.role!=='moderator'?pageButton(c,'drafts','Nevydané návrhy',pending.length):pageButton(c,'catalog','Cesty',c.items.filter(v=>v.kind==='route').length)),
    div('layout',card(h('Vyžaduje pozornost'),!c.items.length&&muted('V tomto výběru zatím není zveřejněný obsah.'),
      tasks.length?div('list',tasks):muted('Žádné čekající úkoly.')),
    div('stack',card(h('Pokrytí katalogu'),coverage(c),muted('Pokrytí nevypovídá o přístupnosti ani bezpečnosti.')),
      c.can('audit')&&card(line(h('Poslední události'),button('Historie',()=>c.go('audit'))),
        c.state.audit.slice(0,4).map(v=>line(auditLabel(v.action),muted(date(v.at)))))))]
}

function mediaReview(item) {
  if(!item.photos?.length) return null
  return item.photos.map(p=>{
    if(!item.verified||!item.proof||!item.rights?.online||!p.verified||!p.proof||!p.author||!p.license||
      !p.rights?.online||!/^data:image\/(?:png|jpeg);base64,/.test(p.src)||
      item.expiresAt&&!(Date.parse(item.expiresAt)>Date.now())) return warn('Podklad není dostupný pro kontrolu.')
    const picture=div('reviewImage',el('img',{src:p.src,alt:p.alt}))
    const ns='http://www.w3.org/2000/svg'
    const svg=document.createElementNS(ns,'svg')
    svg.setAttribute('viewBox','0 0 1000 1000')
    svg.setAttribute('preserveAspectRatio','none')
    const lines=p.lines.filter(l=>l.verified)
    lines.forEach((l,i)=>{
      const points=l.points.map(([x,y])=>[x*1000,y*1000].join(',')).join(' ')
      for(const [color,width] of [['white',10],['#ab3a17',5]]) {
        const path=document.createElementNS(ns,'polyline')
        path.setAttribute('points',points)
        path.setAttribute('stroke',color)
        path.setAttribute('stroke-width',width)
        path.setAttribute('fill','none')
        svg.append(path)
      }
      const index=document.createElementNS(ns,'text')
      index.setAttribute('x',l.points[0][0]*1000)
      index.setAttribute('y',l.points[0][1]*1000)
      index.setAttribute('style','paint-order:stroke;stroke:white;stroke-width:6px;font:bold 46px sans-serif')
      index.textContent=i+1
      svg.append(index)
    })
    picture.append(svg)
    return div('stack',picture,muted(p.author+' · '+p.license),
      lines.map((v,i)=>bold((i+1)+' · '+v.routeId)))
  })
}
function rework(c,d,live) {
  // A stale proposal must never silently replace a concurrent change.
  const source=d.status==='published'?d.before:d.item
  const archived=c.state.archived.some(v=>v.id===d.item.id)
  if(!source || archived || !c.can('edit') || !live&&d.item.revision!==0) return null
  if(!live) return button('Upravit jako nový návrh',()=>{
    const item={...source,proof:'',checkedAt:null,rights:{online:false,offline:false,print:false,share:false}}
    delete item.photos
    c.go('catalog',null,{item})
  })
  const restore=d.status==='published'
  const choices=new Map()
  const details=el('details',{},el('summary',{},restore?'Obnovit pole z předchozí verze':'Převzít pole do nového návrhu'),
    muted('Začněte aktuální verzí. Zdroje, omezení, souřadnice, média a oprávnění znovu prověřte samostatně v editoru.'))
  for(const g of changes(d.before,d.item)) {
    if(['parentId','source','restrictions','photos','lat'].includes(g.key)) continue
    const option=checkbox(g.label)
    choices.set(g.keys,option.querySelector('input'))
    details.append(option)
  }
  details.append(button('Otevřít nový návrh',()=>{
    const item=structuredClone(live)
    for(const [keys,choice] of choices) if(choice.checked) for(const key of keys) item[key]=source[key]??null
    c.go('catalog',null,{base:live,item})
  }))
  return details
}

function review(c,d) {
  const live=[...c.state.items,...c.state.archived].find(v=>v.id===d.item.id)
  const stale=(live?.revision??0)!==d.item.revision && d.status!=='published'
  const status=stages[d.status]
  const controls=div('stack')
  const reason=el('textarea',{maxLength:500})
  const check=checkbox('Ověřil/a jsem zdroje, rozsah práv, omezení, bezpečnostní údaje i dotčené přílohy.')
  const available=actions(d,c.user)
  const choices=[]
  const keysText=keys=>keys.map(k=>fields[k]||k).join(' · ')
  if(d.approvedFields) controls.append(muted('Schváleno · '+keysText(d.approvedFields)))
  if(d.publishedFields) controls.append(muted('Vydáno · '+keysText(d.publishedFields)))
  if(available.includes('approve')||available.includes('publish')) {
    const groups=reviewGroups(d)
    if(groups) {
      controls.append(h(available.includes('approve')?'Pole ke schválení':'Pole k vydání'),
        muted('Vydání uzavře návrh. Vynechané změny je nutné předložit znovu.'))
      for(const keys of groups) {
        const input=checkbox(keysText(keys),true)
        choices.push([keys,input.querySelector('input')])
        controls.append(input)
      }
    } else controls.append(muted('Nová položka nebo změna původu a práv vyžaduje kontrolu celku.'))
  }
  if(available.includes('return')) controls.append(label('Důvod vrácení',reason))
  if(available.includes('approve')||available.includes('publish')) controls.append(check)
  const buttons=row()
  for(const a of available) {
    const safety=['approve','publish'].includes(a)
    const btn=button(actionNames[a],()=>{
      if(a==='return'&&!reason.value.trim()) return notify('Uveďte důvod vrácení.',true)
      if(safety&&!check.querySelector('input').checked) return notify('Potvrďte kontrolu podkladů.',true)
      const selected=safety&&choices.length?choices.flatMap(([keys,input])=>input.checked?keys:[]):null
      if(selected&&!selected.length) return notify('Vyberte pole.',true)
      if(safety||a==='submit') {
        try {
          const subset=selected?{...d.before,...Object.fromEntries(selected.map(k=>[k,d.item[k]]))}:d.item
          validate(subset,c.state.items)
          reviewable(subset)
          if(c.state.restricted!==false && (!subset.expiresAt||subset.restrictions?.some(r=>!r.until||r.source!==subset.source)))
            throw Error('Vydání vyžaduje platnost položky, termíny omezení a shodnou citaci.')
        } catch(e) {return notify(e.message,true)}
      }
      if(['delete','publish'].includes(a)&&!confirm(actionNames[a]+' · '+d.item.name+'?')) return
      c.mutate('/drafts/'+d.id+(a==='delete'?'':'/'+a),a==='return'?{reason:reason.value.trim()}:selected?{fields:selected}:{},'drafts',a==='delete'?'DELETE':'POST',a==='delete'?null:d.id)
    },a==='delete'?'danger':a==='return'?'secondary':'')
    btn.disabled=stale&&a!=='delete'&&a!=='return'
    buttons.append(btn)
  }
  controls.append(buttons)
  return card(line(h(d.item.name),badge(status)),muted(d.item.id+' · '+kinds[d.item.kind]+' · autor '+d.author),
    bold(d.reason),d.reviewer&&muted('Kontrola · '+d.reviewer),d.comment&&warn(d.comment),
    stale&&warn('Základní verze se změnila. Porovnejte návrh s aktuální verzí.'),
    difference(d.before,d.item).view,c.state.restricted===false&&!stale&&d.status!=='published'&&mediaReview(d.item),
    stale&&live&&el('details',{},el('summary',{},'Rozdíl mezi základem a současnou verzí'),difference(d.before,live).view),
    controls,rework(c,d,live))
}
export function drafts(c,id) {
  const list=div('list'), detail=div('')
  const filter=select([['','Všechny stavy'],...Object.entries(stages)],'',{'aria-label':'Stav návrhu'})
  const query=text('',{type:'search',placeholder:'Název, autor nebo ID','aria-label':'Najít návrh'})
  function update() {
    const rows=c.drafts.filter(d=>(!filter.value||d.status===filter.value)&&fold([d.item.name,d.item.id,d.author,d.id].join(' ')).includes(fold(query.value)))
    const selected=rows.find(v=>v.id===id)||rows[0]
    list.replaceChildren(...rows.map(d=>button([d.item.name,muted(stages[d.status]+' · '+d.author)],()=>{
      id=d.id
      update()
    },'entry'+(d===selected?' selected':''))))
    detail.replaceChildren(selected?review(c,selected):card(muted('Žádné návrhy ve výběru.')))
  }
  query.oninput=filter.onchange=update
  update()
  return [heading('Návrhy a revize'),div('catalog',card(h('Fronta návrhů'),query,filter,list),detail)]
}

export function reports(c,id) {
  const filter=select([['','Všechny typy'],['report','Pozorování'],['correction','Opravy']],'',{'aria-label':'Typ hlášení'})
  const status=select([['','Všechny stavy'],...Object.entries(reportStages)],'',{'aria-label':'Stav případu'})
  const list=div('list'),detail=div('')
  function update() {
    const rows=c.reports.filter(r=>(!filter.value||r.type===filter.value)&&(!status.value||r.status===status.value))
    const report=rows.find(r=>r.id===id)||rows[0]
    list.replaceChildren(...rows.map(r=>button([(Object.hasOwn(fields,r.field)?fields[r.field]:r.field)||r.itemId,muted(reportStages[r.status]+' · '+date(r.createdAt))],()=>{
      id=r.id
      update()
    },'entry'+(r===report?' selected':''))))
    if(!report) return detail.replaceChildren(card(muted('Žádná hlášení ve výběru.')))
    const target=c.state.items.find(v=>v.id===report.itemId)
    const field=report.field
    const previous=target&&Object.hasOwn(fields,field)&&field!=='proof'&&typeof target[field]!=='object'?target[field]:null
    const state=select(Object.entries(reportStages),report.status)
    const note=el('textarea',{value:report.comment||'',maxLength:2000})
    detail.replaceChildren(card(line(h(target?.name||'Položka mimo katalog'),badge(reportStages[report.status])),
      muted(report.type==='report'?'Pozorování':'Oprava'),warn('Neověřené hlášení · oddělené od veřejného katalogu'),
      bold(report.reason),muted('Zdroj · '+(report.source||'Bez údaje')),
      line('Pozorováno',date(report.observedAt)),line('Vloženo',date(report.createdAt)),
      h((Object.hasOwn(fields,field)?fields[field]:field)||'Popis'),div('grid',div('',muted('V katalogu'),previous??'Bez údaje'),div('',muted('Hlášení'),report.value||'Bez údaje')),
      label('Rozhodnutí',state),label('Interní odůvodnění',note),
      button('Uložit rozhodnutí',()=>{
        if(!note.value.trim()) return notify('Uveďte odůvodnění.',true)
        c.mutate('/reports/'+report.id,{status:state.value,comment:note.value.trim()},'reports','POST',report.id)
      },''),c.can('edit')&&target&&button('Otevřít položku k ověření',()=>c.go('catalog',target.id))))
  }
  filter.onchange=status.onchange=update
  update()
  return [heading('Moderace hlášení'),div('catalog',card(h('Fronta případů'),filter,status,list),detail)]
}

export function archive(c) {
  const source=area?scope([...c.state.items,...c.state.archived],area):c.state.archived
  const entries=c.state.archived.filter(v=>source.includes(v)).map(v=>card(line(h(v.name),badge(kinds[v.kind])),muted(v.id+' · revize '+v.revision),
    !canRestore(v,c.state.items)?warn('Nejprve obnovte rodiče.'):c.can('edit')&&button('Připravit obnovu',()=>{
      const item={...v,proof:'',checkedAt:null,verified:true,rights:{online:false,offline:false,print:false,share:false}}
      c.go('catalog',null,{item,base:v})
    })))
  return [heading('Archiv'),muted('Obnova vyžaduje nový doklad, kontrolu a samostatné vydání.'),entries.length?div('grid',entries):card('Archiv je prázdný.')]
}

export function users(c) {
  const list=c.state.users.map(v=>{
    const summary=line(h(v.username),badge(roles[v.role]))
    if(v.username===c.user.username) return card(summary,muted('Vlastní oprávnění nelze změnit.'))
    const role=select(Object.entries(roles),v.role)
    const area=select([['','Zvolte oblast'],...c.state.items.filter(i=>i.kind==='area').map(i=>[i.id,i.name])],v.areaId)
    function sync(){area.disabled=['disabled','owner'].includes(role.value);area.required=!area.disabled}
    role.onchange=sync
    sync()
    const reason=text('',{required:true,maxLength:500})
    const cred=credentials()
    return card(summary,el('form',{className:'stack',onsubmit:e=>{
      e.preventDefault()
      if(!confirm('Změnit pověření účtu '+v.username+' na „'+roles[role.value]+'“ a ukončit jeho relace?')) return
      c.mutate('/roles',{username:v.username,role:role.value,areaId:area.disabled?null:area.value,reason:reason.value.trim(),...cred.take()},'roles')
    }},label('Role',role),label('Oblast',area),label('Důvod',reason),cred.controls,el('button',{type:'submit'},'Změnit pověření')))
  })
  return [heading('Role a přístup'),muted('Založení účtu probíhá odděleně v konzoli. Změnu potvrďte vlastním heslem a novým kódem.'),div('grid',list)]
}

export function history(c) {
  const list=div('list')
  const input=text('',{type:'search',placeholder:'Akce, datum, správce, ID, důvod…','aria-label':'Filtrovat historii'})
  function refresh() {
    list.replaceChildren(...c.state.audit.filter(a=>fold([auditLabel(a.action),a.action,a.actor,a.target,a.reason,a.at,date(a.at)].join(' ')).includes(fold(input.value)))
      .map(a=>div('',line(bold(auditLabel(a.action)),date(a.at)),muted([a.actor,a.target,a.reason].filter(Boolean).join(' · ')))))
    if(!list.childElementCount) list.append('Žádné události.')
  }
  input.oninput=refresh
  refresh()
  return [heading('Historie změn'),card(input,list)]
}

const root=document.querySelector('#app')
const api=createApi()
const sections={
  home:['Přehled',overview],
  catalog:['Katalog',catalog],
  rules:['Omezení',catalog],
  photos:['Fotografie a topo',catalog],
  drafts:['Návrhy a revize',drafts],
  reports:['Moderace',reports,'moderate'],
  import:['Import',batch,'import'],
  export:['Export',exportView,'roles'],
  archive:['Archiv',archive],
  roles:['Role a přístup',users,'roles'],
  audit:['Historie změn',history,'audit']
}
let user,state,page,area,dirty=false,busy=false,idle,query=''
function can(ability) {return allowed(user?.role,ability)}
function visible(key) {
  if(state.restricted!==false&&['photos','import','export'].includes(key)) return false
  return can(sections[key][2]||'read') && (user.role!=='moderator'||['home','catalog','reports','rules'].includes(key))
}
function login() {
  clearTimeout(idle)
  user=state=page=area=undefined
  query=''
  dirty=false
  const name=text('',{autocomplete:'username',required:true,autofocus:true})
  const cred=credentials()
  const form=el('form',{onsubmit:e=>{
    e.preventDefault()
    perform(async()=>{
      user=await api.login({username:name.value.trim(),...cred.take()})
      area=user.areaId||''
      await load('home')
    })
  }},el('header',{},brand()),div('stack',div('kicker','Redakční přístup'),el('h1',{},'Správa průvodce'),
    label('Uživatelské jméno',name),cred.controls,
    el('button',{type:'submit'},'Přihlásit se'),
    muted('Použijte aktuální šestimístný kód ze správcovské konzole.'),
    el('a',{href:'/'},'Přejít do průvodce')))
  root.replaceChildren(div('login',form))
}
function logout(message) {
  const request=api.logout()
  login()
  document.querySelector('#notice').hidden=true
  if(message) notify(message)
  request.catch(()=>notify('Zde jste odhlášeni. Ukončení relace na serveru se nepodařilo potvrdit.',true))
}
function resetTimer() {
  clearTimeout(idle)
  if(user) idle=setTimeout(()=>logout('Relace skončila po nečinnosti.'),15*60*1000)
}
for(const type of ['pointerdown','keydown']) window.addEventListener(type,resetTimer)
window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue=true}})
window.addEventListener('pageshow',event=>{if(event.persisted&&user)logout()})
window.addEventListener('offline',()=>notify('Bez spojení nelze vydávat ani ukládat. Ověření přístupu není aktuální.',true))

async function perform(task,propagate=false) {
  if(busy) return
  busy=true
  root.inert=true
  try {
    await task()
  } catch(error) {
    if(error.status===401||user&&!state) login()
    const msg=error.status===401?'Přístup vypršel nebo přihlašovací údaje nejsou platné.':
      error.status===409?'Stav na serveru se změnil. Obnovte data a porovnejte změny.':
      error.status===403?'Pro tuto akci nemáte oprávnění.':
      error instanceof TypeError||error.name==='TimeoutError'?'Ověřte spojení a před opakováním zkontrolujte stav na serveru.':error.message
    notify(msg,true)
    if(propagate) throw Error(msg)
  } finally {busy=false;root.inert=false}
}
async function load(key,id) {
  const session=user
  const snapshot=await api.request('/state')
  if(!user||session!==user) return
  state=snapshot
  if(!user.areaId && !state.items.some(i=>i.kind==='area'&&i.id===area)) area=''
  resetTimer()
  render(key,id)
}
function mutate(path,body,key,method='POST',id) {
  return perform(async()=>{
    if(!navigator.onLine) throw Error('Bez připojení nelze provést změnu.')
    const response=await api.request(path,body,method)
    if(!user) return
    dirty=false
    await load(key,id||response.id)
    notify(path==='/drafts'?'Návrh uložen. Nyní ho můžete předat ke kontrole.':'Změna je uložená.')
  })
}
function exportView(c) {
  const purpose=text('',{required:true,maxLength:500})
  const cred=credentials()
  const chosen=new Set()
  const preview=div('stack')
  const download=button('Stáhnout ověřený výběr',()=>{},'')
  const rows=tree(c.items).map(item=>{
    const pick=checkbox(item.name+' · '+item.id)
    const control=pick.querySelector('input')
    control.disabled=!item.rights?.export
    control.onchange=()=>{
      if(control.checked) chosen.add(item.id)
      else chosen.delete(item.id)
      preview.replaceChildren(muted('Vybráno · '+chosen.size))
    }
    return line(pick,control.disabled?badge('Chybí právo k exportu','amber'):badge(kinds[item.kind]))
  })
  const form=el('form',{className:'stack',onsubmit:event=>{
    event.preventDefault()
    if(chosen.size<1||chosen.size>500||!purpose.value.trim()) return notify('Vyberte 1 až 500 položek a uveďte účel.',true)
    const ids=[...chosen]
    perform(async()=>{
      const result=await api.request('/export',{ids,reason:purpose.value.trim(),...cred.take()})
      if(!user) return
      if(result.items.some(v=>!chosen.has(v.id)||v.proof||v.photos||!v.rights?.export)) throw Error('Neplatný obsah odpovědi.')
      download.onclick=()=>{
        const href=URL.createObjectURL(new Blob([JSON.stringify({version:result.version,items:result.items},null,2)],{type:'application/json'}))
        el('a',{href,download:'rockfield-'+result.version+'.json'}).click()
        setTimeout(()=>URL.revokeObjectURL(href),1000)
        preview.replaceChildren(muted('Výběr byl předán prohlížeči.'))
      }
      preview.replaceChildren(h('Výsledek kontroly'),muted('Vynecháno · '+result.omitted.length),
        ...result.items.map(v=>line(v.name,muted(v.source))),...(result.items.length?[download]:[]))
    })
  }},label('Účel přenosu',purpose),cred.controls,el('button',{type:'submit'},'Prověřit a připravit JSON'))
  return [heading('Export katalogu'),warn('Bez obrazů a neveřejných dokladů. Server prověří oprávnění celé hierarchie.'),
    div('grid',card(h('Výběr položek'),rows),card(h('Nové ověření vlastníka'),form,preview))]
}
function batch(c) {
  const box=card()
  box.addEventListener('change',c.dirty)
  mountImport(box,{records:state.items,archived:state.archived,onSubmit:(items,meta)=>perform(async()=>{
    for(const entry of items) validate(entry,state.items)
    await api.request('/import',importBody(items,meta))
    if(!user) return
    dirty=false
    const session=user
    const next=await api.request('/state')
    if(session===user) state=next
  },true)})
  return [heading('Import katalogu',button('Přejít na revize',()=>go('drafts'))),
    muted('Vlastník porovnává dávku s celou databází bez ohledu na výběr oblasti.'),box]
}
function leave() {return !dirty||confirm('Opustit rozpracovanou úpravu bez uložení?')}
function go(key,id,override) {
  if(!leave()) return
  if(page!==key) query=''
  render(key,id,override)
}
function render(key,id,override) {
  if(!visible(key)) key='home'
  page=key
  dirty=false
  const items=scope(state.items,area)
  const ids=new Set(items.map(i=>i.id))
  const c={user,state,items,can,go,mutate,dirty:()=>{dirty=true},
    get query(){return query},set query(value){query=value},
    drafts:state.drafts.filter(d=>!area||ids.has(d.item.id)||ids.has(d.item.parentId)||d.item.id===area||d.id===id),
    reports:state.reports.filter(r=>!area||ids.has(r.itemId))}
  const nav=el('nav',{'aria-label':'Správa'})
  Object.keys(sections).filter(visible).forEach((k,i)=>{
    const tab=button([el('span',{},String(i+1).padStart(2,'0')),sections[k][0]],()=>go(k),key===k?'current':'')
    if(k===key) tab.setAttribute('aria-current','page')
    nav.append(tab)
  })
  const menu=el('aside',{},el('header',{},brand(),div('kicker','Správa průvodce')),nav,
    el('footer',{},user.username,div('kicker',roles[user.role]),button('Odhlásit se',()=>{if(leave())logout()},'plain')))
  const areas=state.items.filter(v=>v.kind==='area').map(v=>[v.id,v.name])
  const picker=select([['','Všechny oblasti'],...areas],area,{'aria-label':'Oblast',disabled:!!user.areaId})
  picker.onchange=()=>{
    if(!leave()){picker.value=area;return}
    area=picker.value
    query=''
    render(key)
  }
  const header=div('topbar split',row(button('Nabídka',()=>{menu.classList.toggle('open');window.scrollTo(0,0)},'secondary toggle'),picker),
    row(div('kicker','Vydání '+state.version),button('Obnovit data',()=>{if(leave())perform(()=>load(key,id))})))
  const view=sections[key][1]
  const content=view===catalog?catalog(c,key,id,override):view(c,id)
  if(state.restricted!==false&&['home','drafts'].includes(key)) content.splice(1,0,warn('Vydání vyžaduje externí kontrolu původu a práv. Server nepovoluje import, export ani obrazové podklady.'))
  root.replaceChildren(div('shell',menu,div('',header,el('main',{},content))))
  document.title=sections[key][0]+' · ROCKFIELD'
  window.scrollTo(0,0)
}
login()
