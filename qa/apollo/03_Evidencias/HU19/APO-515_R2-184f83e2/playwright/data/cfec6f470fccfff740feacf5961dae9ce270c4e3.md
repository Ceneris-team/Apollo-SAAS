# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: apo515_r2\riesgos.spec.cjs >> CP-1065 · certificado con clave temporal
- Location: qa\apollo\scripts\apo515_r2\riesgos.spec.cjs:16:1

# Error details

```
Error: expect(received).toEqual(expected) // deep equality

- Expected  - 1
+ Received  + 4

- Array []
+ Array [
+   "pestaña nueva",
+   "pestaña ya abierta",
+ ]
```

# Test source

```ts
  1  | // QA APO-515 R2 · CP-1065 a CP-1068: qué pudo romper o dejar fuera el arreglo. Con QA_CONTROL=1 corre sobre la web de la ronda 1.
  2  | const {test,expect}=require('../../../../apps/api/node_modules/playwright/test'),{sec,EV,sql,CURSO,ruta,vencerAcceso,TITULO}=require('../apo515/lib.cjs')
  3  | const SUB={'trab.s':'qa-apo515-susp'},entrar=async(c,u)=>{const r=await c.request.post('/api/auth/login',{data:{usuario:u,password:sec.clave,subdominio:SUB[u]??'qa-apo515-a'}});if(!r.ok())throw Error('login '+r.status())}
  4  | const nuevo=b=>b.newContext({baseURL:process.env.QA_WEB,locale:'es-PE',viewport:{width:1366,height:768}})
  5  | const sid=async c=>JSON.parse(Buffer.from((await c.cookies()).find(x=>x.name==='apollo_access').value.split('.')[1],'base64url')).sid
  6  | const viva=async s=>(await sql('select count(*)::int n from sesiones where familia_id=$1 and revocada_en is null and reemplazada_por_id is null',[s]))[0].n>0
  7  | const FIN=/No se pudo consultar el certificado|Inicia sesión para ver tu certificado|Descargar certificado|Bienvenido de vuelta|Cambia tu contraseña|Crea tu nueva contraseña|desactivado|suspendida/i
  8  | const ver=async p=>{await p.getByText(FIN).first().waitFor({timeout:25000});await p.waitForTimeout(700);const t=(await p.locator('body').innerText()).replace(/\s+/g,' ');return{ruta:ruta(p),conexion:/No se pudo consultar/.test(t),motivo:/desactivado|suspendida/i.test(t),inicia:/Inicia sesión para ver/.test(t),texto:t.slice(0,150)}}
  9  | const doc=u=>`/certificados/${sec.cert[u]}/documento`
  10 | for(const [u,n,on,off] of [['trab.baja','usuario desactivado',"update usuarios set activo=false where usuario='trab.baja'","update usuarios set activo=true where usuario='trab.baja'"],['trab.s','empresa suspendida',`update empresas set estado='SUSPENDIDA' where id='${sec.S}'`,`update empresas set estado='ACTIVA' where id='${sec.S}'`]])
  11 |   test(`CP-1065 · CA-02 · certificado con ${n}: explica el motivo o lleva al login`,async({browser})=>{const mal=[]
  12 |     for(const modo of ['pestaña nueva, acceso vigente','pestaña nueva, acceso vencido','pestaña ya abierta']){const c=await nuevo(browser);await entrar(c,u);const p=await c.newPage()
  13 |       if(modo==='pestaña ya abierta'){await p.goto('/trabajador/capacitaciones');await p.waitForFunction(()=>sessionStorage.getItem('apollo-usuario-sesion'))}
  14 |       await sql(on);try{if(modo.includes('vencido'))await vencerAcceso(c);await p.goto(doc(u));const v=await ver(p);console.log(`   ${n} · ${modo} → ${v.ruta} · ${v.texto}`);if(v.conexion||!(v.motivo||v.inicia))mal.push(`${modo}: ${v.texto}`)}finally{await sql(off)}await c.close()}
  15 |     expect(mal).toEqual([])})
  16 | test('CP-1065 · certificado con clave temporal',async({browser})=>{const mal=[];for(const modo of ['pestaña nueva','pestaña ya abierta']){const c=await nuevo(browser);await entrar(c,'trab.temporal');const p=await c.newPage();if(modo!=='pestaña nueva'){await p.goto('/trabajador');await p.waitForURL('**/cambiar-password')}
> 17 |     await p.goto(doc('trab.temporal'));await p.waitForTimeout(2500);const t=(await p.locator('body').innerText()).replace(/\s+/g,' ').slice(0,150);console.log(`   clave temporal · ${modo} → ${ruta(p)} · ${t}`);if(/No se pudo consultar/.test(t))mal.push(modo);await c.close()}expect(mal).toEqual([])})
     |                                                                                                                                                                                                                                                                                                ^ Error: expect(received).toEqual(expected) // deep equality
  18 | test('CP-1055 · certificado sin sesión pide iniciarla sin redirigir; la verificación pública no pide sesión',async({browser})=>{const c=await nuevo(browser),p=await c.newPage(),req=[];p.on('request',r=>{if(r.url().includes('/api/'))req.push(new URL(r.url()).pathname)})
  19 |   await p.goto(doc('trab'));await expect(p.getByText('Inicia sesión para ver tu certificado')).toBeVisible();expect(ruta(p)).toBe(doc('trab'))
  20 |   req.length=0;await p.goto(`/certificados/${sec.codigo}`);await p.waitForLoadState('networkidle');console.log('   verificación pública pidió:',[...new Set(req)].join(', '));expect(req.filter(x=>x.includes('/auth/'))).toEqual([]);await c.close()})
  21 | const D=`/trabajador/capacitaciones/${sec.publicado}/capsulas/${sec.capsulaPub}/diapositivas`
  22 | for(const [n,urls] of [['2 enlaces directos a diapositivas',[D,D]],['diapositivas, mis cursos, certificado y diapositivas',[D,'/trabajador/capacitaciones',doc('trab'),D]]])
  23 |   test(`CP-1066 · CA-01 · ${n} a la vez, acceso vencido`,async({browser})=>{const r=await Promise.all([0,1].map(async()=>{const o=[];for(let i=0;i<5;i++){const c=await nuevo(browser);await entrar(c,'trab');const s=await sid(c);await vencerAcceso(c);let ref=0;c.on('request',q=>{if(q.url().endsWith('/auth/refresh'))ref++})
  24 |       const ps=await Promise.all(urls.map(()=>c.newPage()));await Promise.all(ps.map((p,j)=>p.goto(urls[j])));await Promise.all(ps.map(p=>p.waitForLoadState('networkidle')));await ps[0].waitForTimeout(500)
  25 |       const e=await Promise.all(ps.map(async p=>ruta(p)==='/login'?'login':await p.getByText('Inicia sesión para ver').count()?'pide sesión':'abierta'));o.push({e,ref,ok:e.every(x=>x==='abierta')&&await viva(s)});await c.close()}return o}))
  26 |     const l=r.flat();console.log(`   ${n} · intentos ${l.length} · con fallo ${l.filter(x=>!x.ok).length} · renovaciones por intento ${l.map(x=>x.ref).join(' ')}`);expect(l.filter(x=>!x.ok)).toEqual([])})
  27 | const FALLOS={'la renovación no llega al servidor':['refresh','abort'],'la renovación responde 500':['refresh',500],...(process.env.QA_CONTROL?{}:{'la consulta previa se corta':['me2','abort'],'la consulta previa responde 500':['me2',500]})}
  28 | for(const [n,[que,como]] of Object.entries(FALLOS))
  29 |   test(`CP-1067 · CA-01 · acceso vencido y ${n} una vez: la sesión válida no se cierra`,async({browser})=>{const c=await nuevo(browser);await entrar(c,'admin');const s=await sid(c);await vencerAcceso(c);let me=0,hecho=false
  30 |     await c.route(que==='refresh'?'**/api/auth/refresh':'**/api/auth/me',async r=>{if(que==='me2')me++;if(!hecho&&(que==='refresh'||me===2)){hecho=true;return como==='abort'?r.abort():r.fulfill({status:500,json:{message:'Error interno'}})}return r.continue()})
  31 |     const p=await c.newPage();await p.goto(CURSO('admin').cápsulas);await p.getByText(new RegExp(TITULO+'|Bienvenido de vuelta|No se pudo verificar')).first().waitFor();await p.waitForTimeout(700)
  32 |     const v=await viva(s),t=(await p.locator('body').innerText()).replace(/\s+/g,' ').slice(0,110);console.log(`   ${n} → ${ruta(p)} · sesión en el servidor ${v?'viva':'CERRADA'} · ${t}`);await p.screenshot({path:`${EV}/EV-CP-1067_${que}-${como}.png`});await c.close();expect(hecho).toBe(true);expect({ruta:ruta(p),viva:v}).toEqual({ruta:CURSO('admin').cápsulas,viva:true})})
  33 | test('CP-1068 · sin navigator.locks: una pestaña renueva bien (y medida con 2 a la vez)',async({browser})=>{const abrir=async k=>{const c=await nuevo(browser);await c.addInitScript(()=>Object.defineProperty(Navigator.prototype,'locks',{get:()=>undefined}));await entrar(c,'admin');await vencerAcceso(c);const ps=await Promise.all(Array.from({length:k},()=>c.newPage()));await Promise.all(ps.map((p,i)=>p.goto(Object.values(CURSO('admin'))[i])))
  34 |     for(const p of ps)await p.getByText(new RegExp(TITULO+'|Bienvenido de vuelta')).first().waitFor();await ps[0].waitForTimeout(400);const e=ps.map(p=>ruta(p)==='/login'?'login':'abierta');await c.close();return e}
  35 |   expect(await abrir(1)).toEqual(['abierta']);const l=[];for(let i=0;i<8;i++)l.push(await abrir(2));console.log(`   sin navigator.locks · 2 pestañas · sesión cerrada en ${l.filter(x=>x.includes('login')).length} de ${l.length}`)})
  36 | 
```