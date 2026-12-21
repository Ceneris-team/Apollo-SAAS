// Recaptura en vista (sin fullPage) de DEF-95 y del conflicto 409; misma app, datos y pasos que e2e-retest.cjs e historia-conflicto.cjs.
const fs=require('node:fs');const path=require('node:path');const assert=require('node:assert/strict');const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'../../../../..');const {chromium}=require(path.join(root,'apps/api/node_modules/playwright'));
const pass=fs.readFileSync(path.join(root,'qa/apollo/_local/hu25/secreto.txt'),'utf8').trim();
const psql=sql=>execFileSync('docker',['exec','-i','apollo-qa-db','psql','-U','apollo','-d','apollo_hu23_r2_qa','-At','-v','ON_ERROR_STOP=1'],{input:sql,encoding:'utf8'}).trim();
const base='http://localhost:5173/supervisor/capacitaciones/';
const errorCourse=psql("SELECT capacitacion_id FROM generaciones_paquete_ia WHERE estado='ERROR' AND motivo LIKE 'No se pudo encolar%' ORDER BY creado_en DESC LIMIT 1;");
const c='823aa1c3-2d19-4048-8315-26a96b83ab5d';
const gen=psql(`SELECT id FROM generaciones_paquete_ia WHERE capacitacion_id='${c}' AND estado='COMPLETADO' LIMIT 1`);
const state=s=>psql(`UPDATE generaciones_paquete_ia SET estado='${s}' WHERE id='${gen}'`);
(async()=>{const browser=await chromium.launch({channel:'msedge'});const page=await browser.newPage({viewport:{width:1366,height:900},locale:'es-PE'});const out=[];
try{
await page.goto('http://localhost:5173/login');await page.fill('#subdominio','qa-hu25-a');await page.fill('#usuario','hu25.sup1');await page.fill('#password',pass);await page.click('button[type=submit]');await page.waitForURL(u=>!u.pathname.startsWith('/login'),{timeout:20000});
// DEF-95: cola sin configurar
await page.goto(`${base}${errorCourse}/materiales`);await page.getByText('No se pudo encolar la generación. Reintenta más tarde.').waitFor({timeout:15000});
let rp=page.waitForResponse(r=>r.url().endsWith('/paquete-ia')&&r.request().method()==='POST');await page.getByRole('button',{name:'Reintentar generación'}).click();let res=await rp;const body=await res.json();
await page.getByText(/SQS_QUEUE_URL is required/).first().waitFor({timeout:10000});await page.evaluate(()=>window.scrollTo(0,0));await page.waitForTimeout(300);
await page.screenshot({path:path.join(__dirname,'vista-def95-cola-sin-configuracion.png')});out.push(`DEF-95 POST HTTP ${res.status()} «${body.message}» visible en pantalla`);
// CP-576: conflicto 409 (estado anterior ERROR, completada en paralelo)
if(gen){state('ERROR');await page.goto(`${base}${c}/materiales`);const b=page.getByRole('button',{name:'Reintentar generación'});await b.waitFor();state('COMPLETADO');
rp=page.waitForResponse(r=>r.url().endsWith('/paquete-ia')&&r.request().method()==='POST');await b.click();res=await rp;assert.equal(res.status(),409);
await page.getByText('Esta capacitación ya tiene un paquete generado. Puedes editar el contenido del borrador.').first().waitFor();await page.evaluate(()=>window.scrollTo(0,0));await page.waitForTimeout(300);
await page.screenshot({path:path.join(__dirname,'vista-cp576-conflicto-409.png')});out.push('CP-576 POST HTTP 409 mensaje en español visible');}
}finally{if(gen)state('COMPLETADO');await browser.close();}
console.log(out.join('\n'));})().catch(e=>{console.error(e);process.exit(1)});
