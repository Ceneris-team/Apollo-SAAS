// QA HU-73 (APO-639) · utilidades: entornos, sesión, peticiones y SQL. Cada bloque usa su copia de apollo_qa_base.
const fs=require('fs'),path=require('path'),R=path.resolve(__dirname,'../../../..'),T=R+'/qa/apollo/_local/hu73-r2/out',EV=R+'/qa/apollo/03_Evidencias/HU73/'+(process.env.QA_RONDA||'R2-5190953c')
const req=require('module').createRequire(R+'/apps/api/package.json'),{Client}=req('pg')
const PUERTOS={api:3373,ui:3374,vol:3378,fallo:3376,var:3379,var2:3377,frases:3375},K=process.env.QA_K||'api',API=`http://127.0.0.1:${PUERTOS[K]}/api`
const b=()=>JSON.parse(fs.readFileSync(`${R}/qa/apollo/_local/base/hu73r2_${K}.json`))
const EMP={A:'minera-demo',B:'qa-empresa-b'},cookies={}
const ses=(u,sub=/\.b$/.test(u)?EMP.B:EMP.A)=>cookies[u]??=(async()=>{const r=await fetch(API+'/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...(u!=='super.qa'&&{subdominio:sub}),usuario:u,password:b().clave})});if(!r.ok)throw Error('login '+u+' '+r.status+' '+await r.text());return r.headers.getSetCookie().find(c=>c.startsWith('apollo_access=')).split(';')[0]})()
async function pedir(u,m,ruta,j){const form=j instanceof FormData,r=await fetch(API+ruta,{method:m,headers:{...(u&&{cookie:await ses(u)}),...(j!==undefined&&!form&&{'content-type':'application/json'})},body:form?j:j!==undefined?JSON.stringify(j):undefined}),t=Buffer.from(await r.arrayBuffer());let c;try{c=JSON.parse(t)}catch{c=t.toString('latin1').slice(0,200)}return{status:r.status,cuerpo:c,buf:t}}
let con;async function sql(q,v){if(!con){con=new Client({connectionString:b().admin});await con.connect()}return(await con.query(q,v)).rows}
const cerrar=async()=>{await con?.end();con=null}
/** Consulta con el rol restringido de la API y el contexto RLS de una empresa o de plataforma. */
async function comoApi(empresa,plataforma,q,v){const c=new Client({connectionString:b().run});await c.connect();try{await c.query('begin');await c.query("select set_config('app.empresa_id',$1,true),set_config('app.is_platform',$2,true)",[empresa??'',String(plataforma)]);const r=await c.query(q,v);await c.query('commit');return r}catch(e){await c.query('rollback');throw e}finally{await c.end()}}
const bit=async(u,q={})=>{const r=await pedir(u,'GET','/bitacora?'+new URLSearchParams({tamano:'100',...q}));return r}
const ev=async(u,q)=>{const r=await bit(u,q);if(r.status!==200)throw Error(r.status+JSON.stringify(r.cuerpo));return r.cuerpo.items}
const ruc=()=>{const d='20'+String(Math.floor(1e7+Math.random()*8.9e7)).padStart(8,'0'),s=[5,4,3,2,7,6,5,4,3,2].reduce((a,p,i)=>a+p*+d[i],0),x=11-s%11;return d+(x===10?0:x===11?1:x)}
const dni=()=>String(Math.floor(1e7+Math.random()*8.9e7))
const id=n=>'73730000-0000-4000-8000-'+String(n).padStart(12,'0')
/** Referencias del envío de identidad tal como las devuelve la bandeja. */
async function abrirFoto(u,usuarioId,foto){const[e]=await sql("select version,to_char(enviado_en,'YYYY-MM-DD\"T\"HH24:MI:SS.MS\"Z\"') f from envios_identidad where usuario_id=$1 order by enviado_en desc limit 1",[usuarioId]),q=new URLSearchParams({version:e.version,enviadoEn:e.f}),l=await pedir(u,'GET',`/verificaciones-identidad/${usuarioId}/fotos/${foto}/enlace?${q}`);if(l.status!==200)return l;return pedir(u,'GET',l.cuerpo.url.replace('/api',''))}
module.exports={R,T,EV,K,API,PUERTOS,EMP,b,ses,pedir,sql,cerrar,comoApi,bit,ev,ruc,dni,id,abrirFoto,req}
