// R2: certificado retenido y liberado al aprobar la identidad (riesgo de DEF-90); logo en S3, ausente y aislado (DEF-94)
const {id,sql,fin,sesion,pedir,finalizar,esperarPdf,ok,s3,fs,sec,resumen}=require('./qa_hu57_lib.cjs'),{execFileSync}=require('child_process'),path=require('path')
const logos=path.join(__dirname,'../_local/hu57/run/uploads/logos'),pdir=path.join(__dirname,'../_local/hu57/pdf')
const imgs=(b,n)=>{const f=path.join(pdir,n+'.pdf');fs.writeFileSync(f,b);return execFileSync('pdfimages',['-list',f],{encoding:'utf8'})}
const logoEn=(t)=>t.split('\n').slice(2).filter(l=>/image/.test(l)).map(l=>l.trim().split(/\s+/).slice(3,5).join('x'))
const cert=(n,c)=>sql('select * from certificados where usuario_id=$1 and capacitacion_id=$2',[id(3,n),id(4,c)])
;(async()=>{
 const ad=await sesion('admin.a')
 for(const [n,est] of [[3,'APROBADA'],[4,'RECHAZADA']]){
  const k=await sesion('trab'+n);await finalizar(k,3,3);ok(558,`trab${n} aprueba el curso 3 sin identidad: retenido`,(await cert(n,3)).length===0)
  const [e]=await sql('select version,enviado_en from envios_identidad where usuario_id=$1',[id(3,n)])
  if(est==='RECHAZADA'){await sql("update envios_identidad set estado='PENDIENTE',motivo_rechazo=null,enviado_en=now() where usuario_id=$1",[id(3,n)])}
  const [e2]=await sql('select version,enviado_en from envios_identidad where usuario_id=$1',[id(3,n)])
  const r=await pedir(ad,'POST',`/verificaciones-identidad/${id(3,n)}/decision`,{version:e2.version,enviadoEn:e2.enviado_en.toISOString(),estado:est,...(est==='RECHAZADA'?{motivoRechazo:'Foto borrosa'}:{})})
  const c=await cert(n,3)
  if(est==='APROBADA'){const t=Date.now();ok(558,'el administrador aprueba la identidad: se emite el retenido',r.s<300&&c.length===1,`decisión ${r.s} ${r.j.message||''} · certificados ${c.length}`);if(c[0]){const f=await esperarPdf(c[0].codigo);ok(557,'PDF del liberado en menos de 60 s desde la aprobación de identidad',f.estado_pdf==='GENERADO'&&Date.now()-t<60000,`${((Date.now()-t)/1000).toFixed(1)} s`)}}
  else ok(558,'identidad rechazada de nuevo: sigue sin certificado',r.s<300&&c.length===0,`decisión ${r.s} ${r.j.message||''}`)
 }
 let k=await sesion('trab8');await sql("update usuarios set numero_documento='71111111' where id=$1",[id(3,8)]);await finalizar(k,3,3);ok(558,'datos cambiados después de verificar: no emite',(await cert(8,3)).length===0)
 // logo solo en S3 (disco del worker vacío)
 const nombre=id(1,1)+'.png',url='/api/uploads/logos/'+nombre,clave=`empresas/${id(1,1)}/logos/${nombre}`
 const png=fs.readFileSync(path.join(logos,'logo-a.png'));await s3.put(clave,png);fs.rmSync(path.join(logos,nombre),{force:true})
 await sql('update empresas set logo_url=$1 where id=$2',[url,id(1,1)])
 const emitir=async(n,c,b)=>{const s=await sesion('trab'+n),x=await finalizar(s,c,b);return{s,codigo:x.j.codigo}}
 let x=await emitir(17,1,10),f=await esperarPdf(x.codigo);let d=await pedir(x.s,'GET',`/certificados/${x.codigo}/pdf`)
 ok(572,'logo solo en S3: el PDF lo incluye',f.estado_pdf==='GENERADO'&&logoEn(imgs(d.b,'r2_s3')).some(t=>t==='400x120'),`${f.estado_pdf} · ${logoEn(imgs(d.b,'r2_s3')).join(' ')}`)
 d=await pedir(null,'GET','/uploads/logos/'+nombre);ok(572,'GET del logo lo sirve desde S3',d.s===200&&d.b.equals(png),d.s)
 // logo que no está en ningún lado
 await s3.put(clave,png);const {DeleteObjectCommand}=require('module').createRequire('C:/Proyectos/APOLO/Apollo-SAAS/apps/api/package.json')('@aws-sdk/client-s3');await s3.c.send(new DeleteObjectCommand({Bucket:'hu57',Key:clave}))
 x=await emitir(18,1,10);await new Promise(r=>setTimeout(r,20000));let [c]=await sql('select estado_pdf,pdf_intentos,pdf_error from certificados where codigo=$1',[x.codigo]);d=await pedir(x.s,'GET',`/certificados/${x.codigo}/pdf`)
 ok(574,'logo ausente: no se entrega un PDF sin logo',c.estado_pdf!=='GENERADO'&&d.s===202,`${c.estado_pdf} · ${c.pdf_intentos} intentos · ${d.s} · ${c.pdf_error}`)
 await s3.put(clave,png);f=await esperarPdf(x.codigo,150000);d=await pedir(x.s,'GET',`/certificados/${x.codigo}/pdf`)
 ok(574,'vuelve el logo: se genera solo y con logo',f.estado_pdf==='GENERADO'&&logoEn(imgs(d.b,'r2_vuelve')).includes('400x120'),`${f.estado_pdf} · ${f.pdf_intentos} intentos`)
 // alta real de empresa: copia a S3; nombres de archivo maliciosos
 const su=await sesion('super.qa',null),form=new FormData();form.append('razonSocial','Logo Nuevo QA S.A.');form.append('ruc','20575700099');form.append('subdominio','qa-hu57-logo');form.append('logo',new Blob([png],{type:'image/png'}),'l.png')
 let r=await pedir(su,'POST','/empresas',form);const eid=r.j.id;const enS3=(await s3.list()).map(o=>o.Key).filter(kk=>kk.includes('/logos/')&&eid&&kk.includes(eid))
 ok(572,'alta de empresa: el logo se copia a S3 bajo empresas/',r.s===201&&enS3.length===1,`${r.s} ${r.j.message||''} ${enS3}`)
 for(const m of ['..%2F..%2F..%2F.env','..%5C..%5Csecretos.json','%2E%2E','x.txt','otra.png']){d=await pedir(null,'GET','/uploads/logos/'+m);ok(575,'logo «'+m+'» → 404',d.s===404,d.s)}
 await sql("update empresas set logo_url='/api/uploads/logos/logo-a.png' where id=$1",[id(1,1)])
 resumen();await fin()
})().catch(e=>{console.error(e);process.exit(1)})
