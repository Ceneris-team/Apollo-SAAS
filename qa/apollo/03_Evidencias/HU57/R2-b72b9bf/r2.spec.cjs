// QA HU-57 ronda 2 (APO-260): flujo real en pantalla
const {test,expect}=require(process.env.PW_TEST),L=require('./qa_hu57_lib.cjs'),fs=require('fs'),path=require('path'),{execFileSync}=require('child_process')
const {id,sql,sec}=L,nom=()=>test.info().project.name,movil=()=>nom()!=='Laptop'
const shot=(p,n,o={})=>p.screenshot({path:path.join(process.env.HU57_SALIDA,`${n}-${nom().split(' ')[0].toLowerCase()}.png`),...o})
const entrar=async(p,u)=>{await p.goto('/login');const s=p.getByRole('textbox',{name:'Subdominio de la empresa'});await s.waitFor();await s.fill('qa-hu57-a');await p.getByLabel(/^Usuario/).first().fill(u);await p.getByLabel('Contraseña',{exact:true}).evaluate((e,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}))},sec.usuario);await p.getByRole('button',{name:'Ingresar'}).click();await p.waitForURL(z=>!z.pathname.includes('login'))}
const sinConfeti=p=>p.addStyleTag({content:'canvas:not(.cert-pdf-lienzo){display:none!important}'})
const desborde=p=>p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)
const lienzo=p=>p.locator('canvas.cert-pdf-lienzo')
const cod=()=>require('../_local/hu57/codigo.json').cod
const aprobar=async(p,u,curso)=>{await entrar(p,u);await p.goto('/trabajador/capacitaciones/'+id(4,curso));await p.getByRole('button',{name:'Abrir módulo'}).click();await p.getByRole('button',{name:'Siguiente',exact:true}).last().click()
 await p.getByText(/Pregunta 1 de \d+/).first().waitFor();const n=await p.getByText(/Pregunta 1 de \d+/).first().innerText(),t=+n.match(/de (\d+)/)[1];for(let i=0;i<t;i++){const v=p.getByText('Verdadero',{exact:true});await v.nth(Math.min(i,await v.count()-1)).click();const r=p.getByRole('button',{name:'Responder'});if(await r.count())await r.last().click();if(i<t-1){const sg=p.getByRole('button',{name:/Siguiente pregunta|Siguiente/}).last();if(await sg.isVisible()&&await sg.isEnabled())await sg.click()}}
 await p.getByRole('button',{name:'Finalizar curso'}).click();await expect(p.getByText('¡Felicitaciones!')).toBeVisible()}
const abrir=async(p,c)=>{await p.goto(`/certificados/${c}/documento`);await expect(lienzo(p)).toBeVisible({timeout:40000});await sinConfeti(p)}

test('CP-557 · Aprueba en pantalla, abre el certificado y descarga el PDF',async({page})=>{
 const u={Laptop:'trab14','iPhone 15':'trab19','Pixel 7':'trab20'}[nom()],err=[];page.on('pageerror',e=>err.push(e.message))
 await aprobar(page,u,2);const t=Date.now();await shot(page,'cp557-felicitaciones');await page.getByRole('link',{name:'Ver certificado'}).click();await expect(lienzo(page)).toBeVisible({timeout:60000});await sinConfeti(page);await shot(page,'cp557-certificado',{fullPage:true})
 const [d]=await Promise.all([page.waitForEvent('download',{timeout:65000}),page.getByRole('button',{name:'Descargar certificado'}).click()]);const f=path.join(__dirname,'../_local/hu57/pdf',u+'.pdf');await d.saveAs(f);const s=(Date.now()-t)/1000;expect(s).toBeLessThan(60)
 expect(execFileSync('pdftotext',['-enc','UTF-8','-layout',f,'-'],{encoding:'utf8'})).toContain('CERTIFICADO');expect(d.suggestedFilename()).toMatch(/\.pdf$/);expect(err).toEqual([])
})
test('CP-568 · «Ver certificado» muestra el PDF del servidor, con firmas y logo',async({page})=>{
 await entrar(page,'trab15');const pdf=page.waitForResponse(r=>r.url().endsWith(`/api/certificados/${cod()}/pdf`)&&r.status()===200);await abrir(page,cod());const b=await(await pdf).body();expect(b.subarray(0,5).toString()).toBe('%PDF-')
 const [c]=await sql('select pdf_sha256 h from certificados where codigo=$1',[cod()]);expect(require('crypto').createHash('sha256').update(b).digest('hex')).toBe(c.h)
 await lienzo(page).screenshot({path:path.join(process.env.HU57_SALIDA,`cp568-lienzo-${nom().split(' ')[0].toLowerCase()}.png`)});await shot(page,'cp568-pantalla')
})
test('CP-568 · «Imprimir» manda a imprimir el mismo PDF',async({page})=>{
 await entrar(page,'trab15');await abrir(page,cod());await page.evaluate(()=>{window.__m=[];new MutationObserver(l=>l.forEach(x=>x.addedNodes.forEach(n=>{if(n.tagName==='IFRAME')window.__m.push([n.title,n.src.slice(0,5)])}))).observe(document.body,{childList:true})})
 await page.getByRole('button',{name:'Imprimir'}).click();await expect.poll(()=>page.evaluate(()=>window.__m)).toEqual([['Certificado para imprimir','blob:']])
})
test('CP-578 · La página del certificado cabe en la pantalla',async({page})=>{await entrar(page,'trab15');await abrir(page,cod());expect(await desborde(page)).toBeLessThanOrEqual(1);await shot(page,'cp578-documento',{fullPage:true})})
test('CP-571 · Nombre de 240 caracteres en pantalla',async({page})=>{await entrar(page,'trab11');const[{codigo}]=await sql('select codigo from certificados where usuario_id=$1',[id(3,11)]);await abrir(page,codigo);expect(await desborde(page)).toBeLessThanOrEqual(1);await shot(page,'cp571-nombre-largo')})
test('CP-561 · Aviso mientras se genera y cuando falla (202 simulado)',async({page})=>{
 await entrar(page,'trab15');let e='ERROR';await page.route('**/api/certificados/*/pdf',r=>r.fulfill({status:202,contentType:'application/json',body:JSON.stringify({estado:e})}))
 await page.goto(`/certificados/${cod()}/documento`);await expect(page.getByRole('alert')).toContainText(/PDF|certificado/,{timeout:20000});await sinConfeti(page);await shot(page,'cp561-error');await page.unroute('**/api/certificados/*/pdf');await page.getByRole('button',{name:'Reintentar'}).click();await expect(lienzo(page)).toBeVisible({timeout:30000})
})
test('CP-576 · Verificación pública: datos mínimos y código inexistente',async({page})=>{
 await page.goto('/certificados/'+cod());await expect(page.getByText('Vigente')).toBeVisible();const t=await page.locator('body').innerText();expect(t).not.toContain('70000015');expect(t).not.toMatch(/\/ 20/);expect(await desborde(page)).toBeLessThanOrEqual(1);await shot(page,'cp576-publica')
 await page.goto('/certificados/no-existe');await expect(page.getByRole('heading',{name:/Certificado no/})).toBeVisible();await shot(page,'cp576-inexistente')
 await page.goto('/certificados/'+cod()+'/documento');await expect(page.getByRole('heading',{name:'Inicia sesión para ver tu certificado'})).toBeVisible()
})
test('CP-558 · Sin identidad verificada: al aprobar no aparece el certificado',async({page})=>{
 test.skip(movil(),'regla del servidor: basta en laptop');await aprobar(page,'trab2',2);await page.waitForTimeout(1500);await shot(page,'cp558-sin-identidad',{fullPage:true});await expect(page.getByRole('link',{name:'Ver certificado'})).toHaveCount(0)
})
test('CP-578 · Guardar una firma con el nombre vacío avisa a la vista (DEF-97)',async({page})=>{
 await entrar(page,'admin.a');await page.goto('/admin/firmas');await page.getByRole('button',{name:/Nueva firma|Agregar firma|Registrar firma/i}).first().click();await page.getByRole('button',{name:'Guardar firma'}).click()
 const aviso=page.getByText('Ingresa el nombre del firmante.');await expect(aviso).toBeInViewport();await expect(page.getByLabel('Nombre del firmante')).toBeFocused();await expect(page.getByText('Ingresa el cargo del firmante.')).toBeVisible();await expect(page.getByText('Adjunta la imagen de la firma.')).toBeVisible();await shot(page,'cp578-nombre-vacio')
})
test('CP-573 · Firmantes predeterminados: elegir y guardar desde la pantalla',async({page})=>{
 await entrar(page,'admin.a');await page.goto('/admin/certificado');await page.getByRole('combobox').first().waitFor();await page.waitForTimeout(3000);await shot(page,'cp573-config',{fullPage:true});expect(await desborde(page)).toBeLessThanOrEqual(1)
 const s=page.getByRole('combobox').first(),antes=await s.inputValue(),ops=await s.locator('option:not([disabled])').evaluateAll(l=>l.map(o=>o.value).filter(Boolean));const otra=ops.find(o=>o!==antes);await s.selectOption(otra);const g=page.getByRole('button',{name:'Guardar cambios'});await g.click();await expect(g).toBeHidden({timeout:8000}).catch(async()=>await expect(g).toBeDisabled());const f=await sql('select firma_id from firmantes_certificado where empresa_id=$1 order by orden',[id(1,1)]);expect(f[0].firma_id).toBe(otra);await s.selectOption(antes);await g.click();await page.waitForTimeout(1500)
})
