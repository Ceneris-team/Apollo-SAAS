// QA HU-59 R4 · emite certificados reales (dos firmantes) y comprueba quién puede descargarlos y qué PDF sale.
const L=require('./lib.cjs'),leerQr=require('../hu57-r3/leer_qr.cjs'),fs=require('fs'),{execFileSync}=require('child_process')
const {PDFDocument}=require('module').createRequire(L.R+'/apps/api/package.json')('pdf-lib')
const hoy=new Intl.DateTimeFormat('es-PE',{day:'numeric',month:'long',year:'numeric',timeZone:'America/Lima'}).format(new Date())
;(async()=>{
 const f1=await L.firmante('admin.a','Ing. Carlos Rojas Díaz','Gerente de Seguridad'),f2=await L.firmante('admin.a','Dra. María Quispe Ñaupari','Jefa de Capacitación');await L.elegir('admin.a',[f1,f2])
 const b=require(L.R+'/qa/apollo/_local/base/hu59_r4.json')
 // Trabajador y supervisor de más: otra empresa (tb01) y misma empresa con rol supervisor (sup.a)
 for(const[n,e,u,rol]of[[301,2,'tb01','TRABAJADOR'],[302,1,'sup.a','SUPERVISOR']])await L.sql(`insert into usuarios(id,empresa_id,nombres,apellidos,usuario,password_hash,rol,debe_cambiar_password,activo) select $1,$2,'Ficticio','QA',$3,password_hash,$4::"Rol",false,true from usuarios where usuario='admin.a' on conflict do nothing`,[L.id(n),L.id(e),u,rol])
 const cod={};for(const u of['t001','t003']){const[y]=await L.sql('select codigo from certificados where usuario_id=$1',[L.id(200+ +u.slice(1))]);cod[u]=y?.codigo??(await L.finalizar(u)).cuerpo.codigo}
 L.ok('Preparación','t001 y t003 aprobaron y tienen certificado',!!cod.t001&&!!cod.t003)
 const r2=await L.finalizar('t002');L.ok('CP-1161','aprobado sin identidad verificada: sin código de certificado',!r2.cuerpo.codigo,'API '+r2.status)
 const buf=await L.pdf('t001',cod.t001);await L.pdf('t003',cod.t003);const f=L.guardar(buf,'cp-1158-pdf-t001'),t=L.texto(f),pg=(await PDFDocument.load(buf)).getPageCount()
 L.ok('CP-1158','una sola página',pg===1,pg+' página')
 for(const v of['María José Núñez Ibáñez A','70593001','Bloqueo y etiquetado de energía (LOTO)',hoy,'Ing. Carlos Rojas Díaz','Gerente de Seguridad','Dra. María Quispe Ñaupari','Jefa de Capacitación'])L.ok('CP-1158','el PDF muestra',t.includes(v),v)
 const im=execFileSync('pdfimages',['-list',f],{encoding:'utf8'}).split('\n').filter(l=>/^\s*\d+\s+\d+\s+image\s/.test(l)).length;L.ok('CP-1158','logo, dos firmas y QR dibujados',im>=4,im+' imágenes')
 const q=(await leerQr(f)).texto;L.ok('CP-1158','el QR lleva a este certificado',q.endsWith('/certificados/'+cod.t001),q.replace(cod.t001,'<código>'))
 const pub=await L.pedir(null,'GET','/certificados/'+cod.t001);L.ok('CP-1158','la verificación pública lo reconoce',pub.status===200,pub.status)
 const h=await fetch(L.API+`/certificados/${cod.t001}/pdf`,{headers:{cookie:await L.ses('t001')}});L.ok('CP-1158','se entrega como archivo PDF',h.headers.get('content-type')==='application/pdf'&&/^attachment; filename="certificado-/.test(h.headers.get('content-disposition')),h.headers.get('content-type'))
 for(const ruta of['pdf','documento'])for(const[u,q,debe]of[['t001','el titular',[200]],['t003','otro trabajador de su empresa',[403,404]],['tb01','trabajador de otra empresa',[403,404]],['admin.b','administrador de otra empresa',[403,404]],['sup.a','supervisor de su empresa',ruta==='pdf'?[403,404]:null],[null,'sin iniciar sesión',[401]]]){const r=await L.pedir(u,'GET',`/certificados/${cod.t001}/${ruta}`);if(debe)L.ok('CP-1159',`${q} pide /${ruta}`,debe.includes(r.status)&&(r.status===200||!r.buf.toString('latin1').includes('%PDF')),'HTTP '+r.status);else console.log('DATO  CP-1159 ·',q,'pide /'+ruta,'· HTTP',r.status)}
 const ad=await L.pedir('admin.a','GET',`/certificados/${cod.t001}/pdf`);console.log('DATO  OBS-5005 · administrador de la misma empresa pide /pdf · HTTP',ad.status)
 for(const[c,d]of[['no-es-uuid','código mal formado'],['00000000-0000-4000-8000-000000000000','código inexistente']]){const r=await L.pedir('t001','GET',`/certificados/${c}/pdf`);L.ok('CP-1159',d,r.status===404,'HTTP '+r.status)}
 const lista=await L.pedir('t001','GET','/mis-capacitaciones'),cs=lista.cuerpo.capacitaciones.map(c=>c.certificadoCodigo).filter(Boolean);L.ok('CP-1159','la lista del trabajador solo trae su certificado',cs.length===1&&cs[0]===cod.t001,cs.length+' certificado')
 fs.writeFileSync(L.T+'/codigos.json',JSON.stringify(cod));L.fin()})().catch(e=>{console.error(e);process.exit(1)})
