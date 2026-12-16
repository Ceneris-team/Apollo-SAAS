// QA HT-24 · utilidades: sesión, envío de fotos ficticias, base y bucket.
const path=require('path'),req=require('module').createRequire(path.resolve(__dirname,'../../../apps/api/package.json'))
const sharp=req('sharp'),{Client}=req('pg'),S3=req('@aws-sdk/client-s3'),sec=require('../_local/ht24/secretos.json')
const API=process.env.API??'http://localhost:3124/api',R='/verificaciones-identidad',B='ht24-identidad',id=n=>'42700000-0000-4000-8000-'+String(n).padStart(12,'0')
const s3=new S3.S3Client({region:'us-east-1',endpoint:'http://s3.localhost.localstack.cloud:4624',credentials:{accessKeyId:sec.ak,secretAccessKey:sec.sk}})
async function login(usuario,subdominio='qa-ht24-a',api=API){const r=await fetch(api+'/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...(subdominio&&{subdominio}),usuario,password:sec.usuario})});if(!r.ok)throw new Error(`login ${usuario}: ${r.status} ${await r.text()}`);return r.headers.getSetCookie().find(c=>c.includes('apollo_access=')).split(';')[0]}
const cookies={},ses=async(u,s)=>cookies[u]??=await login(u,s)
async function pedir(metodo,ruta,{cookie,json,form,api=API}={}){const r=await fetch(api+ruta,{method:metodo,headers:{...(cookie&&{cookie}),...(json!==undefined&&{'content-type':'application/json'})},body:form??(json!==undefined?JSON.stringify(json):undefined)});const buf=Buffer.from(await r.arrayBuffer());let cuerpo;try{cuerpo=JSON.parse(buf.toString())}catch{cuerpo=null}return{status:r.status,cuerpo,buf,headers:r.headers}}
const abrir=(cookie,url)=>pedir('GET',url.replace(/^\/api/,''),{cookie})
const dibujo=(t,c)=>sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="856" height="540"><rect width="856" height="540" fill="${c}"/><text x="428" y="280" font-size="56" font-family="Arial" text-anchor="middle" fill="#123">${t}</text></svg>`)).jpeg().toBuffer()
async function sql(q,v){const c=new Client({connectionString:sec.admin});await c.connect();try{return(await c.query(q,v)).rows}finally{await c.end()}}
async function comoApi(empresa,q,v){const c=new Client({connectionString:sec.run});await c.connect();try{await c.query('begin');await c.query("select set_config('app.empresa_id',$1,true)",[empresa]);const r=await c.query(q,v);await c.query('commit');return r}finally{await c.end()}}
async function formulario(marca=''){const f=new FormData();for(const [c,t,k] of [['anverso','ANVERSO','#cfe3ff'],['reverso','REVERSO','#d7f5d0'],['selfie','SELFIE','#ffe2c4']])f.append(c,new Blob([await dibujo(`${t} FICTICIO ${marca}`,k)],{type:'image/jpeg'}),c+'.jpg');return f}
async function consentir(cookie,api=API){const a=await pedir('GET','/perfil/consentimiento-biometrico',{cookie,api});if(!a.cuerpo.aceptadoEn)await pedir('PUT','/perfil/consentimiento-biometrico',{cookie,api,json:{acepto:true,version:a.cuerpo.version}});return a.cuerpo.version}
async function subir(u,marca,api=API){const cookie=api===API?await ses(u):await login(u,undefined,api);const version=await consentir(cookie,api);const r=await pedir('POST','/perfil/identidad',{cookie,api,form:await formulario(marca)});return{...r,ref:{version,enviadoEn:r.cuerpo?.envio?.enviadoEn}}}
async function enviar(u,marca){const r=await subir(u,marca);if(r.status!==201)throw new Error('envío '+u+': '+r.status+JSON.stringify(r.cuerpo));return r.ref}
async function objetos(n){const r=await s3.send(new S3.ListObjectsV2Command({Bucket:B,Prefix:n?`empresas/${id(1)}/identidad/${id(n)}/`:undefined}));return(r.Contents??[]).map(o=>o.Key).sort()}
async function limpiar(n){for(const Key of await objetos(n))await s3.send(new S3.DeleteObjectCommand({Bucket:B,Key}));await sql('delete from consentimientos_biometricos where usuario_id=$1',[id(n)]);await sql('delete from accesos_fotos_identidad where usuario_id=$1',[id(n)])}
const enlace=(cookie,n,ref,foto='selfie')=>pedir('GET',`${R}/${id(n)}/fotos/${foto}/enlace?`+new URLSearchParams(ref),{cookie})
const accesos=n=>sql('select * from accesos_fotos_identidad where usuario_id=$1 order by consultado_en',[id(n)])
const envio=async n=>(await sql('select * from envios_identidad where usuario_id=$1',[id(n)]))[0]
const rechazar=(cookie,n,ref)=>pedir('POST',`${R}/${id(n)}/decision`,{cookie,json:{...ref,estado:'RECHAZADA',motivoRechazo:'Foto de prueba borrosa.'}})
const proxy=async(ruta,b)=>(await fetch('http://127.0.0.1:4625/__qa/'+ruta,{method:'POST',body:b&&JSON.stringify(b)})).json()
module.exports={API,R,B,id,S3,s3,sec,login,ses,pedir,abrir,dibujo,sharp,sql,comoApi,subir,enviar,objetos,limpiar,enlace,accesos,envio,rechazar,proxy}
