// QA HU-57 R3 · regresión corta: vista previa (CP-568 a CP-574) y certificado emitido con textos largos (CP-557, CP-558, CP-563, CP-568 a CP-571).
const L=require('./lib.cjs'),leerQr=require('../qa_hu57_leer_qr.cjs'),A='admin.a',{N,C}=L,hoy=new Intl.DateTimeFormat('es-PE',{day:'numeric',month:'long',year:'numeric',timeZone:'America/Lima'}).format(new Date())
const imgs=f=>require('child_process').execFileSync('pdfimages',['-list',f],{encoding:'utf8'}).split('\n').filter(l=>/^\s*\d+\s+\d+\s+image\s/.test(l)).length
;(async()=>{const a=await L.firmante(A,'Ing. Carlos Rojas Díaz','Gerente de Seguridad'),b=await L.firmante(A,'Dra. María Quispe Ñaupari','Jefa de Capacitación');await L.elegir(A,[a,b])
 let buf=await L.previa(A),f=L.guardar(buf,'regresion-previa-normal'),t=L.texto(f),p=await L.leer(buf)
 for(const[q,v]of[['nombre de ejemplo','Nombre Apellido Apellido'],['DNI','DNI 00000000'],['capacitación','Nombre de la capacitación de ejemplo'],['nota','Nota final: 18 / 20'],['fecha','Fecha de aprobación: '+hoy],['firmante 1','Ing. Carlos Rojas Díaz'],['cargo 1','Gerente de Seguridad'],['firmante 2','Dra. María Quispe Ñaupari'],['cargo 2','Jefa de Capacitación'],['código','Código:']])L.ok('CP-568',`vista previa muestra ${q}`,t.includes(v),v)
 const s=p.textos;L.ok('CP-573','marca de agua «VISTA PREVIA»',p.marca)
 L.ok('CP-572 y CP-573','logo y dos firmas dibujados',imgs(f)>=3,`${imgs(f)} imágenes`)
 const nf=s.find(x=>x.t.includes('Nota final')),raya=L.bloques(p)[0].raya;L.ok('CP-568','la firma (hasta 50 pt sobre su raya) no toca la nota y la fecha',nf.y-(raya.y+3+50)>5,`separación mínima ${(nf.y-raya.y-53).toFixed(0)} pt`)
 let q=await leerQr(f);L.ok('CP-569','QR de la vista previa legible',/^http:\/\/certificados\.qa-hu57\.test\/certificados\//.test(q.texto),q.texto)
 // Certificado emitido
 const emitir=async(u,k)=>{const r=await L.finalizar(u);if(!r.cuerpo.codigo)throw Error(k+JSON.stringify(r.cuerpo));const t0=Date.now(),x=await L.pdf(u,r.cuerpo.codigo);return{cod:r.cuerpo.codigo,buf:x,f:L.guardar(x,'emitido-'+k),s:(Date.now()-t0)/1000}}
 let e=await emitir('t001','normal');t=L.texto(e.f);L.ok('CP-557','aprueba y el PDF sale en menos de 60 s',e.s<60,e.s.toFixed(1)+' s')
 for(const v of['María José Núñez Ibáñez A','70573001','Bloqueo y etiquetado de energía (LOTO)',hoy,'Ing. Carlos Rojas Díaz','Gerente de Seguridad','Dra. María Quispe Ñaupari'])L.ok('CP-568','el emitido muestra',t.includes(v),v)
 const v=await L.pedir(null,'GET','/certificados/'+e.cod);L.ok('CP-569','la verificación pública responde con el titular',v.status===200&&JSON.stringify(v.cuerpo).includes('Núñez'),String(v.status))
 const x2=await L.pdf('t001',e.cod);L.ok('CP-563','volver a descargar da el mismo archivo',x2.equals(e.buf))
 const r2=await L.finalizar('t002');L.ok('CP-558','sin identidad verificada no se emite',!r2.cuerpo.codigo&&(await L.sql('select 1 from certificados where usuario_id=$1',[L.id(202)])).length===0,`API ${r2.status}`)
 for(const[u,k,n,m]of[['t003','110',110,z=>z],['t004','150-MAYUSCULAS',150,z=>z.toUpperCase()],['t005','150-trabajador-largo',150,z=>z]]){const nn=m(N).slice(0,n).trim(),cc=m(C).slice(0,n).trim();for(const i of[a,b])await L.editar(A,i,nn,cc);e=await emitir(u,k);t=L.texto(e.f);const pg=(await require('module').createRequire(L.R+'/apps/api/package.json')('pdf-lib').PDFDocument.load(e.buf)).getPageCount(),z=w=>w.replace(/\s+/g,'')
  // Con dos firmantes iguales, pdftotext intercala las columnas: se comprueba cada palabra dos veces.
  const falta=[...new Set((nn+' '+cc).split(/\s+/))].filter(w=>!z(t).includes(z(w)));L.ok('CP-571',`emitido con firmantes de ${k}: una página y texto completo`,pg===1&&!falta.length&&!t.includes('…'),`${pg} página · faltan: ${falta.join(', ')||'nada'}`)}
 await L.elegir(A,[]);L.fin()})().catch(e=>{console.error(e);process.exit(1)})
