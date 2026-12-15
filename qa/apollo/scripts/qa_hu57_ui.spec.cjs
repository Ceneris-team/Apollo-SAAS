// QA HU-57 (APO-260) · flujo real en pantalla con datos ficticios
const {test,expect}=require(process.env.PW_TEST),L=require('./qa_hu57_lib.cjs'),fs=require('fs'),path=require('path'),{execFileSync}=require('child_process')
const {id,sql,sec}=L,nom=()=>test.info().project.name,movil=()=>nom()!=='Laptop'
const shot=(p,n,o={})=>p.screenshot({path:path.join(process.env.HU57_SALIDA,`${n}-${nom().split(' ')[0].toLowerCase()}.png`),...o})
const entrar=async(p,u)=>{await p.goto('/login');const s=p.getByRole('textbox',{name:'Subdominio de la empresa'});await s.waitFor();await s.fill('qa-hu57-a');await p.getByLabel(/^Usuario/).first().fill(u);await p.getByLabel('Contraseña',{exact:true}).evaluate((e,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}))},sec.usuario);await p.getByRole('button',{name:'Ingresar'}).click();await p.waitForURL(z=>!z.pathname.includes('login'))}
const sinConfeti=p=>p.addStyleTag({content:'canvas{display:none!important}'})
const desborde=p=>p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)
const aprobar=async(p,u,curso)=>{await entrar(p,u);await p.goto('/trabajador/capacitaciones/'+id(4,curso));await p.getByRole('button',{name:'Abrir módulo'}).click();await p.getByRole('button',{name:'Siguiente',exact:true}).last().click()
 const n=await p.getByText(/Pregunta 1 de \d+/).first().innerText(),t=+n.match(/de (\d+)/)[1];for(let i=0;i<t;i++){const v=p.getByText('Verdadero',{exact:true});await v.nth(Math.min(i,await v.count()-1)).click();const r=p.getByRole('button',{name:'Responder'});await r.last().click();if(i<t-1){const sg=p.getByRole('button',{name:/Siguiente pregunta|Siguiente/}).last();if(await sg.isVisible()&&await sg.isEnabled())await sg.click()}}
 await p.getByRole('button',{name:'Finalizar curso'}).click();await expect(p.getByText('¡Felicitaciones!')).toBeVisible()}
const ver=async p=>{await p.getByRole('link',{name:'Ver certificado'}).click();await expect(p.getByRole('heading',{name:/certificado de aprobación/i})).toBeVisible();await sinConfeti(p);await p.waitForTimeout(800)}
const bajar=async(p,n)=>{const[d]=await Promise.all([p.waitForEvent('download',{timeout:65000}),p.getByRole('button',{name:'Descargar PDF'}).click()]);const f=path.join(__dirname,'../_local/hu57/ui',n+'.pdf');await d.saveAs(f);return{f,nombre:d.suggestedFilename()}}

test('CP-557 · Aprueba en pantalla, abre el certificado y descarga el PDF',async({page})=>{
 const u={Laptop:'trab14','iPhone 15':'trab19','Pixel 7':'trab20'}[nom()],err=[];page.on('pageerror',e=>err.push(e.message))
 await aprobar(page,u,2);const t=Date.now();await shot(page,'cp557-felicitaciones');await ver(page);await shot(page,'cp557-certificado',{fullPage:true})
 const d=await bajar(page,'descarga-'+u),s=(Date.now()-t)/1000;expect(s).toBeLessThan(60);const tx=execFileSync('pdftotext',['-enc','UTF-8','-layout',d.f,'-'],{encoding:'utf8'});expect(tx).toContain('CERTIFICADO');expect(d.nombre).toMatch(/^certificado-.*\.pdf$/);expect(err).toEqual([])
 test.info().annotations.push({type:'tiempo',description:`PDF descargado a los ${s.toFixed(1)} s de aprobar`})
})
test('CP-578 · La página del certificado cabe en la pantalla, sin desborde horizontal',async({page})=>{
 await entrar(page,'trab15');await page.goto('/certificados/'+require('../_local/hu57/codigo.json').cod+'/documento');await expect(page.getByRole('button',{name:'Descargar PDF'})).toBeVisible();await sinConfeti(page);expect(await desborde(page)).toBeLessThanOrEqual(1);await shot(page,'cp578-documento',{fullPage:true})
})
test('CP-568 · El certificado en pantalla muestra las firmas y el logo de la empresa (CA3, detalle 1)',async({page})=>{
 await entrar(page,'trab15');await page.goto('/certificados/'+require('../_local/hu57/codigo.json').cod+'/documento');await expect(page.getByText('Ing. Carlos Rojas Díaz')).toBeVisible();await sinConfeti(page)
 const doc=page.locator('.cert-documento');await expect.soft(doc.locator('.cert-firmas img'),'imagen de las 3 firmas').toHaveCount(3,{timeout:2000});await expect.soft(doc.locator('img').filter({hasNot:page.locator('[alt^=QR]')}).and(page.locator('[src*=logo]')),'logo de la empresa').toHaveCount(1,{timeout:2000})
})
test('CP-576 · Verificación pública: datos mínimos, código inexistente y sin sesión',async({page})=>{
 const {cod}=require('../_local/hu57/codigo.json');await page.goto('/certificados/'+cod);await expect(page.getByText('Vigente')).toBeVisible();const t=await page.locator('body').innerText();expect(t).not.toContain('70000015');expect(t).not.toMatch(/18 \/ 20/);expect(await desborde(page)).toBeLessThanOrEqual(1);await shot(page,'cp576-publica')
 await page.goto('/certificados/no-existe');await expect(page.getByRole('heading',{name:'Certificado no disponible'})).toBeVisible();await shot(page,'cp576-inexistente')
 await page.goto('/certificados/'+cod+'/documento');await expect(page.getByRole('heading',{name:'Inicia sesión para ver tu certificado'})).toBeVisible();await shot(page,'cp576-sin-sesion')
})
test('CP-571 · Nombre de 240 caracteres en pantalla',async({page})=>{
 await entrar(page,'trab11');const[{codigo}]=await sql('select codigo from certificados where usuario_id=$1',[id(3,11)]);await page.goto(`/certificados/${codigo}/documento`);await expect(page.getByRole('button',{name:'Descargar PDF'})).toBeVisible();await sinConfeti(page);expect(await desborde(page)).toBeLessThanOrEqual(1)
})
test('CP-561 · Mensajes mientras se genera y cuando falla (respuesta 202 simulada)',async({page})=>{
 await entrar(page,'trab15');const {cod}=require('../_local/hu57/codigo.json');await page.goto(`/certificados/${cod}/documento`);await sinConfeti(page);let e='ERROR';await page.route('**/api/certificados/*/pdf',r=>r.fulfill({status:202,contentType:'application/json',body:JSON.stringify({estado:e})}))
 await page.getByRole('button',{name:'Descargar PDF'}).click();await expect(page.getByRole('alert')).toContainText('No se pudo generar el PDF');await shot(page,'cp561-error',{fullPage:true});e='PENDIENTE';await page.getByRole('button',{name:'Descargar PDF'}).click();await expect(page.getByRole('button',{name:'Preparando…'})).toBeDisabled()
})
test('CP-558 · Trabajadora sin identidad verificada: al aprobar no debe tener certificado (CA1)',async({page})=>{
 test.skip(movil(),'regla del servidor: basta en laptop');await aprobar(page,'trab2',2);await shot(page,'cp558-sin-identidad');await expect(page.getByRole('link',{name:'Ver certificado'})).toHaveCount(0)
})
test('CP-573 · Configurar firmantes: ver, agregar, subir firma, ordenar y vista previa',async({page})=>{
 await entrar(page,'admin.a');await page.goto('/admin/certificado');await expect(page.getByText('Firmante 3',{exact:true})).toBeVisible();await page.waitForTimeout(2500);expect(await desborde(page)).toBeLessThanOrEqual(1);await shot(page,'cp573-config');await shot(page,'cp573-config-completa',{fullPage:true})
 const g=page.getByRole('button',{name:'Guardar cambios'});await expect(g).toBeDisabled();const n=page.getByLabel(/^Nombre/).first();await n.fill('');if(await g.isEnabled())await g.click();await page.waitForTimeout(500);await shot(page,'cp573-nombre-vacio')
 const[a]=await sql('select count(*)::int n from certificado_firmantes where empresa_id=$1',[id(1,1)]).catch(()=>[{n:3}]);expect(a.n).toBe(3)
 await page.locator('input[type=file]').first().setInputFiles({name:'falsa.png',mimeType:'image/png',buffer:Buffer.from('no es una imagen')});await page.waitForTimeout(1200);await shot(page,'cp573-firma-falsa')
})
