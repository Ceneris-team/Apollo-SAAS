// QA HU-77 R2 · re-testing de DEF-267 (CP-1177): corte de red al consultar el impacto, al confirmar y al cargar, con reintento, en tres dispositivos.
const {chromium,webkit,devices}=require('../../../../apps/api/node_modules/playwright/test'),L=require('./lib.cjs'),{id}=L
const ES='Sin conexión. Comprueba tu conexión de red y vuelve a intentarlo.',EV=L.EV;let mal=0
const ok=(d,q,b,x='')=>{if(!b)mal++;console.log(b?'PASA ':'FALLA',d,'·',q,x)}
const CASOS=[['laptop',chromium,{viewport:{width:1366,height:768}},831,'t001'],['android',chromium,devices['Pixel 7'],832,'t003'],['iphone',webkit,devices['iPhone 15'],833,'t012']]
;(async()=>{for(const[,,,n,u]of CASOS)if(!(await L.sql('select 1 from capacitaciones where id=$1',[id(n)])).length){await L.curso(n,'Curso DEF-267 '+n,{asignar:[u]});await L.aprobado(u,n,'2025-03-10T15:00:00Z',17)}
await Promise.all(CASOS.map(async([d,b,o,n])=>{const w=await b.launch(d==='iphone'?{executablePath:process.env.QA_WEBKIT}:{});try{
 const c=await w.newContext({...o,baseURL:'http://localhost:5377',locale:'es-PE'}),p=await c.newPage();await p.request.post('/api/auth/login',{data:{subdominio:'qa-hu77-a',usuario:'admin.a',password:L.sec.clave}})
 await p.goto(`/admin/capacitaciones/${id(n)}/revision`);const f=p.getByRole('form',{name:'Vigencia de la capacitación'}),campo=p.getByLabel(/Vigencia en meses/),g=f.getByRole('button',{name:'Guardar vigencia'}),al=f.getByRole('alert'),dl=p.getByRole('alertdialog')
 await campo.fill('6');await c.setOffline(true);await g.click();await al.waitFor();const t=(await al.innerText()).trim();ok(d,'sin conexión, aviso en español',t===ES,t);ok(d,'conserva lo escrito',await campo.inputValue()==='6')
 await p.waitForTimeout(500);const todo=await p.locator('body').innerText();ok(d,'ningún texto técnico en la página',!/failed|fetch/i.test(todo));await p.screenshot({path:`${EV}/def267-sin-conexion-${d}.png`})
 await c.setOffline(false);await g.click();await dl.waitFor();ok(d,'al volver la conexión, el reintento avanza',true)
 await c.setOffline(true);await dl.getByRole('button',{name:'Guardar vigencia'}).click();await dl.getByText(ES).waitFor();ok(d,'sin conexión al confirmar, aviso en el diálogo',true)
 await c.setOffline(false);await dl.getByRole('button',{name:'Guardar vigencia'}).click();await f.getByText('Vigencia guardada.').waitFor();ok(d,'reintenta y guarda',(await L.sql('select vigencia_meses v from capacitaciones where id=$1',[id(n)]))[0].v===6)
 await p.route('**/vigencia',r=>r.abort());await p.reload();await al.waitFor();const k=(await al.innerText()).trim();ok(d,'si falla la carga, aviso en español','No se pudo conectar con el servidor. Vuelve a intentarlo.'===k,k)
 await p.unroute('**/vigencia');await f.getByRole('button',{name:'Reintentar'}).click();await campo.waitFor();ok(d,'Reintentar carga la vigencia',await campo.inputValue()==='6')
}catch(e){ok(d,'recorrido',false,e.message.slice(0,300))}finally{await w.close()}}));console.log(mal?mal+' fallas':'sin fallas');process.exit(mal?1:0)})()
