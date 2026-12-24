// QA HU-27 R2 · utilidades: copia apollo_qa_hu27_r2, API 3127 (IA simulada), 3128 (sin IA), 3129 (sin modelo de escenario)
const fs=require('fs'),path=require('path'),crypto=require('crypto'),R='C:/Proyectos/APOLO/Apollo-SAAS'
const sec=require(R+'/qa/apollo/_local/base/hu27_r2.json'),req=require('module').createRequire(R+'/apps/api/package.json')
const id=n=>'27270000-0000-4000-8000-'+String(n).padStart(12,'0'),A=id(1),B=id(2)
const U={admin:id(101),sup:id(102),sup2:id(103),trab:id(104),adminb:id(105),superadmin:id(106)},SUB={adminb:'qa-hu27-b',superadmin:null}
const sub=k=>k in SUB?SUB[k]:'qa-hu27-a',EV=R+'/qa/apollo/03_Evidencias/HU27/R2-8b0fca7'
const pool=new (req('pg').Pool)({connectionString:sec.admin,max:4,allowExitOnIdle:true}),sql=async(q,p)=>(await pool.query(q,p)).rows
const API=p=>`http://127.0.0.1:${p||3127}/api`
async function sesion(k){const r=await fetch(API()+'/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({usuario:'hu27.'+k,password:sec.clave,...(sub(k)?{subdominio:sub(k)}:{})})});if(r.status!==200)throw Error('login '+k+' '+r.status+' '+await r.text());return r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ')}
const cache={},ck=k=>cache[k]??=sesion(k)
async function pide(k,m,u,b,puerto){const r=await fetch(API(puerto)+u,{method:m,headers:{...(b===undefined?{}:{'content-type':'application/json'}),...(k?{cookie:await ck(k)}:{})},body:b===undefined?undefined:JSON.stringify(b)});const t=await r.text();let j;try{j=JSON.parse(t)}catch{j=t}return{s:r.status,j,m:String(j?.message??'')}}
async function curso(autor='sup',emp=A,estado='DRAFT'){const c=crypto.randomUUID();await sql(`insert into capacitaciones(id,empresa_id,creado_por_id,titulo,descripcion,categoria,duracion_minutos,intentos,estado) values($1,$2,$3,'QA HU27 Riesgo eléctrico','Trabajo seguro con energía','Seguridad',30,3,$4::"EstadoCapacitacion")`,[c,emp,U[autor],estado]);return c}
async function nuevo(autor='sup',emp=A){const c=await curso(autor,emp),p=crypto.randomUUID();await sql(`insert into capsulas(id,empresa_id,capacitacion_id,creado_por_id,tipo,titulo,orden,contenido,actualizado_en) values($1,$2,$3,$4,'JUEGO','Escenario de decisión',1,'{}',now())`,[p,emp,c,U[autor]]);return{c,p,u:`/capacitaciones/${c}/capsulas/${p}/juego`}}
const generar=(k,d,tema,puerto)=>pide(k,'POST',d.u+'/generar-escenario',{tema},puerto)
const revs=async d=>sql('select id,estado::text,contenido from juegos_revisiones where capsula_id=$1',[d.p])
const llamadas=t=>fs.readFileSync(__dirname+'/peticiones.jsonl','utf8').split('\n').filter(Boolean).map(JSON.parse).filter(x=>x.tema===t)
async function publicar(d){await sql(`update juegos_revisiones set estado='PUBLISHED',publicado_en=now(),publicado_por_id=$2 where capsula_id=$1`,[d.p,U.admin]);await sql(`update capacitaciones set estado='PUBLISHED' where id=$1`,[d.c]);await sql('insert into asignaciones_trabajador(empresa_id,capacitacion_id,usuario_id) values($1,$2,$3)',[A,d.c,U.trab])}
module.exports={R,sec,req,id,A,B,U,sub,EV,sql,pide,curso,nuevo,generar,revs,llamadas,publicar,ck}
