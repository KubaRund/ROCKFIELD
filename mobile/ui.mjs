export function el(tag,props={},...children){
  const node=document.createElement(tag)
  Object.assign(node,props)
  node.append(...children.flat(Infinity).filter(v=>v!=null&&v!==false))
  return node
}
export const box=(className,...kids)=>el('div',{className},kids)
export const row=(...kids)=>box('row',kids)
export const card=(...kids)=>box('card',kids)
export const title=t=>el('h2',{},t)
export const fine=(...kids)=>el('small',{},kids)
export const label=(t,node)=>el('label',{},t,node)
export const inp=(placeholder,value='',type='text')=>el('input',{placeholder,type,value})
export function select(items,value){
  const select=el('select',{},items.map(([value,name])=>el('option',{value},name)))
  if(value!==undefined)select.value=value
  return select
}
export function btn(text,fn,className='',name=''){
  const button=el('button',{type:'button',className,title:name},text)
  if(name)button.setAttribute('aria-label',name)
  button.onclick=async ev=>{
    try{
      const result=fn(ev)
      if(result?.then){
        button.disabled=true
        try{await result}finally{button.disabled=false}
      }
    }catch(e){toast(e.message||'Akci nelze dokončit')}
  }
  return button
}
export const group=(names,index,fn)=>box('tabs',names.map((n,i)=>{
  const control=btn(n,()=>fn(i),i===index?'active':'')
  control.setAttribute('aria-pressed',String(i===index))
  return control
}))
export const modal=document.querySelector('dialog')
export const close=()=>modal.close()
export function popup(heading,...kids){
  delete modal.dataset.catalog
  modal.replaceChildren(row(el('h2',{id:'modal-heading'},heading),btn('×',close,'round','Zavřít')),...kids.flat(Infinity).filter(Boolean))
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
}
export function catalogPopup(...args){
  popup(...args)
  modal.dataset.catalog='true'
}
let timer
const t=document.querySelector('aside')
export function toast(message){
  clearTimeout(timer)
  ;(modal.open?modal:document.body).append(t)
  t.hidden=false
  t.textContent=message
  timer=setTimeout(()=>t.hidden=true,4500)
}
const prefix='rf.mobile.'+(localStorage.getItem('rf.endpoint')||'')+'.'
export const read=(key,fallback)=>JSON.parse(localStorage.getItem(prefix+key)||'null')??fallback
export function save(key,obj){
  try{localStorage.setItem(prefix+key,JSON.stringify(obj))}
  catch{throw Error('Uložení selhalo. Zkontrolujte volné místo.')}
}
export const day=d=>d&&Number.isFinite(Date.parse(d))?new Date(d).toLocaleDateString('cs-CZ'):'Bez údaje'
const icons={
  map:'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3ZM9 2v17M15 5v17',
  rock:'M1 20 9 4l4 7 3-5 7 14ZM6 20l5-11M10 20l4-8',
  offline:'M12 2v13m-5-5 5 5 5-5M4 15v6h16v-6',
  book:'M6 3h14v18H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3ZM3 18q0-3 3-3h14M10 3v8l3-2 3 2V3',
  flag:'M5 22V4q4-3 8-1t7-1v11q-3 3-7 1t-8 1',
  mark:'M6 3h12v18l-6-4-6 4Z',
  search:'M17 17l5 5M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
  warn:'M12 3 1 21h22ZM12 10v4m0 3v.2',
  layers:'M2 7l10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
  profile:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M3 21a9 8 0 1 1 18 0',
  logo:'M0 19 6 6l4-2-3 8 9-10 2 3-7 14H8l3-7-7 7ZM14 19l5-11 5 11Z'
}
export function icon(name,filled=false){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path')
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('aria-hidden','true')
  p.setAttribute('d',icons[name])
  p.setAttribute('fill',filled||name==='logo'?'currentColor':'none')
  p.setAttribute('stroke',name==='logo'?'none':'currentColor')
  svg.append(p)
  return svg
}
