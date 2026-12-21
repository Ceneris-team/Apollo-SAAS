// QA HT-13 (APO-375) · Ronda 2: riesgos del arreglo de DEF-105 (contador de consultas fallidas y tope de 30 min) y espera de CP-606 medida en la base.
const {env,N,id,sec}=require('./qa_ht13_env.cjs');Object.assign(process.env,env)
const D='C:/Proyectos/APOLO/Apollo-SAAS/apps/api/dist',req=require('module').createRequire(D+'/main.js');req('reflect-metadata')
const {PrismaService}=req('./prisma/prisma.service.js'),{TranscripcionWorker}=req('./materiales/transcripcion.worker.js'),{Client}=req('pg')
const nube=async()=>(await fetch(N+'/__estado')).json(),modo=o=>fetch(N+'/__modo',{method:'POST',body:JSON.stringify(o)}),limpiar=()=>fetch(N+'/__limpiar')
let fa=0,to=0;const ok=(cp,n,c,d='')=>{to++;if(!c)fa++;console.log(`${c?'PASA ':'FALLA'} CP-${cp} · ${n}${d!==''?' · '+d:''}`)},dato=(...x)=>console.log('      ',...x)
const p=(t,a,b)=>({type:'pronunciation',start_time:String(a),end_time:String(b),alternatives:[{confidence:'0.99',content:t}]})
const BIEN={transcripts:[],items:[p('Hola',0.1,0.5),p('equipo',0.5,1)]}
;(async()=>{const c=new Client({connectionString:sec.admin});await c.connect();const db=new PrismaService(),tr=new TranscripcionWorker(db);tr.logger.error=()=>{};tr.logger.warn=()=>{}
 const M=id(5,1),fila=async()=>(await c.query(`select *,extract(epoch from transcripcion_lease_hasta-(now() at time zone 'utc'))::int espera from materiales_capacitacion where id=$1`,[M])).rows[0],libre=()=>c.query('update materiales_capacitacion set transcripcion_lease_hasta=null')
 const solo=async(o={})=>{await limpiar();await modo({resultado:BIEN,...o});await c.query(`update materiales_capacitacion set transcripcion_estado=case when id=$1 then 'PENDIENTE'::"EstadoTranscripcion" else 'NO_APLICA'::"EstadoTranscripcion" end,transcripcion_intentos=0,transcripcion_job_name=null,transcripcion_motivo=null,transcripcion=null,transcripcion_disponible=false,transcripcion_lease_hasta=null,transcripcion_lease_token=null,transcripcion_procesando_desde=null`,[M])}
 const tick=async()=>{await tr.tick();await libre()},V=f=>`${f.transcripcion_estado}, intentos ${f.transcripcion_intentos}, motivo ${f.transcripcion_motivo?'«'+f.transcripcion_motivo+'»':'(ninguno)'}`
 // CP-606 con la espera medida en UTC dentro de la base (la columna es timestamp sin zona desde 20261217155352)
 await solo({plan:['FAILED','COMPLETED']});await tick();await tr.tick();let f=await fila();ok(606,'tras el primer fallo vuelve a la cola con unos 30 s de espera',f.transcripcion_estado==='PENDIENTE'&&f.espera>15&&f.espera<=35,`${V(f)}, espera ${f.espera} s`)
 // Riesgo 1: fallos momentáneos aislados durante un trabajo largo, con consultas buenas entre ellos
 await solo({plan:['IN_PROGRESS']});await tick();for(let r=0;r<3;r++){await modo({falloConsulta:'ThrottlingException',falloConsultaVeces:1});await tick();for(let i=0;i<4;i++)await tick()}
 f=await fila();let e=await nube();ok(609,'trabajo largo en curso: 3 fallos momentáneos aislados (con consultas buenas entre ellos) no lo dan por fallido',f.transcripcion_estado==='PROCESANDO',`${V(f)}; trabajos iniciados ${e.inicios.length}; estado en AWS ${Object.values(e.trabajos)[0]?.estado}`)
 // Riesgo 1b: primer intento, un fallo momentáneo y luego responde: debe terminar LISTO
 await solo({plan:['COMPLETED']});await modo({falloConsulta:'ThrottlingException',falloConsultaVeces:0});await tick();await modo({falloConsulta:'ThrottlingException',falloConsultaVeces:1});for(let i=0;i<6;i++)await tick();f=await fila();ok(609,'un fallo momentáneo de consulta y luego responde: termina LISTO',f.transcripcion_estado==='LISTO',V(f))
 // Riesgo 2: tope de 30 min en PROCESANDO
 await solo({plan:['IN_PROGRESS']});await tick();await c.query(`update materiales_capacitacion set transcripcion_procesando_desde=now()-interval '29 minutes' where id=$1`,[M]);await tick();f=await fila();ok(609,'a los 29 min en curso sigue PROCESANDO',f.transcripcion_estado==='PROCESANDO',V(f))
 await c.query(`update materiales_capacitacion set transcripcion_procesando_desde=now()-interval '31 minutes' where id=$1`,[M]);const q0=(await nube()).inicios.length;await tick();f=await fila();e=await nube()
 ok(609,'a los 31 min en curso queda en ERROR con motivo',f.transcripcion_estado==='ERROR'&&!!f.transcripcion_motivo,V(f));dato(`CP-609 dato · tope de 30 min: intentos usados ${f.transcripcion_intentos} de 3; trabajos nuevos enviados ${e.inicios.length-q0}; el trabajo sigue en AWS como ${Object.values(e.trabajos)[0]?.estado}`)
 console.log(`\n${to-fa} de ${to} comprobaciones pasan`);await c.end();await db.$disconnect();process.exit(0)})().catch(e=>{console.error(e);process.exit(1)})
