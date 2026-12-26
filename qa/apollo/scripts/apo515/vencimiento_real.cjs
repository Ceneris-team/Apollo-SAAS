// QA APO-515 · CP-1056 sin atajos: se espera a que el navegador descarte solo la cookie de acceso (5 min) y luego se abren 2 pestañas a la vez.
const {chromium}=require('../../../../apps/api/node_modules/playwright'),{EV,entrar,CURSO,ruta,TITULO,sql}=require('./lib.cjs')
;(async()=>{const b=await chromium.launch({channel:'msedge'}),U=CURSO('admin'),cs=[]
  for(let i=0;i<4;i++){const c=await b.newContext({baseURL:'http://localhost:5334',locale:'es-PE'});await entrar(c,'admin');cs.push(c)}
  const t0=Date.now();console.log('sesiones abiertas:',cs.length,'· espera real de 5 min 10 s');await new Promise(r=>setTimeout(r,310000))
  let mal=0;for(const [i,c] of cs.entries()){const n=(await c.cookies()).map(x=>x.name).join(',')
    const k=i<3?2:1,ps=await Promise.all(Array.from({length:k},()=>c.newPage()));await Promise.all(ps.map((p,j)=>p.goto([U.cápsulas,U.materiales][j])))
    const e=[];for(const p of ps){await p.getByText(new RegExp(TITULO+'|Bienvenido de vuelta')).first().waitFor();await p.waitForTimeout(400);e.push(ruta(p)==='/login'?'login':'abierta')}
    if(i<3&&e.includes('login'))mal++;console.log(`sesión ${i+1} · a los ${Math.round((Date.now()-t0)/1000)} s · cookies que quedan: ${n} · ${k} pestaña(s) → ${e.join(' + ')}`)}
  console.log(`2 pestañas a la vez: ${mal} de 3 sesiones cerradas · 1 pestaña: control`);await b.close()})().catch(e=>{console.error(e);process.exit(1)})
