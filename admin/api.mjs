export function actions(user,draft){
  const own=draft.author===user.username
  if(own&&draft.status==='draft')return ['submit','delete']
  if(own&&draft.status==='returned')return ['delete']
  if(!own&&['owner','reviewer','publisher'].includes(user.role)&&draft.status==='submitted')return ['approve','return']
  if(['owner','publisher'].includes(user.role)&&draft.status==='approved')return ['publish']
  return []
}
export function client(token,host=''){
  return async (path,body,method=body?'POST':'GET')=>{
    const headers={'Content-Type':'application/json'}
    if(token) headers.Authorization='Bearer '+token
    const response=await fetch(host+'/api/v1/admin'+path,{method,headers,body:JSON.stringify(body),cache:'no-store',redirect:'error'})
    const data=await response.json()
    if(!response.ok) throw Object.assign(Error(data.error||'Operace se nezdařila.'),{status:response.status})
    return data
  }
}
