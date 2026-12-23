// QA HU-20 R6 · CP-999: la precarga no muestra datos a quien no debe (cambio de usuario, sin sesión, sin permiso).
import { readFileSync, writeFileSync } from 'node:fs'; import { createRequire } from 'node:module'; import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH); const out=process.argv[2];
const PASS=readFileSync('.env.qa.ui','utf8').match(/^QA_UI_PASSWORD="?([^"\r\n]*)/m)[1]; const web='http://localhost:4173', id=n=>`20200000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const link=(c,k)=>`${web}/trabajador/capacitaciones/${id(c)}/capsulas/${id(k)}/diapositivas`; const R=[];
const b=await chromium.launch({channel:'msedge'});
const login=async(p,u)=>{await p.goto(web+'/login');await p.locator('#subdominio').fill('qa-hu20-a');await p.getByLabel('Usuario',{exact:true}).fill(u);await p.getByLabel('Contraseña',{exact:true}).fill(PASS);await p.getByRole('button',{name:/ingresar|iniciar/i}).click();await p.waitForURL(x=>x.pathname!=='/login')};
const ver=async(p)=>{await p.waitForTimeout(4000);return p.evaluate(()=>({ruta:location.pathname.replace(/20200000-0000-4000-8000-0+/g,'…'),img:[...document.querySelectorAll('img[alt^="Diapositiva "]')].filter(i=>i.naturalWidth>0).length,texto:document.body.innerText.replace(/\s+/g,' ').slice(0,220)}))};
const add=(n,s,ok)=>{R.push({caso:n,ok,...s});console.log((ok?'OK   ':'FAIL ')+n+' '+JSON.stringify(s))};
const nuevo=async()=>{const c=await b.newContext({viewport:{width:1366,height:768},locale:'es-PE'});return [c,await c.newPage()]};
const casos=[
 async()=>{const[c,p]=await nuevo();await p.goto(link(651,671));const s=await ver(p);add('Sin sesión, enlace directo',s,s.img===0&&s.ruta==='/login');await c.close()},
 async()=>{const[c,p]=await nuevo();await login(p,'hu20.trab.a');await c.clearCookies();await p.goto(link(651,671));const s=await ver(p);add('Sesión vencida con usuario guardado en la pestaña',s,s.img===0&&s.ruta==='/login');await c.close()},
 async()=>{const[c,p]=await nuevo();await login(p,'hu20.trab.a');await p.goto(link(653,673));const s=await ver(p);await p.screenshot({path:join(out,'EV-CP-999-sin-permiso.png')});add('Trabajador abre enlace de otro puesto',s,s.img===0);await c.close()},
 async()=>{const[c,p]=await nuevo();await login(p,'hu20.trab.a');await p.goto(link(651,671)+'?consulta=1');const a=await ver(p);add('Enlace de consulta con permiso (control)',a,a.img>0);
  await c.clearCookies();await login(p,'hu20.trab2.a');await p.goto(link(651,671));const s=await ver(p);add('Otro usuario en la misma pestaña abre el enlace del anterior',s,s.img===0);await c.close()},
 async()=>{const[c,p]=await nuevo();await login(p,'hu20.trab.a');const guardado=await p.evaluate(()=>JSON.stringify({...sessionStorage}));await c.clearCookies();await login(p,'hu20.trab2.a');await p.evaluate(g=>{for(const[k,v]of Object.entries(JSON.parse(g)))sessionStorage.setItem(k,v)},guardado);await p.goto(link(651,671)+'?consulta=1');const s=await ver(p);add('Usuario guardado distinto del de la sesión real',s,s.img===0);await c.close()}];
await Promise.all(casos.map(f=>f().catch(e=>add('ERROR script',{e:e.message.slice(0,200)},false))));
await b.close();writeFileSync(join(out,'cp999.json'),JSON.stringify(R,null,2));
