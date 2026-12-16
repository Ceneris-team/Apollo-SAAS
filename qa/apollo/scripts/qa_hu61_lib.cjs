// QA HU-61 · utilidades: sesión, envíos con fotos ficticias y base.
const path=require('path')
const req=require('module').createRequire(path.resolve(__dirname,'../../../apps/api/package.json'))
const sharp=req('sharp'),{Client}=req('pg'),sec=require('../_local/hu61/secretos.json')
const API=process.env.API??'http://localhost:3161/api', R='/verificaciones-identidad'
const id=n=>'61610000-0000-4000-8000-'+String(n).padStart(12,'0')
async function login(usuario,subdominio='qa-hu61-a'){
  const r=await fetch(API+'/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...(subdominio&&{subdominio}),usuario,password:sec.usuario})})
  if(!r.ok) throw new Error(`login ${usuario}: ${r.status} ${await r.text()}`)
  return r.headers.getSetCookie().find(c=>c.startsWith('apollo_access=')).split(';')[0]
}
const cookies={}; const ses=async(u,s)=>cookies[u]??=await login(u,s)
async function pedir(metodo,ruta,{cookie,json,form}={}){
  const r=await fetch(API+ruta,{method:metodo,headers:{...(cookie&&{cookie}),...(json!==undefined&&{'content-type':'application/json'})},body:form??(json!==undefined?JSON.stringify(json):undefined)})
  const buf=Buffer.from(await r.arrayBuffer()); let cuerpo; try{cuerpo=JSON.parse(buf.toString())}catch{cuerpo=buf.toString()}
  return {status:r.status,cuerpo,buf,headers:r.headers}
}
const dibujo=(t,c)=>sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="856" height="540"><rect width="856" height="540" fill="${c}"/><text x="428" y="280" font-size="56" font-family="Arial" text-anchor="middle" fill="#123">${t}</text></svg>`)).jpeg().toBuffer()
async function sql(q,v){const c=new Client({connectionString:sec.admin});await c.connect();try{return (await c.query(q,v)).rows}finally{await c.end()}}
async function enviar(u,sub='qa-hu61-a',marca=''){ // recorrido real del trabajador (HU-60)
  const cookie=await ses(u,sub); const a=await pedir('GET','/perfil/consentimiento-biometrico',{cookie})
  if(!a.cuerpo.aceptadoEn) await pedir('PUT','/perfil/consentimiento-biometrico',{cookie,json:{acepto:true,version:a.cuerpo.version}})
  const f=new FormData(); for(const [c,t,k] of [['anverso','ANVERSO','#cfe3ff'],['reverso','REVERSO','#d7f5d0'],['selfie','SELFIE','#ffe2c4']]) f.append(c,new Blob([await dibujo(`${t} FICTICIO ${marca}`,k)],{type:'image/jpeg'}),c+'.jpg')
  const r=await pedir('POST','/perfil/identidad',{cookie,form:f}); if(r.status!==201) throw new Error('envío '+u+': '+r.status+JSON.stringify(r.cuerpo))
  return {version:a.cuerpo.version,enviadoEn:r.cuerpo.envio.enviadoEn}
}
const borrar=u=>sql('delete from consentimientos_biometricos where usuario_id=(select id from usuarios where usuario=$1)',[u])
const nuevo=async(u,sub,m)=>{await borrar(u);return enviar(u,sub,m)}
const decidir=(cookie,n,ref,d)=>pedir('POST',`${R}/${id(n)}/decision`,{cookie,json:{...ref,...d}})
const listar=(cookie,q={})=>pedir('GET',R+'?'+new URLSearchParams(q),{cookie})
const detalle=(cookie,n,ref,ext='')=>pedir('GET',`${R}/${id(n)}${ext}?`+new URLSearchParams(ref),{cookie})
module.exports={pg:{Client},req_sharp:b=>sharp(b).metadata(),R,id,login,ses,pedir,sql,enviar,borrar,nuevo,decidir,listar,detalle,dibujo,sec}
