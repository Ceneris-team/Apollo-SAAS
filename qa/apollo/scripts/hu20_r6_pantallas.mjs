// QA HU-20 R6 · CP-996: pantallas de carga bajo demanda por rol (sin blanco, sin errores, sin trozos 404).
import { readFileSync, writeFileSync } from 'node:fs'; import { createRequire } from 'node:module'; import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH); const out = process.argv[2];
const PASS = readFileSync('.env.qa.ui','utf8').match(/^QA_UI_PASSWORD="?([^"\r\n]*)/m)[1], SU = readFileSync('.env.qa.ui','utf8').match(/^QA_UI_USUARIO="?([^"\r\n]*)/m)[1];
const web='http://localhost:4173', id=n=>`20200000-0000-4000-8000-${String(n).padStart(12,'0')}`, c=id(201);
const curso=(e,x)=>x.map(s=>`/${e}/capacitaciones/${c}/${s}`);
const roles={
 admin:['hu20.admin.a','qa-hu20-a',['/admin','/admin/capacitaciones','/admin/capacitaciones/matriz-puestos','/admin/firmas','/admin/contenido-ia','/admin/evaluacion','/admin/reportes','/admin/usuarios','/admin/verificaciones-identidad','/admin/sedes','/admin/areas-puestos','/admin/archivos','/admin/certificado','/perfil',...curso('admin',['materiales','capsulas','imagenes','recorrido','preguntas','nota','revision','resultados'])]],
 supervisor:['hu20.sup1.a','qa-hu20-a',['/supervisor','/supervisor/equipo','/supervisor/capacitaciones','/supervisor/reportes','/supervisor/archivos','/supervisor/verificaciones-identidad',...curso('supervisor',['materiales','capsulas','imagenes','recorrido','preguntas','nota','revision'])]],
 trabajador:['hu20.trab.a','qa-hu20-a',['/trabajador','/trabajador/capacitaciones','/trabajador/progreso',`/trabajador/capacitaciones/${id(651)}`,`/trabajador/capacitaciones/${id(651)}/capsulas/${id(671)}/diapositivas`,`/trabajador/capacitaciones/${id(651)}/capsulas/${id(671)}/diapositivas?consulta=1`]],
 superadmin:[SU,null,['/superadmin','/superadmin/empresas','/superadmin/firmas']]};
const b=await chromium.launch({channel:'msedge'}); const filas=[];
if(process.argv[3])for(const k in roles)if(k!==process.argv[3])delete roles[k];
await Promise.all(Object.entries(roles).map(async([rol,[u,sd,rutas]])=>{
 const ctx=await b.newContext({viewport:{width:1366,height:768},locale:'es-PE'}); const p=await ctx.newPage(); let err=[];
 p.on('pageerror',e=>err.push('js: '+e.message.slice(0,150))); p.on('response',r=>{if(r.status()>=400&&!/auth\/refresh/.test(r.url()))err.push(r.status()+' '+new URL(r.url()).pathname.slice(0,110))});
 await p.goto(web+'/login'); if(sd)await p.locator('#subdominio').fill(sd); await p.getByLabel('Usuario',{exact:true}).fill(u); await p.getByLabel('Contraseña',{exact:true}).fill(PASS); await p.getByRole('button',{name:/ingresar|iniciar/i}).click();
 await p.waitForURL(x=>!x.pathname.startsWith('/login'),{timeout:20000}).catch(()=>{});
 for(const r of rutas){err=[]; await p.goto(web+r); await p.waitForLoadState('networkidle',{timeout:10000}).catch(()=>{}); await p.waitForTimeout(300);
  const s=await p.evaluate(()=>({url:location.pathname,titulo:(document.querySelector('h1,h2')?.innerText??'').slice(0,60),texto:document.body.innerText.trim().length,cargando:/Verificando tu sesión|Cargando…$/.test(document.body.innerText)}));
  const ok=s.texto>40&&!s.cargando&&s.url===r.split('?')[0]&&!err.some(e=>e.startsWith('js')||/assets/.test(e)||/^5/.test(e)); const f={rol,ruta:r.replace(/20200000-0000-4000-8000-0+/g,'…'),ok,...s,err}; delete f.url; if(s.url!==r.split('?')[0])f.llego=s.url; filas.push(f); console.log((ok?'OK   ':'FAIL ')+JSON.stringify(f)); }
 await p.screenshot({path:join(out,`EV-CP-996-${rol}.png`)}); await ctx.close();}));
await b.close(); writeFileSync(join(out,`cp996${process.argv[3]??""}.json`),JSON.stringify(filas,null,2)); console.log(filas.filter(f=>f.ok).length+'/'+filas.length);
