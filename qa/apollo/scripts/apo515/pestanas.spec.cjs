// QA APO-515 (HU-19) · CA-01 a CA-03 en la app real (build de producción de dev 1dd323ef).
const {test,expect}=require('../../../../apps/api/node_modules/playwright/test')
const {sec,EV,sql,cred,entrar,vencerAcceso,vigilar,CURSO,RESTO,ruta,TITULO}=require('./lib.cjs')
const foto=(p,n)=>p.screenshot({path:`${EV}/${n}.png`})
const TEXTO={capacitaciones:'Listado de capacitaciones','matriz de puestos':'Matriz de asignaciones por puesto',usuarios:'Listado de usuarios',firmas:'Catálogo de firmantes',certificado:'Firmantes predeterminados',equipo:'Mi equipo',archivos:'Archivos del equipo'}
const abrir=async(ctx,url)=>{const p=await ctx.newPage();await p.goto(url);return p}
const abierta=async(p,url,texto=TITULO,titular=false)=>{await expect(titular?p.getByRole('heading',{name:texto}).first():p.getByText(texto).first()).toBeVisible();expect(ruta(p)).toBe(url)}
async function todas(ctx,paginas){for(const [n,url] of Object.entries(paginas)){await test.step(`${n} · ${url}`,async()=>{const p=await abrir(ctx,url);expect(await p.evaluate(()=>1)).toBe(1);await abierta(p,url,n==='inicio'?(url==='/admin'?'Estado de la formación':'Inicio de supervisión'):TEXTO[n],n==='equipo');await p.close()})}}

test('Smoke · login en pantalla y editor en una pestaña nueva',async({page,context})=>{
  await page.goto('/login');await page.locator('#subdominio').fill('qa-apo515-a');await page.locator('#usuario').fill('admin');await page.locator('#password').fill(sec.clave)
  await page.keyboard.press('Enter');await page.waitForURL('**/admin')
  const p=await context.newPage();expect(await p.evaluate(()=>{try{return sessionStorage.length}catch{return 0}})).toBe(0)
  await p.goto(CURSO('admin').cápsulas);await abierta(p,CURSO('admin').cápsulas)
})
for(const [cp,u,e] of [['CP-1051','admin','admin'],['CP-1052','sup','supervisor']])
  test(`${cp} · CA-01 · ${e}: URL pegada en pestaña nueva abre cápsulas, materiales, recorrido y capacitaciones`,async({context})=>{
    const v=await vigilar(context);await entrar(context,u);await todas(context,CURSO(e))
    const p=await abrir(context,CURSO(e).cápsulas);await abierta(p,CURSO(e).cápsulas);await foto(p,`EV-${cp}_${e}-capsulas-pestana-nueva`);expect(v.malos()).toEqual([])})
for(const [u,e] of [['admin','admin'],['sup','supervisor']])
  test(`CP-1053 · CA-01 · ${e}: las demás páginas con control de acceso abren en pestaña nueva`,async({context})=>{
    const v=await vigilar(context);await entrar(context,u);await todas(context,RESTO(e));expect(v.malos()).toEqual([])})
test('CP-1054 · CA-01 · con red lenta se ve la carga y nunca «No tienes permiso»',async({context})=>{
  const v=await vigilar(context);await entrar(context,'admin');await context.route('**/api/auth/me',async r=>{await new Promise(x=>setTimeout(x,2500));await r.continue()})
  for(const url of Object.values(CURSO('admin'))){const p=await abrir(context,url);await expect(p.getByText('Verificando tu sesión')).toBeVisible();if(url.endsWith('/capsulas'))await foto(p,'EV-CP-1054_carga-laptop');await expect(p.getByText('Verificando tu sesión')).toBeHidden();expect(ruta(p)).toBe(url);await p.close()}
  expect(v.malos()).toEqual([])})
for(const [u,e] of [['admin','admin'],['sup','supervisor']])
  test(`CP-1055 · CA-01 · ${e}: con el acceso de 5 min vencido, una pestaña nueva renueva la sesión`,async({context})=>{
    const v=await vigilar(context);await entrar(context,u)
    for(const url of Object.values(CURSO(e))){await vencerAcceso(context);const p=await abrir(context,url);await expect(p.getByText(url.endsWith('capacitaciones')?'Listado de capacitaciones':TITULO).first()).toBeVisible();expect(ruta(p)).toBe(url);await p.close()}
    expect(v.malos()).toEqual([])})
const certificado=async(context,vencido,ev)=>{await entrar(context,'trab');if(vencido)await vencerAcceso(context);const p=await abrir(context,`/certificados/${sec.codigo}/documento`)
  await expect(p.getByText(/Inicia sesión para ver tu certificado|Descargar certificado/).first()).toBeVisible();await foto(p,ev);await expect(p.getByText('Inicia sesión para ver tu certificado')).toHaveCount(0)}
test('CP-1055 · CA-01 · trabajador: certificado en pestaña nueva con acceso vigente (control)',({context})=>certificado(context,false,'EV-CP-1055-A_certificado-acceso-vigente'))
test('CP-1055 · CA-01 · trabajador: certificado en pestaña nueva con el acceso de 5 min vencido',({context})=>certificado(context,true,'EV-CP-1055-B_certificado-acceso-vencido'))

test('CP-1057 · CA-02 · sin sesión, cada página lleva al login sin mostrar un error antes',async({context})=>{
  const v=await vigilar(context)
  for(const url of [...Object.values(CURSO('admin')),...Object.values(CURSO('supervisor')),...Object.values(RESTO('admin'))]){const p=await abrir(context,url);await p.waitForURL('**/login');await expect(p.getByText('Bienvenido de vuelta')).toBeVisible();await expect(p.getByText(TITULO)).toHaveCount(0);await p.close()}
  expect(v.malos()).toEqual([])})
test('CP-1057 · CA-02 · con el cierre lento se mantiene la carga hasta el login',async({context})=>{
  const v=await vigilar(context);await context.route('**/api/auth/logout',async r=>{await new Promise(x=>setTimeout(x,2500));await r.continue()})
  const p=await abrir(context,CURSO('admin').cápsulas);await p.waitForTimeout(1500);await expect(p.getByText('Verificando tu sesión')).toBeVisible();await p.waitForURL('**/login');await foto(p,'EV-CP-1057_login-sin-sesion');expect(v.malos()).toEqual([])})
for(const [n,q] of [['vencida','expira_en=now()-interval \'1 minute\''],['revocada','revocada_en=now()']])
  test(`CP-1058 · CA-02 · sesión ${n} en el servidor: pestaña nueva y pestaña abierta van al login`,async({context})=>{
    const v=await vigilar(context);await entrar(context,'admin');const a=await abrir(context,CURSO('admin').cápsulas);await abierta(a,CURSO('admin').cápsulas)
    const k=(await context.cookies()).find(x=>x.name==='apollo_access').value,sid=JSON.parse(Buffer.from(k.split('.')[1],'base64url')).sid
    expect((await sql(`update sesiones set ${q} where familia_id=$1 returning id`,[sid])).length).toBe(1)
    const p=await abrir(context,CURSO('admin').materiales);await p.waitForURL('**/login');await expect(p.getByText('Bienvenido de vuelta')).toBeVisible()
    await a.reload();await a.waitForURL('**/login');expect(v.malos()).toEqual([])})
test('CP-1058 · CA-02 · cerrar sesión en una pestaña: la nueva y la que quedó abierta van al login',async({context})=>{
  const v=await vigilar(context);await entrar(context,'admin');const a=await abrir(context,CURSO('admin').cápsulas),b=await abrir(context,CURSO('admin').recorrido);await abierta(a,CURSO('admin').cápsulas);await abierta(b,CURSO('admin').recorrido)
  await a.evaluate(()=>fetch('/api/auth/logout',{method:'POST',credentials:'include'}));const n=await abrir(context,CURSO('admin').materiales);await n.waitForURL('**/login')
  await b.waitForTimeout(15500);await b.mouse.click(700,740);await b.waitForURL('**/login');expect(v.malos()).toEqual([])})

test('CP-1059 · CA-03 · el trabajador no entra a ninguna URL de administrador o supervisor',async({context})=>{
  const v=await vigilar(context);await entrar(context,'trab')
  for(const url of [...Object.values(CURSO('admin')),...Object.values(CURSO('supervisor')),...Object.values(RESTO('admin')),...Object.values(RESTO('supervisor'))]){const p=await abrir(context,url);await p.waitForURL('**/trabajador');await expect(p.getByText(TITULO)).toHaveCount(0);if(url===CURSO('admin').cápsulas){await p.waitForLoadState('networkidle');await foto(p,'EV-CP-1059_trabajador-redirigido')}await p.close()}
  for(const s of ['capsulas','materiales'])expect((await context.request.get(`/api/capacitaciones/${sec.curso}/${s}`)).status()).toBe(403)
  expect(v.malos()).toEqual([])})
test('CP-1059 · CA-03 · con el acceso vencido el trabajador tampoco entra; supervisor y administrador van a su espacio',async({browser})=>{
  for(const [u,url,destino] of [['trab',CURSO('admin').cápsulas,'/trabajador'],['sup',CURSO('admin').cápsulas,'/supervisor'],['sup','/admin/usuarios','/supervisor'],['admin',CURSO('supervisor').cápsulas,'/admin']]){
    const ctx=await browser.newContext({baseURL:process.env.QA_WEB||'http://localhost:5334'});await entrar(ctx,u);await vencerAcceso(ctx);const p=await abrir(ctx,url);await p.waitForURL('**'+destino);expect(ruta(p)).toBe(destino);await ctx.close()}})
test('CP-1060 · CA-03 · la empresa B no ve el curso de la empresa A al pegar su URL',async({context})=>{
  await entrar(context,'admin.b');const c=sec.curso
  for(const url of [...Object.values(CURSO('admin')),...Object.values(RESTO('admin'))]){const p=await abrir(context,url);await p.waitForLoadState('networkidle');const t=await p.locator('body').innerText();expect(t,url).not.toContain(TITULO);expect(t,url).not.toContain('Casco y barbiquejo');if(url.endsWith('/capsulas'))await foto(p,'EV-CP-1060_empresa-b-sin-datos');await p.close()}
  for(const s of ['capsulas','materiales','preguntas'])expect((await context.request.get(`/api/capacitaciones/${c}/${s}`)).status(),s).toBe(404)})

test('CP-1061 · CA-01 · cambio de usuario en otra pestaña: manda la sesión vigente',async({context})=>{
  await entrar(context,'admin');const a=await abrir(context,CURSO('admin').cápsulas);await abierta(a,CURSO('admin').cápsulas)
  await entrar(context,'trab');const n=await abrir(context,CURSO('admin').cápsulas);await n.waitForURL('**/trabajador');await a.reload();await a.waitForURL('**/trabajador');await expect(a.getByText(TITULO)).toHaveCount(0)})
test('CP-1061 · CA-01 · clave temporal: la pestaña nueva pide cambiarla',async({context})=>{
  const v=await vigilar(context);await entrar(context,'temporal');const p=await abrir(context,CURSO('admin').cápsulas);await p.waitForURL('**/cambiar-password');expect(v.malos()).toEqual([])})
const bloqueo=async(context,u,q,deshacer,aviso)=>{const v=await vigilar(context);await entrar(context,u);await sql(q)
  try{const p=await abrir(context,CURSO('admin').cápsulas);await p.waitForURL('**/login');await expect(p.getByText(aviso).first()).toBeVisible();await foto(p,`EV-CP-1061_${u}-login`);expect(v.malos()).toEqual([])}finally{await sql(deshacer)}}
test('CP-1061 · CA-02 · usuario desactivado: va al login con el motivo, sin mostrar otro error antes',({context})=>bloqueo(context,'baja',"update usuarios set activo=false where usuario='baja'","update usuarios set activo=true where usuario='baja'",/desactivado/i))
test('CP-1061 · CA-02 · empresa suspendida: va al login con el motivo, sin mostrar otro error antes',({context})=>bloqueo(context,'admin.s',`update empresas set estado='SUSPENDIDA' where id='${sec.S}'`,`update empresas set estado='ACTIVA' where id='${sec.S}'`,/suspendida/i))
test('CP-1061 · CA-01 · API caída: avisa, no dice «No tienes permiso» y Reintentar recupera la página',async({context})=>{
  const v=await vigilar(context);await entrar(context,'admin');await context.route('**/api/auth/me',r=>r.abort());const p=await abrir(context,CURSO('admin').cápsulas)
  await expect(p.getByText('No se pudo verificar tu sesión')).toBeVisible();await foto(p,'EV-CP-1061_api-caida');await context.unroute('**/api/auth/me');await p.getByRole('button',{name:'Reintentar'}).click();await abierta(p,CURSO('admin').cápsulas);expect(v.vistos.filter(x=>/No tienes permiso/.test(x))).toEqual([])})
for(const [n,viewport] of [['laptop',{width:1366,height:768}],['celular 375',{width:375,height:667}]])
  test(`CP-1062 · usabilidad · carga y login sin desborde y con teclado · ${n}`,async({browser})=>{
    const ctx=await browser.newContext({baseURL:process.env.QA_WEB||'http://localhost:5334',viewport,locale:'es-PE'}),x=n.split(' ')[0],ancho=p=>p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)
    await entrar(ctx,'admin');await ctx.route('**/api/auth/me',async r=>{await new Promise(y=>setTimeout(y,2000));await r.continue()})
    const p=await abrir(ctx,CURSO('admin').cápsulas);await expect(p.getByText('Verificando tu sesión')).toBeVisible();expect(await ancho(p)).toBeLessThanOrEqual(0);await foto(p,`EV-CP-1062-A_carga-${x}`)
    await abierta(p,CURSO('admin').cápsulas);expect(await ancho(p)).toBeLessThanOrEqual(0);await foto(p,`EV-CP-1062-B_editor-${x}`)
    await ctx.clearCookies();const q=await abrir(ctx,CURSO('admin').cápsulas);await q.waitForURL('**/login');expect(await ancho(q)).toBeLessThanOrEqual(0);await q.locator('#subdominio').fill('qa-apo515-a');await q.locator('#usuario').fill('admin');await q.locator('#password').fill(sec.clave);await foto(q,`EV-CP-1062-C_login-${x}`);await q.locator('#password').press('Enter');await q.waitForURL(u=>u.pathname!=='/login')
    test.info().annotations.push({type:'tras el login llega a',description:ruta(q)});console.log(`   tras el login desde la URL pegada llega a: ${ruta(q)}`);await ctx.close()})
