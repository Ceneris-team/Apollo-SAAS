const q=require('./lib.cjs'),{chromium}=require(q.R+'/apps/api/node_modules/playwright/test')
;(async()=>{let ok=true;const v=(n,c,x='')=>{ok&&=!!c;console.log(c?'PASA ':'FALLA',n,x)}
const d=await q.nuevo();const b=await chromium.launch({channel:'msedge'}),p=await b.newPage({viewport:{width:1366,height:900}});const err=[];p.on('pageerror',e=>err.push(e.message))
await p.goto('http://localhost:5327/login');await p.fill('#subdominio','qa-hu27-a');await p.fill('#usuario','hu27.sup');await p.fill('#password',q.sec.clave);await p.click('button[type=submit]');await p.waitForURL(u=>!u.pathname.startsWith('/login'));v('Smoke · login de supervisor',true,new URL(p.url()).pathname)
await p.goto(`http://localhost:5327/supervisor/capacitaciones/${d.c}/capsulas/${d.p}/juego`);await p.getByRole('button',{name:'Generar escenario con IA'}).waitFor();v('Smoke · abre el editor del juego',true);await p.screenshot({path:q.EV+'/smoke-editor.png'});v('Smoke · sin errores de página',!err.length,err.join('|'));await b.close()
const g=await q.generar('sup',d,'Enchufe dañado');v('Sanity · generar un escenario válido',g.s===201,`HTTP ${g.s} ${g.j.contenido?.templateId}`)
const x=await q.generar('sup',d,'  ');v('Sanity · tema vacío rechazado',x.s===400,`HTTP ${x.s} «${x.m}»`)
const y=await q.generar('sup',await q.nuevo(),'[una_opcion] sanity');v('Sanity · salida inválida ya no da 500',y.s!==500,`HTTP ${y.s} «${y.m}»`)
process.exit(ok?0:1)})().catch(e=>{console.error(e.message);process.exit(1)})
