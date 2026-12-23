// Utilidades de pantalla de la ronda 3: app real (API + web compilada) contra la base apollo_hu23_r3_qa.
const path=require('path'),fs=require('fs'),{randomUUID}=require('crypto');const root=path.resolve(__dirname,'../../../../..'),api=path.join(root,'apps/api');
process.env.DATABASE_URL=require(path.join(root,'qa/apollo/_local/hu23-r3/secretos.json')).admin;
const {chromium}=require(path.join(api,'node_modules/playwright'));const {PrismaService}=require(path.join(api,'dist/prisma/prisma.service.js'));const db=new PrismaService();
const pass=fs.readFileSync(path.join(root,'qa/apollo/_local/hu25/secreto.txt'),'utf8').trim();const id=n=>`25250000-0000-4000-8000-${String(n).padStart(12,'0')}`;
async function curso(nombre){const c=await db.capacitacion.create({data:{empresaId:id(1),creadoPorId:id(102),titulo:'QA HU-23 R3 '+nombre,descripcion:'Borrador previo',categoria:'QA',duracionMinutos:10,intentos:2}});
 await db.materialCapacitacion.create({data:{empresaId:id(1),capacitacionId:c.id,creadoPorId:id(102),clienteId:randomUUID(),nombre:'induccion.mp4',extension:'mp4',bytes:100n,hashes:{},claveS3:'qa-hu23/'+randomUUID(),estado:'LISTO',transcripcionEstado:'LISTO',transcripcionDisponible:true,transcripcion:[{inicioSeg:0,finSeg:600,texto:'Revisar el área antes de iniciar.'}],metadatos:{duracionSegundos:600}}});return c}
async function entrar(browser,puerto,w,h){const ctx=await browser.newContext({viewport:{width:w,height:h},locale:'es-PE'});const page=await ctx.newPage();const B=`http://localhost:${puerto}`;await page.goto(B+'/login');await page.fill('#subdominio','qa-hu25-a');await page.fill('#usuario','hu25.sup1');await page.fill('#password',pass);await page.click('button[type=submit]');await page.waitForURL(u=>!u.pathname.startsWith('/login'),{timeout:30000});return {ctx,page,B:B+'/supervisor/capacitaciones/',O:B}}
const VISTAS=[['laptop',1366,900],['movil',375,812]];
module.exports={chromium,db,curso,entrar,VISTAS,id}
