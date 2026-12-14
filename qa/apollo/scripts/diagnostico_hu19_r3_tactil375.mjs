import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const env = Object.fromEntries(readFileSync('.env.qa.ui','utf8').split(/\r?\n/).filter(l=>/^[A-Z_]+=/.test(l)).map(l=>{const [k,...v]=l.split('=');return [k,v.join('=').replace(/^"|"$/g,'')]}));
const web='http://qa-hu19-a.app.localhost:5173';
const b = await chromium.launch({channel:'msedge'});
async function sesion(opts){
  const ctx = await b.newContext({locale:'es-PE',...opts}); const p = await ctx.newPage();
  await p.goto(`${web}/login`);
  await p.getByLabel('Usuario',{exact:true}).fill('hu19.admin.a');
  await p.getByLabel('Contraseña',{exact:true}).fill(env.QA_UI_PASSWORD);
  await p.getByRole('button',{name:/ingresar|iniciar/i}).click();
  await p.waitForURL(u=>!u.pathname.startsWith('/login'));
  await p.goto(`${web}/admin/capacitaciones/19190000-0000-4000-8000-000000000208/capsulas`);
  await p.getByRole('heading',{name:'Así lo verá el trabajador'}).waitFor();
  return {ctx,p};
}
const lista = (p)=>p.getByRole('button',{name:/^Mover «/}).evaluateAll(bs=>bs.map(x=>x.getAttribute('aria-label').replace(/^Mover «(.*)», posición.*$/,'$1')).join('|'));
const box = async (p,t)=>p.getByRole('button',{name:new RegExp(`^Mover «${t}»`)}).boundingBox();
// A) 375 con ratón (sin tacto): separa diseño móvil de tacto
{ const {ctx,p}=await sesion({viewport:{width:375,height:812}});
  const a=await box(p,'Uso de EPP'), d=await box(p,'Bienvenida');
  await p.mouse.move(a.x+a.width/2,a.y+a.height/2); await p.mouse.down();
  for(let i=1;i<=20;i++) await p.mouse.move(a.x+a.width/2, a.y+a.height/2+((d.y-a.y-8)*i)/20);
  await p.waitForTimeout(200); await p.mouse.up(); await p.waitForTimeout(400);
  console.log('A) 375 ratón:', await lista(p)); await ctx.close(); }
// B) 375 con tacto, distintos destinos y esperas
for (const [dest,esp] of [['Bienvenida',260],['Bienvenida',600],['Reglamento',600]]) {
  const {ctx,p}=await sesion({viewport:{width:375,height:812},hasTouch:true,isMobile:true});
  const cdp=await ctx.newCDPSession(p);
  const a=await box(p,'Uso de EPP'), d=await box(p,dest);
  const ox=a.x+a.width/2, oy=a.y+a.height/2, dy=d.y+d.height/2;
  console.log(`B) destino=${dest} espera=${esp} handle origen=(${Math.round(ox)},${Math.round(oy)}) destino y=${Math.round(dy)} scrollY=${await p.evaluate(()=>scrollY)}`);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:ox,y:oy}]});
  await p.waitForTimeout(esp);
  for(let i=1;i<=20;i++){ await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:ox,y:oy+((dy-oy)*i)/20}]}); await p.waitForTimeout(16); }
  await p.waitForTimeout(250);
  console.log('   durante:', await lista(p), 'scrollY=',await p.evaluate(()=>scrollY));
  await p.screenshot({path:`${process.argv[2]}/diag-tactil375-${dest}-${esp}-durante.png`});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); await p.waitForTimeout(500);
  console.log('   al soltar:', await lista(p), 'scrollY=',await p.evaluate(()=>scrollY));
  await ctx.close();
}
await b.close();
