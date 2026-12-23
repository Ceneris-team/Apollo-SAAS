// QA HT-12 R2 · CP-937 y CP-938: POST reintentar-video (roles, otra empresa, estados) y reintento completo de un MOV.
process.env.NODE_TLS_REJECT_UNAUTHORIZED='0';const {env,sec}=require('./qa_ht12_env.cjs');Object.assign(process.env,env)
const D='C:/Proyectos/APOLO/Apollo-SAAS/apps/api/dist',req=require('module').createRequire(D+'/main.js');req('reflect-metadata')
const {PrismaService}=req('./prisma/prisma.service.js'),{S3Almacen}=req('./materiales/s3.almacen.js'),{VideoHlsWorker}=req('./materiales/video-hls.worker.js'),{Client}=req('pg')
const B=('https://localhost:'+(process.env.HT12_BORDE||8612)),id=(g,n)=>`37000000-0000-4000-8${String(g).padStart(3,'0')}-`+String(n).padStart(12,'0');let fa=0,to=0;const ok=(cp,n,c,d='')=>{to++;if(!c)fa++;console.log(`${c?'PASA ':'FALLA'} CP-${cp} · ${n}${d!==''?' · '+d:''}`)}
const ses=async(u,e)=>{const r=await fetch(B+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json',origin:B},body:JSON.stringify({usuario:u,password:sec.usuario,subdominio:'qa-ht12-'+e})});return r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ')}
const post=async(k)=>{const r=await fetch(`${B}/api/capacitaciones/${id(4,2)}/materiales/${id(5,2)}/reintentar-video`,{method:'POST',headers:{origin:B,...(k?{cookie:k}:{})}});return{s:r.status,j:await r.json()}}
;(async()=>{const c=new Client({connectionString:sec.admin});await c.connect();const fila=async()=>(await c.query('select * from materiales_capacitacion where id=$1',[id(5,2)])).rows[0]
 const error=()=>c.query("update materiales_capacitacion set video_estado='ERROR',video_motivo='No se pudo convertir el video.',video_intentos=3,video_job_id=null,video_lease_hasta=null,transcripcion_estado='ERROR',transcripcion_motivo='No se pudo preparar el audio del video para transcribirlo.',transcripcion_audio_key=null where id=$1",[id(5,2)])
 const ad=await ses('admin.a','a'),adb=await ses('admin.b','b'),tr=await ses('trab.a','a');await error()
 for(const[n,k,e]of[['sin sesión',null,401],['trabajador',tr,403],['administrador de otra empresa',adb,404]]){const x=await post(k);ok(937,`${n}: ${e} y el video sigue en ERROR`,x.s===e&&(await fila()).video_estado==='ERROR',`${x.s} «${x.j.message}»`)}
 const x=await post(ad),f=await fila();ok(937,'administrador: el video vuelve a PENDIENTE con los intentos en 0',x.s===201&&f.video_estado==='PENDIENTE'&&f.video_intentos===0&&!f.video_motivo,`${x.s} ${f.video_estado}`)
 const y=await post(ad);ok(937,'segundo clic (ya no está en ERROR): 409',y.s===409,`${y.s} «${y.j.message}»`)
 await fetch('http://127.0.0.1:4612/__modo',{method:'POST',body:JSON.stringify({modo:'ffmpeg',s3Falla:0})})
 await c.query("update materiales_capacitacion set video_lease_hasta=now()+interval '1 hour' where id<>$1",[id(5,2)])
 const db=new PrismaService(),w=new VideoHlsWorker(db,new S3Almacen());for(let i=0;i<120;i++){await w.tick();if((await fila()).video_estado==='LISTO')break;await new Promise(r=>setTimeout(r,1000))}
 const g=await fila();ok(938,'tras «Reintentar video» el MOV queda LISTO',g.video_estado==='LISTO'&&!!g.transcripcion_audio_key,g.video_estado)
 const z=await post(ad),h=await fila();ok(984,'reintentar un video que ya está LISTO no lo vuelve a convertir',h.video_estado==='LISTO'&&h.video_job_id===g.video_job_id&&h.video_intentos===g.video_intentos,`${z.s} · ${h.video_estado}`)
 console.log(`  transcripción del MOV después del reintento: ${g.transcripcion_estado} «${g.transcripcion_motivo||''}»`)
 await c.query('update materiales_capacitacion set video_lease_hasta=null')
 console.log(`\n${to-fa} de ${to} comprobaciones pasan`);await c.end();await db.$disconnect();process.exit(0)})().catch(e=>{console.error(e);process.exit(1)})
