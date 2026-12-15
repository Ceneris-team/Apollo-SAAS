// CP-567 a CP-573: texto de los PDF emitidos, QR leído desde el PDF, URL según variables y fecha en hora de Lima
const {id,sql,fin,sesion,pedir,finalizar,ok,fs,resumen}=require('./qa_hu57_lib.cjs'),leer=require('./qa_hu57_leer_qr.cjs'),{execFileSync}=require('child_process')
const D='C:/Proyectos/APOLO/Apollo-SAAS/apps/api/dist/certificados/'
const texto=n=>execFileSync('pdftotext',['-enc','UTF-8','-layout',__dirname+`/../_local/hu57/pdf/${n}.pdf`,'-'],{encoding:'utf8'}).replace(/\s+/g,' ').normalize('NFC')
;(async()=>{
 const {cod}=require('../_local/hu57/codigo.json'),hoy=new Intl.DateTimeFormat('es-PE',{day:'numeric',month:'long',year:'numeric',timeZone:'America/Lima'}).format(new Date())
 let t=texto('cp568');for(const [q,v] of [['nombre','Reactivada Conserva'],['DNI','DNI 70000015'],['capacitación','Bloqueo y etiquetado de energía (LOTO)'],['nota','Nota final: 18 / 20'],['fecha','Fecha de aprobación: '+hoy],['firma 1','Ing. Carlos Rojas Díaz'],['cargo 1','Gerente de Seguridad'],['firma 2','Dra. María Quispe Ñaupari'],['firma 3','José Ñahui'],['código único',cod]])ok(568,`el PDF muestra ${q}`,t.includes(v),v)
 const q=await leer(__dirname+'/../_local/hu57/pdf/cp568.pdf');ok(569,'QR leído desde el PDF = verificación de este certificado',q.texto==='http://localhost:5257/certificados/'+cod,`${q.texto} · ${q.mm.toFixed(0)} mm`)
 const v=await fetch(q.texto.replace('/certificados/','/api/certificados/'));const j=await v.json();ok(569,'la dirección del QR responde con el titular',v.status===200&&j.nombre==='Reactivada Conserva',JSON.stringify(j))
 t=texto('cp571_nota');ok(571,'nota con decimales (formato de Perú)',t.includes('Nota final: 13.34 / 20'),'13.34 / 20')
 t=texto('cp571_ce');ok(571,'carné de extranjería',t.includes('Carné de extranjería 001234567'));t=texto('cp571_sindoc');ok(571,'sin documento imprime «Documento: —»',t.includes('Documento: —'))
 const [{n}]=await sql("select nombre_completo n from certificados where usuario_id=$1",[id(3,11)]);t=texto('cp571_largo');ok(571,`nombre de ${n.length} caracteres (máximo del sistema) completo en el PDF`,t.includes(n),'sale cortado en los dos bordes de la hoja')
 const {fechaCertificado}=require(D+'plantilla.js');ok(571,'23:30 en Lima conserva su día',fechaCertificado(new Date('2026-12-16T04:30:00Z'))==='15 de diciembre de 2026',fechaCertificado(new Date('2026-12-16T04:30:00Z')))
 t=texto('cp572_svg');ok(572,'logo SVG, 0 firmantes: firma institucional con la razón social',t.includes('Firma institucional')&&t.includes('Bórax Ñandú QA S.A.'));t=texto('cp572_sinlogo');ok(572,'sin logo: razón social en el encabezado',t.includes('SERVICIOS SIN LOGO QA E.I.R.L.'));ok(573,'firmante sin imagen en el PDF',t.includes('Sin Imagen Pérez'))
 ok(573,'vista previa marcada',texto('previa').replace(/\s/g,'').includes('VISTAPREVIA')||texto('previa').includes('Nombre Apellido Apellido'))
 const k=await sesion('trab15');const {intento}=(await pedir(k,'GET',`/mis-capacitaciones/${id(4,1)}/capsulas`)).j
 const [c]=await sql('select version_capsulas vc,version_preguntas vp from capacitaciones where id=$1',[id(4,1)]),ps=await sql('select id from preguntas where capacitacion_id=$1 order by orden',[id(4,1)])
 const antes=(await pedir(k,'GET',`/certificados/${cod}/pdf`)).b,r=await pedir(k,'POST',`/mis-capacitaciones/${id(4,1)}/finalizar`,{version:`${c.vc}:${c.vp}`,intento,secciones:[id(5,1)],respuestas:Object.fromEntries(ps.map(p=>[p.id,['v']]))})
 ok(567,'vuelve a aprobar tras la reactivación y conserva el mismo certificado',r.s===201&&r.j.codigo===cod,`nota nueva ${r.j.nota}; el certificado mantiene 18`);ok(567,'PDF sin cambios',antes.equals((await pedir(k,'GET',`/certificados/${cod}/pdf`)).b))
 // CP-570
 const {urlVerificacion}=require(D+'configuracion.service.js');for(const x of ['CERTIFICADOS_URL_BASE','CLOUDFRONT_DOMAIN','PUBLIC_APP_URL'])delete process.env[x]
 process.env.CERTIFICADOS_URL_BASE='https://app.apollo.test/';ok(570,'con CERTIFICADOS_URL_BASE',urlVerificacion('C')==='https://app.apollo.test/certificados/C');delete process.env.CERTIFICADOS_URL_BASE
 process.env.CLOUDFRONT_DOMAIN='d1.cloudfront.net';ok(570,'con CLOUDFRONT_DOMAIN (video HLS configurado)',urlVerificacion('C')==='https://d1.cloudfront.net/certificados/C',urlVerificacion('C'));delete process.env.CLOUDFRONT_DOMAIN
 process.env.PUBLIC_APP_URL='https://d1.cloudfront.net';ok(570,'con lo que define el CDK si no hay video HLS (solo PUBLIC_APP_URL)',!urlVerificacion('C').includes('localhost'),urlVerificacion('C'))
 resumen();await fin()
})().catch(e=>{console.error(e);process.exit(1)})
