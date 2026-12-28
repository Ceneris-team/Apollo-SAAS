// QA HU-57 R3 · CP-570: lee el QR de los certificados ya emitidos por direccion.cjs (la primera lectura falló por el lector de QA, no por el producto).
const L=require('./lib.cjs'),leer=require('./leer_qr.cjs'),fs=require('fs'),D='https://certificados.apollo.test'
;(async()=>{for(const[u,q,debe]of[['t009','CERTIFICADOS_URL_BASE y PUBLIC_APP_URL públicas y distintas',D],['t010','CERTIFICADOS_URL_BASE pública y PUBLIC_APP_URL local',D],['t011','solo CERTIFICADOS_URL_BASE',D],['t012','solo PUBLIC_APP_URL (lo que define el despliegue)','https://app.apollo.test']]){
 const f=`${L.T}/pdf/cp-570-${u}.pdf`;if(!fs.existsSync(f)){const[c]=await L.sql('select estado_pdf e,pdf_error x,pdf_intentos n from certificados where usuario_id=$1',[L.id(200+ +u.slice(1))]);L.ok('CP-570',q,false,`sin PDF en 63 s · ${c.e} tras ${c.n} intentos: ${c.x}`);continue}
 const qr=(await leer(f)).texto;L.ok('CP-570',q,qr.startsWith(debe+'/certificados/'),`QR → ${new URL(qr).origin} · debía ser ${debe}`)}
 L.fin()})().catch(e=>{console.error(e);process.exit(1)})
