// QA HU-62 · utilidades: sesión, envío de identidad con fotos ficticias, cierre real de cursos y base.
const path=require('path'),req=require('module').createRequire(path.resolve(__dirname,'../../../apps/api/package.json'))
const sharp=req('sharp'),{Client}=req('pg'),sec=require('../_local/hu62/secretos.json'),API=process.env.API??'http://localhost:3162/api'
const id=n=>'62620000-0000-4000-8000-'+String(n).padStart(12,'0')
const num=u=>u[0]==='t'?200+ +u.slice(1):300+ +u.slice(1), sub=u=>/^b\d|\.b$/.test(u)?'qa-hu62-b':'qa-hu62-a'
const real=u=>/^[tb]\d+$/.test(u)?u[0]+u.slice(1).padStart(3,'0'):u
const cookies={}; const ses=u=>cookies[u]??=(async()=>{const r=await fetch(API+'/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({subdominio:sub(u),usuario:real(u),password:sec.usuario})}); if(!r.ok) throw new Error(`login ${u}: ${r.status} ${await r.text()}`); return r.headers.getSetCookie().find(c=>c.startsWith('apollo_access=')).split(';')[0]})()
async function pedir(u,metodo,ruta,json){const form=json instanceof FormData; const r=await fetch(API+ruta,{method:metodo,headers:{...(u&&{cookie:await ses(u)}),...(json!==undefined&&!form&&{'content-type':'application/json'})},body:form?json:json!==undefined?JSON.stringify(json):undefined}); const buf=Buffer.from(await r.arrayBuffer()); let c; try{c=JSON.parse(buf.toString())}catch{c=buf.toString('latin1')} return {status:r.status,cuerpo:c,buf}}
async function sql(q,v){const c=new Client({connectionString:sec.admin});await c.connect();try{return (await c.query(q,v)).rows}finally{await c.end()}}
const dibujo=(t,c)=>sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="856" height="540"><rect width="856" height="540" fill="${c}"/><text x="428" y="280" font-size="56" font-family="Arial" text-anchor="middle" fill="#123">${t}</text></svg>`)).jpeg().toBuffer()
async function enviar(u){ const a=await pedir(u,'GET','/perfil/consentimiento-biometrico'); if(!a.cuerpo.aceptadoEn) await pedir(u,'PUT','/perfil/consentimiento-biometrico',{acepto:true,version:a.cuerpo.version})
  const f=new FormData(); for(const [c,k] of [['anverso','#cfe3ff'],['reverso','#d7f5d0'],['selfie','#ffe2c4']]) f.append(c,new Blob([await dibujo(c.toUpperCase()+' FICTICIO',k)],{type:'image/jpeg'}),c+'.jpg')
  const r=await pedir(u,'POST','/perfil/identidad',f); if(r.status!==201) throw new Error('envío '+u+': '+r.status+JSON.stringify(r.cuerpo)); return {version:a.cuerpo.version,enviadoEn:r.cuerpo.envio.enviadoEn} }
const decidir=(rev,u,ref,d={estado:'APROBADA'})=>pedir(rev,'POST',`/verificaciones-identidad/${id(num(u))}/decision`,{...ref,...d})
const rechazar=(rev,u,ref)=>decidir(rev,u,ref,{estado:'RECHAZADA',motivoRechazo:'Foto borrosa'})
// Cierra el curso por la API con `buenas` de 5 respuestas correctas, igual que la pantalla.
async function finalizar(u,curso,buenas=5){ const [c]=await sql('select version_capsulas vc,version_preguntas vp from capacitaciones where id=$1',[id(curso)]); const ps=await sql('select id from preguntas where capacitacion_id=$1 order by orden',[id(curso)]); const [av]=await sql('select reiniciado_en r from avances_capacitacion where usuario_id=$1 and capacitacion_id=$2',[id(num(u)),id(curso)])
  return pedir(u,'POST',`/mis-capacitaciones/${id(curso)}/finalizar`,{version:`${c.vc}:${c.vp}`,...(av?.r&&{intento:(await pedir(u,'GET',`/mis-capacitaciones/${id(curso)}/capsulas`)).cuerpo.intento??new Date(av.r).toISOString()}),secciones:[id(curso+100)],respuestas:Object.fromEntries(ps.map((p,i)=>[p.id,[i<buenas?'v':'f']]))}) }
const certs=u=>sql('select * from certificados where usuario_id=$1 order by emitido_en',[id(num(u))])
const avance=async(u,c)=>(await sql('select mejor_nota nota,aprobado_en::text aprobado,certificado_codigo codigo,intentos_usados intentos from avances_capacitacion where usuario_id=$1 and capacitacion_id=$2',[id(num(u)),id(c)]))[0]
const mio=async(u,c)=>(await pedir(u,'GET','/mis-capacitaciones')).cuerpo.capacitaciones.find(x=>x.id===id(c))
module.exports={real,id,num,ses,pedir,sql,dibujo,enviar,decidir,rechazar,finalizar,certs,avance,mio,sec}
