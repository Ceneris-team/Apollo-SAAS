import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const salida = process.argv[2];
const env = Object.fromEntries(readFileSync('.env.qa.ui','utf8').split(/\r?\n/).filter(l=>/^[A-Z_]+=/.test(l)).map(l=>{const [k,...v]=l.split('=');return [k,v.join('=').replace(/^"|"$/g,'')]}));
const web='http://qa-hu19-a.app.localhost:5173';
const res=[]; const check=(cp,n,e,o,ok,ev='')=>{res.push({cp,nombre:n,esperado:e,obtenido:String(o),resultado:ok?'Aprobado':'Fallido',evidencia:ev});console.log(`${ok?'OK  ':'FAIL'} ${cp} · ${n} → ${o}`)};
const b = await chromium.launch({channel:'msedge'});
try {
const ctx = await b.newContext({viewport:{width:1440,height:900},locale:'es-PE'}); const p = await ctx.newPage();
await p.goto(`${web}/login`);
await p.getByLabel('Usuario',{exact:true}).fill('hu19.trab.a');
await p.getByLabel('Contraseña',{exact:true}).fill(env.QA_UI_PASSWORD);
await p.getByRole('button',{name:/ingresar|iniciar/i}).click();
await p.waitForURL(u=>!u.pathname.startsWith('/login'));
await p.getByRole('link',{name:'Mis capacitaciones'}).first().click();
await p.waitForLoadState('networkidle'); await p.waitForTimeout(1200);
await p.screenshot({path:`${salida}/EV-DEF-41-R3-K_trabajador-mis-capacitaciones.png`,fullPage:true});
const curso = p.getByText('Inducción en seguridad (QA HU19)').first();
const vis = await curso.isVisible().catch(()=>false);
check('CP-167','El trabajador ve el curso asignado en «Mis capacitaciones»','Curso visible',`visible=${vis} · url=${new URL(p.url()).pathname}`,vis,'EV-DEF-41-R3-K_trabajador-mis-capacitaciones.png');
if (vis) {
  await p.getByRole('button',{name:'Empezar'}).first().click(); await p.waitForTimeout(3500);
  const abrir = p.getByRole('button',{name:/iniciar|comenzar|continuar|ver cápsulas|empezar/i}).first();
  console.log('url tras click:', p.url(), '· botones:', await p.getByRole('button').evaluateAll(bs=>bs.map(x=>x.textContent.trim()).filter(Boolean).slice(0,15)));
  await p.screenshot({path:`${salida}/EV-DEF-41-R3-L_trabajador-recorrido.png`,fullPage:false});
  const txt = await p.locator('body').innerText();
  const pos=['Reglamento','Bienvenida','Uso de EPP'].map(x=>txt.indexOf(x));
  check('CP-167','La pantalla del trabajador muestra los pasos en el orden guardado','Reglamento → Bienvenida → Uso de EPP',pos.join(' < '),pos.every((q,i)=>q>=0&&(i===0||q>pos[i-1])),'EV-DEF-41-R3-L_trabajador-recorrido.png');
}
await ctx.close();
} catch(e){ check('ERROR','interrumpida','-',e.message.split('\n')[0],false); }
await b.close();
writeFileSync(`${salida}/hu19-trabajador-r3.json`,JSON.stringify({resultados:res},null,2));
