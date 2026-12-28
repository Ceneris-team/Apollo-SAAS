// QA HU-57 R3 · CP-570: a qué dirección lleva el QR del certificado EMITIDO según lo configurado (.env.example: CERTIFICADOS_URL_BASE; si falta, PUBLIC_APP_URL o CLOUDFRONT_DOMAIN).
const L=require('./lib.cjs'),leerQr=require('./leer_qr.cjs'),{execFileSync}=require('child_process'),fs=require('fs'),z=t=>new Promise(r=>setTimeout(r,t))
const parar=()=>{const p=JSON.parse(fs.readFileSync(L.T+'/pids.json'));for(const k in p)try{process.kill(p[k])}catch{}}
const CASOS=[['t009','CERTIFICADOS_URL_BASE y PUBLIC_APP_URL públicas y distintas',{CERTIFICADOS_URL_BASE:'https://certificados.apollo.test',PUBLIC_APP_URL:'https://app.apollo.test'},'https://certificados.apollo.test'],
['t010','CERTIFICADOS_URL_BASE pública y PUBLIC_APP_URL local',{CERTIFICADOS_URL_BASE:'https://certificados.apollo.test',PUBLIC_APP_URL:'http://localhost:5357'},'https://certificados.apollo.test'],
['t011','solo CERTIFICADOS_URL_BASE',{CERTIFICADOS_URL_BASE:'https://certificados.apollo.test',PUBLIC_APP_URL:''},'https://certificados.apollo.test'],
['t012','solo PUBLIC_APP_URL (lo que define el despliegue)',{CERTIFICADOS_URL_BASE:'',PUBLIC_APP_URL:'https://app.apollo.test'},'https://app.apollo.test']]
;(async()=>{for(const[u,q,env,debe]of CASOS){execFileSync(process.execPath,[__dirname+'/arrancar.cjs'],{env:{...process.env,QA_DIST:'',CLOUDFRONT_DOMAIN:'',QA_ENV:JSON.stringify(env)}})
 try{for(let i=0;i<80;i++){try{await fetch(L.API);break}catch{await z(500)}}
 const r=await L.finalizar(u),cod=r.cuerpo.codigo;if(!cod){L.ok('CP-570',q,false,'no se creó: '+r.status);continue}
 const t0=Date.now();let res,seg;while(Date.now()-t0<62000){res=await L.pedir(u,'GET',`/certificados/${cod}/pdf`);if(res.status!==202)break;await z(1000)}seg=((Date.now()-t0)/1000).toFixed(0)
 if(res.status!==200){const[c]=await L.sql('select * from certificados where codigo=$1',[cod]);const est=Object.entries(c).filter(([k])=>/estado|intento|error/i.test(k)).map(([k,v])=>k+'='+v).join(' ');L.ok('CP-570',q,false,`sin PDF tras ${seg} s (${res.status}) · ${est}`);continue}
 const f=L.guardar(res.buf,'cp-570-'+u),qr=(await leerQr(f)).texto;L.ok('CP-570',q,qr===`${debe}/certificados/${cod}`,`QR → ${new URL(qr).origin} · debía ser ${debe}`)
 }catch(e){L.ok('CP-570',q,false,'ERROR DE PRUEBA '+e.message)}finally{parar();await z(1500)}}
 L.fin()})()
