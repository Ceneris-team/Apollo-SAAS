const sec=require('../_local/hu57/secretos.json'),s3=require('./qa_hu57_s3.cjs'),fs=require('fs')
const {Client}=require('module').createRequire('C:/Proyectos/APOLO/Apollo-SAAS/apps/api/package.json')('pg')
const id=(g,n)=>`57570000-0000-4000-8${String(g).padStart(3,'0')}-`+String(n).padStart(12,'0')
const base=()=>`http://127.0.0.1:${process.env.HU57_P||3157}/api`
const sub={a:'qa-hu57-a',b:'qa-hu57-b',c:'qa-hu57-c'}
let cli; const sql=async(q,p)=>{if(!cli){cli=new Client({connectionString:sec.admin});await cli.connect()}return (await cli.query(q,p)).rows}
const fin=async()=>{if(cli)await cli.end()}
async function sesion(usuario,e='a'){const r=await fetch(base()+'/auth/login',{method:'POST',headers:{'content-type':'application/json',origin:'http://localhost:5257'},body:JSON.stringify({usuario,password:sec.usuario,...(e?{subdominio:sub[e]}:{})})});if(!r.ok)throw Error(`login ${usuario} ${r.status} ${await r.text()}`);return r.headers.getSetCookie().map(c=>c.split(';')[0]).filter(c=>!c.endsWith('=')).join('; ')}
async function pedir(cookie,m,ruta,cuerpo,cab={}){const form=cuerpo instanceof FormData;const r=await fetch(base()+ruta,{method:m,headers:{...(cookie?{cookie}:{}),origin:'http://localhost:5257',...(cuerpo!==undefined&&!form?{'content-type':'application/json'}:{}),...cab},body:cuerpo===undefined?undefined:form?cuerpo:JSON.stringify(cuerpo)});const b=Buffer.from(await r.arrayBuffer());let j;try{j=JSON.parse(b)}catch{j=b};return{s:r.status,j,b,h:r.headers}}
/** Cierra el curso contestando `buenas` preguntas bien. */
async function finalizar(cookie,curso,buenas,usuario){const [c]=await sql('select version_capsulas vc,version_preguntas vp from capacitaciones where id=$1',[id(4,curso)]);const ps=await sql('select id from preguntas where capacitacion_id=$1 order by orden',[id(4,curso)]);const [av]=usuario?await sql('select reiniciado_en r from avances_capacitacion where usuario_id=$1 and capacitacion_id=$2',[id(3,usuario),id(4,curso)]):[];
 return pedir(cookie,'POST',`/mis-capacitaciones/${id(4,curso)}/finalizar`,{version:`${c.vc}:${c.vp}`,...(av?.r?{intento:new Date(av.r).toISOString()}:{}),secciones:[id(5,curso)],respuestas:Object.fromEntries(ps.map((p,i)=>[p.id,[i<buenas?'v':'f']]))})}
async function esperarPdf(codigo,maxMs=70000){const t=Date.now();for(;;){const [c]=await sql('select *,extract(epoch from pdf_generado_en-emitido_en) seg from certificados where codigo=$1',[codigo]);if(c.estado_pdf!=='PENDIENTE'||Date.now()-t>maxMs)return c;await new Promise(r=>setTimeout(r,300))}}
let fallos=0;const res=[];const ok=(cp,n,c,d='')=>{if(!c)fallos++;const l=`${c?'PASA ':'FALLA'} CP-${cp} · ${n}${d!==''?' · '+d:''}`;res.push(l);console.log(l)}
module.exports={id,sql,fin,sesion,pedir,finalizar,esperarPdf,ok,s3,fs,sec,resumen:()=>console.log(`\n${res.length-fallos} de ${res.length} comprobaciones pasan`)}
