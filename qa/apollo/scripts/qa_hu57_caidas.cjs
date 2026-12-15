// CP-561: S3 caído, recuperación, agotamiento de intentos y muerte del proceso a mitad de la generación
const {sql,fin,sesion,pedir,finalizar,esperarPdf,ok,resumen}=require('./qa_hu57_lib.cjs')
const {spawn,execSync}=require('child_process'),d=c=>execSync('docker '+c+' apollo-qa-hu57f-s3',{stdio:'pipe'})
const esp=ms=>new Promise(r=>setTimeout(r,ms)); let api
const arrancar=async()=>{api=spawn('node',[__dirname+'/qa_hu57_api.cjs'],{stdio:'ignore'});for(let i=0;i<60;i++){await esp(500);try{if((await fetch('http://127.0.0.1:3158/api/')).ok)return}catch{}}throw Error('API no arranca')}
;(async()=>{
 await arrancar(); let k8=await sesion('trab8'),k18=await sesion('trab18'),k16=await sesion('trab16')
 d('stop -t 1'); let r=await finalizar(k8,1,10); ok(561,'con S3 caído la aprobación se registra igual',r.s===201&&r.j.codigo)
 await esp(12000); let [c]=await sql('select estado_pdf,pdf_intentos from certificados where codigo=$1',[r.j.codigo]); ok(561,'queda pendiente y reintenta',c.estado_pdf==='PENDIENTE'&&c.pdf_intentos>=1,JSON.stringify(c))
 d('start'); let f=await esperarPdf(r.j.codigo,120000); ok(561,'vuelve S3: se genera solo',f.estado_pdf==='GENERADO',`${(+f.seg).toFixed(0)} s, ${f.pdf_intentos} intentos`)
 // muerte del proceso con la subida en curso
 d('pause'); r=await finalizar(k18,1,10); for(let i=0;i<40;i++){await esp(250);[c]=await sql('select pdf_lease_token t from certificados where codigo=$1',[r.j.codigo]);if(c.t)break}
 api.kill('SIGKILL'); d('unpause'); await esp(1000); await arrancar(); f=await esperarPdf(r.j.codigo,200000)
 ok(561,'proceso muerto a mitad: el PDF se recupera solo',f.estado_pdf==='GENERADO',`${f.pdf_intentos} intentos`); ok(561,'proceso muerto a mitad: en menos de 60 s',+f.seg<60,`${(+f.seg).toFixed(0)} s`)
 // agotar los 5 intentos
 d('stop -t 1'); const t=Date.now(); r=await finalizar(k16,1,10); f=await esperarPdf(r.j.codigo,600000); ok(561,'5 intentos fallidos: estado ERROR',f.estado_pdf==='ERROR',`${Math.round((Date.now()-t)/1000)} s, ${f.pdf_intentos} intentos, error: ${f.pdf_error.slice(0,80)}`)
 d('start'); await esp(15000); let p=await pedir(await sesion("trab16"),'GET',`/certificados/${r.j.codigo}/pdf`); console.log('S3 ya disponible, respuesta al trabajador:',p.s,JSON.stringify(p.j))
 api.kill('SIGKILL'); await esp(1000); await arrancar(); await esp(30000); p=await pedir(await sesion("trab16"),'GET',`/certificados/${r.j.codigo}/pdf`)
 ok(561,'tras volver S3 (y reiniciar la API) el PDF se genera',p.s===200,`${p.s} ${JSON.stringify(p.j).slice(0,60)}`)
 const re=await finalizar(await sesion("trab16"),1,10); ok(561,'volver a finalizar lo regenera',(await esperarPdf(r.j.codigo,20000)).estado_pdf==='GENERADO',`finalizar ${re.s}`)
 resumen(); api.kill('SIGKILL'); await fin()
})().catch(e=>{console.error(e);api?.kill('SIGKILL');process.exit(1)})
