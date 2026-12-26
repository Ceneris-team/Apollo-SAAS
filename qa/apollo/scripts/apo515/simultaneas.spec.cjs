// QA APO-515 · CP-1056 · CA-01: varias pestañas a la vez con la sesión vigente y el acceso de 5 min vencido.
const {test,expect}=require('../../../../apps/api/node_modules/playwright/test')
const {sec,EV,sql,entrar,vencerAcceso,CURSO,ruta,TITULO}=require('./lib.cjs')
const URLS=Object.values(CURSO('admin'))
const estado=async p=>{await p.getByText(new RegExp(`${TITULO}|Bienvenido de vuelta|No se pudo verificar`)).first().waitFor();await p.waitForTimeout(400);return ruta(p)==='/login'?'login':'abierta'}
async function intento(browser,n,vencer,captura){const ctx=await browser.newContext({baseURL:process.env.QA_WEB||'http://localhost:5334',locale:'es-PE',viewport:{width:1366,height:768}})
  await entrar(ctx,'admin');const k=(await ctx.cookies()).find(x=>x.name==='apollo_access').value,sid=JSON.parse(Buffer.from(k.split('.')[1],'base64url')).sid
  if(vencer)await vencerAcceso(ctx)
  const ps=await Promise.all(Array.from({length:n},()=>ctx.newPage()));await Promise.all(ps.map((p,i)=>p.goto(URLS[i%4])));const e=await Promise.all(ps.map(estado))
  // Una pestaña que sí abrió, ¿sigue viva? Se recarga como haría el usuario.
  const viva=(await sql('select count(*)::int n from sesiones where familia_id=$1 and revocada_en is null and reemplazada_por_id is null',[sid]))[0].n>0
  if(captura&&e.includes('login'))await ps[e.indexOf('login')].screenshot({path:`${EV}/${captura}.png`})
  await ctx.close();return{e,viva,ok:viva&&!e.includes('login')}}
async function serie(browser,veces,n,vencer,captura){const r=[];for(let i=0;i<veces;i++)r.push(await intento(browser,n,vencer,captura))
  const mal=r.filter(x=>!x.ok);console.log(`   ${n} pestañas · acceso ${vencer?'vencido':'vigente'} · intentos ${veces} · con la sesión cerrada ${mal.length} · ${r.map(x=>x.e.join('+')+(x.viva?'':' [revocada]')).join(' | ')}`)
  expect(mal.length,`${mal.length} de ${veces} intentos terminaron con la sesión cerrada`).toBe(0)}
test('CP-1056 · CA-01 · control: 4 pestañas a la vez con el acceso vigente',({browser})=>serie(browser,5,4,false))
test('CP-1056 · CA-01 · 2 pestañas a la vez con el acceso vencido (sesión de 30 min vigente)',({browser})=>serie(browser,10,2,true,'EV-CP-1056-A_dos-pestanas-login'))
test('CP-1056 · CA-01 · 4 pestañas a la vez con el acceso vencido (navegador que restaura pestañas)',({browser})=>serie(browser,5,4,true))
test('CP-1056 · CA-01 · Ctrl+clic en un enlace del editor con el acceso vencido',async({browser})=>{
  const r=await Promise.all([1,2,3].map(async()=>{const ctx=await browser.newContext({baseURL:process.env.QA_WEB||'http://localhost:5334',locale:'es-PE',viewport:{width:1366,height:768}});await entrar(ctx,'admin');const a=await ctx.newPage();await a.goto(CURSO('admin').recorrido);const enlace=a.locator(`a[href="${CURSO('admin').cápsulas}"]`).first();await enlace.waitFor()
    const s=[];for(let i=0;i<2;i++){await a.waitForTimeout(15500);await vencerAcceso(ctx);const [b]=await Promise.all([ctx.waitForEvent('page'),enlace.click({modifiers:['Control']})]);s.push([await estado(b),ruta(a)==='/login'?'login':'abierta']);if(s.at(-1).includes('login'))break;await b.close()}
    await ctx.close();return s}))
  const l=r.flat(),mal=l.filter(x=>x.includes('login'));console.log(`   Ctrl+clic · intentos ${l.length} · con la sesión cerrada ${mal.length} · [nueva, original] ${JSON.stringify(l)}`);expect(mal.length,`${mal.length} de ${l.length} intentos terminaron en el login`).toBe(0)})
