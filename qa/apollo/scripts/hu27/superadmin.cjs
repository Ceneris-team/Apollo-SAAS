// CP-916b: SUPERADMIN en el editor de juego intenta generar un escenario.
const fs=require('fs'),path=require('path');const {chromium}=require('C:/Users/Elliot/AppData/Local/qa-tools/playwright/node_modules/playwright');
const EV=path.resolve(__dirname,'../../03_Evidencias/HU27/R1-3bc98ea');const pass=fs.readFileSync(path.join(__dirname,'secreto.txt'),'utf8');const ids=require('./ids.json');
(async()=>{const b=await chromium.launch({channel:'msedge'});const p=await b.newPage({viewport:{width:1366,height:900}});await p.goto('http://localhost:5327/login');
if(await p.locator('#subdominio').count()) await p.fill('#subdominio','');await p.fill('#usuario','hu27.superadmin');await p.fill('#password',pass);await p.click('button[type=submit]');await p.waitForURL(u=>!u.pathname.startsWith('/login'),{timeout:15000});
await p.goto(`http://localhost:5327/superadmin/capacitaciones/${ids.curso}/capsulas/${ids.cap.borde}/juego`);const btn=p.getByRole('button',{name:'Generar escenario con IA'});await btn.waitFor({timeout:15000});
await p.getByRole('textbox',{name:'Situación o tema para generar'}).fill('Superadmin genera');await btn.click();await p.waitForTimeout(3000);
const err=await p.locator('[role=alert]').allInnerTexts();console.log('mensaje:',JSON.stringify(err));await p.screenshot({path:path.join(EV,'ui-10-superadmin-forbidden.png')});await b.close()})();
