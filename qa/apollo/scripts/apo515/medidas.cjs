// QA APO-515 · medidas de apoyo: (1) cuánto deben separarse dos pestañas para no cerrar la sesión; (2) cuánto dura el aviso equivocado con cuenta bloqueada.
const {chromium}=require('../../../../apps/api/node_modules/playwright'),{EV,sec,entrar,vencerAcceso,CURSO,ruta,TITULO,sql}=require('./lib.cjs')
const U=CURSO('admin'),espera=ms=>new Promise(r=>setTimeout(r,ms))
;(async()=>{const b=await chromium.launch({channel:'msedge'}),nuevo=()=>b.newContext({baseURL:'http://localhost:5334',locale:'es-PE',viewport:{width:1366,height:768}})
  for(const red of [0,150])for(const sep of [0,100,250,500,1000]){let mal=0;const N=4
    for(let i=0;i<N;i++){const c=await nuevo();await entrar(c,'admin');await vencerAcceso(c)
      if(red)await c.route('**/api/auth/**',async r=>{await espera(red);const x=await r.fetch();await espera(red);await r.fulfill({response:x})})
      const [p,q]=[await c.newPage(),await c.newPage()];await Promise.all([p.goto(U.cápsulas),espera(sep).then(()=>q.goto(U.materiales))])
      for(const x of [p,q])await x.getByText(new RegExp(TITULO+'|Bienvenido de vuelta')).first().waitFor();await espera(300);if([p,q].some(x=>ruta(x)==='/login'))mal++;await c.close()}
    console.log(`demora de red ${red} ms por sentido · 2.ª pestaña ${sep} ms después → sesión cerrada ${mal} de ${N}`)}
  for(const demora of [0,600])for(const [u,on,off] of [['baja',"update usuarios set activo=false where usuario='baja'","update usuarios set activo=true where usuario='baja'"],['admin.s',`update empresas set estado='SUSPENDIDA' where id='${sec.S}'`,`update empresas set estado='ACTIVA' where id='${sec.S}'`]]){
    const c=await nuevo();await entrar(c,u);await sql(on);try{if(demora)await c.route('**/api/auth/logout',async r=>{await espera(demora);await r.continue()})
      const p=await c.newPage();await p.goto(U.cápsulas);let t=0;await p.getByText('No se pudo verificar tu sesión').waitFor({timeout:4000}).then(()=>{t=Date.now()},()=>{});if(demora&&t)await p.screenshot({path:`${EV}/EV-CP-1061_${u}-aviso-equivocado.png`})
      await p.waitForURL('**/login');console.log(`${u} bloqueado · cierre de sesión +${demora} ms → aviso «No se pudo verificar tu sesión. Comprueba tu conexión» ${t?`visible ~${Date.now()-t} ms`:'no visto'} · luego /login`)}finally{await sql(off);await c.close()}}
  await b.close()})().catch(e=>{console.error(e);process.exit(1)})
