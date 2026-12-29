// QA HU-31 (APO-147) · ronda 5 · DEF-259 en la pantalla real, con la API en Linux y 1024 MB (dev e620853)
const {test,expect}=require('../../../../apps/api/node_modules/playwright/test'),path=require('path'),q=require('./hu31.cjs'),{F1,F2,img,sharp}=q
const ev=n=>path.resolve(__dirname,'../../03_Evidencias/HU31/R5-e620853',n+'.png'),sec=require('./secretos.json')
const S={admin:['admin.a','admin'],sup:['sup.a','supervisor'],trab:['trab.a','trabajador']}
async function entrar(page,k){const c=await q.sesion(S[k][0],'qa-hu31-a');await page.goto('/login');await page.getByLabel('Subdominio de la empresa').fill('qa-hu31-a');await page.locator('#usuario').fill(S[k][0]);await page.locator('input[type=password]').fill(sec.usuario);await page.getByRole('button',{name:'Ingresar'}).click();await page.waitForURL(u=>!u.pathname.startsWith('/login'));return c}
async function datos(c,autor='sup.a',j=q.juego([F1,F2])){const id=await q.curso(autor,q.ids.A,'Bloqueo de energía en tableros'),p=await q.capsula(id,'Ordena el bloqueo de energía',1,autor);const g=await q.guardar(c,id,p,j);if(g.s!==200)throw Error(JSON.stringify(g.j));return{id,p}}
const abrir=(page,k,id)=>page.goto(`/${S[k][1]}/capacitaciones/${id}/imagenes`)
const fila=(page,n=0)=>page.getByRole('region',{name:'Imágenes de los juegos'}).getByRole('listitem').nth(n)
const elegir=(f,a)=>f.locator('input[type=file]').setInputFiles(typeof a==='string'?img(a):a)
const cargada=l=>expect.poll(()=>l.evaluate(i=>i.complete&&i.naturalWidth)).toBe(960)
async function guardarFoto(f){await f.getByRole('button',{name:'Guardar imagen'}).click();await expect(f.getByText('Completado')).toBeVisible()}


const {execFileSync}=require('child_process'),estado=()=>execFileSync('docker',['inspect','-f','{{.State.Status}} · salida {{.State.ExitCode}} · sin memoria: {{.State.OOMKilled}}','qa-hu31-1024'],{encoding:'utf8'}).trim()
test.describe.configure({mode:'serial'})
test('control: una foto vertical de 12 MP se asigna',async({page})=>{const c=await entrar(page,'sup'),d=await datos(c,'sup.a',q.juego([F1]));await abrir(page,'sup',d.id);const f=fila(page);await elegir(f,'12mp.jpg');await expect(f.getByLabel('Vista previa del recorte 4:3')).toBeVisible();await guardarFoto(f);console.log('12 MP: Completado · API',estado())})
test('CP-1149 (DEF-259) foto vertical de 108 MP y 8,9 MB, sin tocar el recorte: se asigna y la API sigue en pie',async({page})=>{const c=await entrar(page,'sup'),d=await datos(c,'sup.a',q.juego([F1]));await abrir(page,'sup',d.id);const f=fila(page);await elegir(f,'108mp-vertical2.jpg');await expect(f.getByLabel('Vista previa del recorte 4:3')).toBeVisible({timeout:30000});await f.getByRole('button',{name:'Guardar imagen'}).click();await expect(f.getByText('Completado').or(f.getByRole('alert'))).toBeVisible({timeout:45000});await page.waitForTimeout(800);const e=estado();console.log('108 MP:',(await f.innerText()).replace(/\s+/g,' ').slice(0,400));console.log('API:',e);await f.scrollIntoViewIfNeeded();await page.screenshot({path:ev('def259-api-caida')});expect(e).toContain('running');await expect(f.getByText('Completado')).toBeVisible()})
