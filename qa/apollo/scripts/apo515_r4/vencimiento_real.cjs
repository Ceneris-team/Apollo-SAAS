// QA APO-515 R4 · CP-1055 y CP-1056 sin atajos: el navegador descarta solo la cookie de acceso a los 5 min y luego se abren pestañas a la vez.
const {chromium}=require('../../../../apps/api/node_modules/playwright'),{sec,entrar,CURSO,ruta,TITULO}=require('../apo515/lib.cjs'),U=CURSO('admin'),WEB=process.env.QA_WEB
;(async()=>{const b=await chromium.launch({channel:'msedge'}),cs=[]
  for(const [u,n] of [['admin',2],['admin',2],['admin',2],['admin',4],['trab',1],['trab',2]]){const c=await b.newContext({baseURL:WEB,locale:'es-PE'});await entrar(c,u);cs.push([c,u,n])}
  const t0=Date.now();console.log('sesiones abiertas:',cs.length,'· espera real de 5 min 10 s');await new Promise(r=>setTimeout(r,310000));let mal=0
  for(const [i,[c,u,n]] of cs.entries()){const k=(await c.cookies()).map(x=>x.name).join(','),ps=await Promise.all(Array.from({length:n},()=>c.newPage())),urls=u==='admin'?Object.values(U):[`/certificados/${sec.codigo}/documento`,'/trabajador/capacitaciones'];let refresh=0;c.on('request',r=>{if(r.url().endsWith('/api/auth/refresh'))refresh++})
    await Promise.all(ps.map((p,j)=>p.goto(urls[j])));const e=[]
    for(const p of ps){await p.getByText(new RegExp(TITULO+'|Bienvenido de vuelta|Descargar certificado|Inicia sesión para ver|Curso publicado QA')).first().waitFor();await p.waitForTimeout(400);e.push(ruta(p)==='/login'?'login':await p.getByText('Inicia sesión para ver').count()?'pide iniciar sesión':'abierta')}
    if(e.some(x=>x!=='abierta'))mal++;console.log(`sesión ${i+1} · ${u} · a los ${Math.round((Date.now()-t0)/1000)} s · cookies que quedan: ${k} · ${n} pestaña(s) → ${e.join(' + ')} · renovaciones: ${refresh}`)}
  console.log(`sesiones con algún fallo: ${mal} de ${cs.length}`);await b.close()})().catch(e=>{console.error(e);process.exit(1)})
