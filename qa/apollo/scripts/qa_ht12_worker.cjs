// QA HT-12 · CA1: workers compilados de la app (carga, HLS y transcripción) sobre PostgreSQL con rol sin BYPASSRLS y la nube simulada.
const {env,L}=require('./qa_ht12_env.cjs'),fs=require('fs'),{execFileSync}=require('child_process');Object.assign(process.env,env)
const D='C:/Proyectos/APOLO/Apollo-SAAS/apps/api/dist',req=require('module').createRequire(D+'/main.js');req('reflect-metadata')
const {PrismaService}=req('./prisma/prisma.service.js'),{S3Almacen}=req('./materiales/s3.almacen.js'),{MaterialesWorker}=req('./materiales/materiales.worker.js'),{VideoHlsWorker}=req('./materiales/video-hls.worker.js'),{TranscripcionWorker}=req('./materiales/transcripcion.worker.js'),{Client}=req('pg')
const N='http://127.0.0.1:4612',id=(g,n)=>`37000000-0000-4000-8${String(g).padStart(3,'0')}-`+String(n).padStart(12,'0'),V=L+'/s3/ht12-video/'
const nube=async()=>(await fetch(N+'/__estado')).json(),modo=o=>fetch(N+'/__modo',{method:'POST',body:JSON.stringify(o)}),limpiar=()=>fetch(N+'/__limpiar')
let fallos=0,tot=0;const ok=(cp,n,c,d='')=>{tot++;if(!c)fallos++;console.log(`${c?'PASA ':'FALLA'} CP-${cp} · ${n}${d!==''?' · '+d:''}`)}
// el video vertical debe salir de pie: columnas negras a los lados del cuadro
const franjas=f=>{const b=execFileSync('ffmpeg',['-v','error','-i',f,'-frames:v','1','-vf','crop=iw/5:ih:0:0,scale=1:1,format=gray','-f','rawvideo','-']);return b[0]<24}
const probe=(f)=>JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',f]))
;(async()=>{const c=new Client({connectionString:require('./qa_ht12_env.cjs').sec.admin});await c.connect();const db=new PrismaService(),al=new S3Almacen(),mat=new MaterialesWorker(db,al),hls=new VideoHlsWorker(db,al),tr=new TranscripcionWorker(db,al)
 for(const w of[mat,hls,tr])w.logger&&(w.logger.error=()=>{})
 const fila=async n=>(await c.query('select * from materiales_capacitacion where id=$1',[id(5,n)])).rows[0]
 const libre=()=>c.query('update materiales_capacitacion set video_lease_hasta=null,transcripcion_lease_hasta=null')
 const solo=(n,x='')=>c.query(`update materiales_capacitacion set video_estado=case when id=$1 then 'PENDIENTE'::"EstadoVideo" else 'NO_APLICA'::"EstadoVideo" end,video_intentos=0,video_job_id=null,video_motivo=null,video_procesando_desde=null,video_manifest_key=null,video_thumbnail_key=null,video_lease_hasta=null,video_lease_token=null${x}`,[id(5,n)])
 await limpiar();await modo({modo:'ffmpeg',s3Falla:0})
 for(let i=0;i<7;i++)await mat.tick()
 const v=await Promise.all([1,2,3,4,5,6,7].map(fila));ok(581,'los 7 videos pasan la verificación y quedan PENDIENTE de conversión',v.every(m=>m.estado==='LISTO'&&m.video_estado==='PENDIENTE'),v.map(m=>m.nombre+':'+m.video_estado).join(' '))
 for(let i=0;i<7;i++)await hls.tick()
 ok(581,'al enviar el trabajo pasan a PROCESANDO con su identificador',(await Promise.all([1,2,3,4,5,6,7].map(fila))).every(m=>m.video_estado==='PROCESANDO'&&m.video_job_id&&m.video_intentos===1))
 const t0=Date.now();for(;;){const e=await nube();if(Object.values(e.jobs).every(j=>j.status!=='PROGRESSING')||Date.now()-t0>540000){console.log('  (ffmpeg terminó:',Object.values(e.jobs).map(j=>j.status+(j.error||'')).join(' '),')');break}await hls.tick();await new Promise(r=>setTimeout(r,1000))}
 for(let i=0;i<9;i++)await hls.tick()
 const l=await Promise.all([1,2,3,4,5,6,7].map(fila));ok(581,'al terminar quedan LISTO con playlist y miniatura guardadas',l.every(m=>m.video_estado==='LISTO'&&m.video_manifest_key&&m.video_thumbnail_key),l[0].video_manifest_key)
 const e=await nube(),job=n=>Object.values(e.jobs).find(j=>j.meta.materialId===id(5,n)),g=(n,t)=>job(n).settings.outputGroups.filter(x=>x.outputGroupSettings.type===t)
 const h=g(1,'HLS_GROUP_SETTINGS')[0];ok(579,'el trabajo del MP4 pide 3 calidades H.264/AAC',h.outputs.length===3,h.outputs.map(o=>`${o.videoDescription.width}x${o.videoDescription.height}@${o.videoDescription.codecSettings.h264Settings.bitrate/1000}k`).join(' · '))
 const man=fs.readFileSync(V+l[0].video_manifest_key,'utf8');ok(579,'la playlist maestra publicada lista 3 variantes',(man.match(/STREAM-INF/g)||[]).length===3)
 const j=probe(V+l[0].video_thumbnail_key).streams[0];ok(579,'hay una miniatura JPG',j.codec_name==='mjpeg',`${j.width}x${j.height}`)
 ok(580,'el MOV con audio pide además el WAV mono de 16 kHz',g(2,'FILE_GROUP_SETTINGS').length===2);const w=probe(V+l[1].transcripcion_audio_key).streams[0];ok(580,'el WAV queda publicado donde lo guarda la base',w.sample_rate==='16000'&&w.channels===1,`${w.codec_name} ${w.sample_rate} Hz ${w.channels} canal`)
 ok(580,'MOV y MP4 sin audio: sin pistas de audio ni WAV, transcripción NO_APLICA',[3,4].every(n=>g(n,'FILE_GROUP_SETTINGS').length===1&&!JSON.stringify(job(n).settings).includes('audioDescriptions')&&l[n-1].transcripcion_estado==='NO_APLICA'))
 ok(580,'MP4 con audio: no se genera WAV',g(1,'FILE_GROUP_SETTINGS').length===1)
 const o5=g(5,'HLS_GROUP_SETTINGS')[0].outputs;ok(587,'video de 640x360: 3 calidades sin agrandar la imagen',o5.length===3&&o5.every(o=>o.videoDescription.width<=640),o5.map(o=>`${o.videoDescription.width}x${o.videoDescription.height}@${o.videoDescription.codecSettings.h264Settings.bitrate/1000}k`).join(' · '))
 // vertical
 const orig=probe(L+'/videos/iphone.mov').streams.find(s=>s.codec_type==='video'),rot=orig.side_data_list?.find(s=>'rotation'in s)?.rotation;const sal=g(6,'HLS_GROUP_SETTINGS')[0].outputs.map(o=>`${o.videoDescription.width}x${o.videoDescription.height}`)
 console.log(`  MOV vertical: archivo ${orig.width}x${orig.height} con giro ${rot}°; metadatos guardados ${l[5].metadatos.ancho}x${l[5].metadatos.alto}; videoSelector enviado: ${JSON.stringify(job(6).settings.inputs[0].videoSelector)}`)
 ok(586,'el video vertical de iPhone (1080x1920 al verlo) conserva su orientación',job(6).settings.inputs[0].videoSelector?.rotate==='AUTO'&&franjas(V+l[5].video_manifest_key.replace('index.m3u8','index_1080p_00000.ts'))&&(t=>t.height>t.width)(probe(V+l[5].video_thumbnail_key).streams[0]),'video de pie con franjas laterales (salidas '+sal.join(' ')+') y miniatura vertical')
 // transcripción
 const trans=async()=>{await c.query("update materiales_capacitacion set transcripcion_estado='PENDIENTE',transcripcion_intentos=0,transcripcion_job_name=null,transcripcion_motivo=null,transcripcion_lease_hasta=null where transcripcion_estado<>'NO_APLICA'");for(let i=0;i<60;i++){await tr.tick();await libre()}return Object.values((await nube()).transcribe)}
 await modo({trInexistente:'NotFoundException'});const tt=await trans(),tm=tt.find(x=>x.Media.MediaFileUri.endsWith('.wav')&&x.Media.MediaFileUri.includes(id(5,2)));ok(588,'el MOV se envía a transcribir con su WAV',tm?.MediaFormat==='wav',tm?.Media.MediaFileUri.replace(/.*media/,'media'));ok(588,'los videos sin audio no se envían',!tt.some(x=>[3,4].some(n=>JSON.stringify(x).includes(id(5,n)))))
 await limpiar();await modo({trInexistente:'BadRequestException'});const t2=await trans(),f2=await fila(2);ok(588,'(HT-13) si Transcribe responde BadRequestException al consultar un trabajo aún no creado, igual se inicia',t2.length>0,`trabajos iniciados ${t2.length}; ${f2.transcripcion_estado} «${f2.transcripcion_motivo}»`);await modo({trInexistente:'NotFoundException'})
 fs.writeFileSync(L+'/trabajo_mp4.json',JSON.stringify(job(1).settings,null,1))
 /* estado bueno */ const guard=(await c.query('select * from materiales_capacitacion order by id')).rows
 // reintentos
 const correr=async(n,m,x)=>{await limpiar();await modo({modo:m,s3Falla:0,...x});await solo(n);for(let i=0;i<14;i++){await hls.tick();await libre()}const f=await fila(n),q=(await nube()).orden.length;return{f,q}}
 let r=await correr(2,'falla');ok(582,'MediaConvert termina en ERROR: 3 trabajos y estado ERROR con motivo',r.q===3&&r.f.video_estado==='ERROR'&&!!r.f.video_motivo,`${r.q} trabajos · «${r.f.video_motivo}»`);ok(582,'y la transcripción del MOV queda en ERROR con motivo',r.f.transcripcion_estado==='ERROR',`«${r.f.transcripcion_motivo}»`)
 r=await correr(1,'rechaza');ok(582,'MediaConvert rechaza crear el trabajo: 3 intentos y ERROR',r.f.video_intentos===3&&r.f.video_estado==='ERROR',`intentos ${r.f.video_intentos} · «${r.f.video_motivo}»`)
 const dir1=V+`media/${id(1,1)}/${id(5,1)}`;fs.renameSync(dir1,dir1+'-aparte');r=await correr(1,'vacio');fs.rmSync(dir1,{recursive:true,force:true});fs.renameSync(dir1+'-aparte',dir1);ok(583,'COMPLETE sin playlist ni miniatura: nunca queda LISTO',r.f.video_estado==='ERROR',`${r.f.video_estado} · «${r.f.video_motivo}»`);ok(582,'COMPLETE sin archivos: también 3 trabajos antes de ERROR',r.q===3&&r.f.video_intentos===3,`${r.q} trabajos enviados · la base marca ${r.f.video_intentos} intentos`)
 // un 403/5xx momentáneo de S3 con el trabajo ya COMPLETE y sus archivos publicados
 await limpiar();await modo({modo:'ffmpeg',s3Falla:0});await solo(4);await hls.tick();for(;;){if(Object.values((await nube()).jobs)[0].status!=='PROGRESSING')break;await new Promise(r=>setTimeout(r,300))}await modo({s3Falla:2});await hls.tick();let f4=await fila(4);await libre();await modo({s3Falla:0});const q0=(await nube()).orden.length;for(let i=0;i<3;i++){await hls.tick();await libre()}const q1=(await nube()).orden.length
 ok(582,'un fallo momentáneo de S3 al confirmar no vuelve a convertir (ni cobrar) un video ya listo',q1===1,`estado tras el fallo ${f4.video_estado}, intentos ${f4.video_intentos}; trabajos enviados ${q0} → ${q1}`);await new Promise(r=>setTimeout(r,4000))
 // trabajo inexistente
 await limpiar();await modo({modo:'sinjob'});await solo(2);await hls.tick();for(let i=0;i<200;i++){await hls.tick();await libre()}let f=await fila(2),n=(await nube()).pedidosGet;console.log(`  antes del límite: ${n} consultas con 404 · ${f.video_estado} · desde ${f.video_procesando_desde?.toISOString()}`)
 // R2: se adelanta el reloj envejeciendo la marca de inicio (el límite es de 30 min reales)
 const envejecer=m=>c.query("update materiales_capacitacion set video_procesando_desde=now()-($2||' minutes')::interval,video_lease_hasta=null where id=$1",[id(5,2),m])
 await envejecer(29);await hls.tick();await libre();const f29=(await fila(2)).video_estado;await envejecer(31);await hls.tick();f=await fila(2)
 ok(585,'un trabajo que AWS ya no encuentra (404) termina en ERROR al pasar 30 min',f29==='PROCESANDO'&&f.video_estado==='ERROR'&&!!f.video_motivo,`29 min ${f29}; 31 min ${f.video_estado} «${f.video_motivo}»`)
 // R2: trabajo que ya terminó bien, pero se consulta después del límite (worker apagado, despliegue)
 await limpiar();await modo({modo:'ffmpeg'});await solo(4);await hls.tick();for(;;){if(Object.values((await nube()).jobs)[0].status!=='PROGRESSING')break;await new Promise(r=>setTimeout(r,300))}
 await c.query("update materiales_capacitacion set video_procesando_desde=now()-interval '31 minutes',video_lease_hasta=null where id=$1",[id(5,4)]);await hls.tick();const tarde=await fila(4)
 ok(936,'un trabajo COMPLETE consultado después de 30 min se publica, no se da por fallido',tarde.video_estado==='LISTO',`${tarde.video_estado} «${tarde.video_motivo}»`)
 // R3: trabajo que AWS sigue mostrando en progreso pasado el límite de 30 min
 await limpiar();await modo({modo:'espera'});await solo(4);await hls.tick();await c.query("update materiales_capacitacion set video_procesando_desde=now()-interval '31 minutes',video_lease_hasta=null where id=$1",[id(5,4)]);for(let i=0;i<20;i++){await hls.tick();await libre()}const pr=await fila(4)
 ok(981,'un trabajo que sigue en progreso pasados 30 min termina en ERROR con motivo',pr.video_estado==='ERROR'&&!!pr.video_motivo,`31 min y 20 consultas: ${pr.video_estado} «${pr.video_motivo}»`)
 // concurrencia y reinicio
 await limpiar();await modo({modo:'espera'});await solo(4);const h2=new VideoHlsWorker(db,al),h3=new VideoHlsWorker(db,al);await Promise.all([hls.tick(),h2.tick(),h3.tick()]);ok(584,'tres workers a la vez crean un solo trabajo',(await nube()).orden.length===1,`${(await nube()).orden.length} trabajo`)
 const jid=(await fila(4)).video_job_id;await new VideoHlsWorker(db,al).tick();f=await fila(4);ok(584,'un worker nuevo retoma el mismo trabajo',f.video_job_id===jid&&(await nube()).orden.length===1)
 await c.query("update materiales_capacitacion set video_estado='PENDIENTE',video_job_id=null,video_intentos=0,video_lease_token=gen_random_uuid(),video_lease_hasta=now()+interval '40 seconds' where id=$1",[id(5,4)]);await hls.tick();const a=(await fila(4)).video_estado;await c.query("update materiales_capacitacion set video_lease_hasta=now()-interval '1 second' where id=$1",[id(5,4)]);await hls.tick();f=await fila(4);ok(584,'caída tras reservar: respeta la reserva vigente, y al vencer recupera el mismo trabajo sin duplicarlo',a==='PENDIENTE'&&f.video_estado==='PROCESANDO'&&f.video_job_id===jid&&(await nube()).orden.length===1)
 // restaurar el estado bueno
 for(const m of guard)await c.query('update materiales_capacitacion set video_estado=$2,video_motivo=$3,video_job_id=$4,video_manifest_key=$5,video_thumbnail_key=$6,video_intentos=$7,video_lease_hasta=null,video_lease_token=null,transcripcion_estado=$8,transcripcion_motivo=$9,transcripcion_audio_key=$10 where id=$1',[m.id,m.video_estado,m.video_motivo,m.video_job_id,m.video_manifest_key,m.video_thumbnail_key,m.video_intentos,m.transcripcion_estado,m.transcripcion_motivo,m.transcripcion_audio_key])
 await modo({modo:'ffmpeg',s3Falla:0});console.log(`\n${tot-fallos} de ${tot} comprobaciones pasan`);await c.end();await db.$disconnect();process.exit(0)})().catch(e=>{console.error(e);process.exit(1)})
