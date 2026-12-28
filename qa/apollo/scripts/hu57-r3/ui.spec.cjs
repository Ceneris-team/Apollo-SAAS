// QA HU-57 R3 · CP-1121: pasos de APO-668 en la pantalla «Certificado» y vista previa que recibe el administrador.
const {test,expect}=require('../../../../apps/api/node_modules/playwright/test'),L=require('./lib.cjs')
let a,b;const N1=L.N.slice(0,110).trim(),C1=L.C.slice(0,110).trim(),N2=('Dr. Juan '+L.N).slice(0,110).trim()
test.beforeAll(async()=>{a=await L.firmante('admin.a',N1,C1);b=await L.firmante('admin.a',N2,C1);await L.elegir('admin.a',[])})
test.afterAll(async()=>{await L.elegir('admin.a',[]);for(const i of[a,b])await L.pedir('admin.a','DELETE','/firmas/'+i)})
test('CP-1121 · Elegir dos firmantes de 110 caracteres, guardar y ver la vista previa',async({page},info)=>{
 const r=await page.request.post('/api/auth/login',{data:{subdominio:'qa-hu57r3-a',usuario:'admin.a',password:L.sec.clave}});expect(r.status()).toBe(200)
 await page.goto('/admin/certificado');const f1=page.getByLabel(/^Firmante 1/),f2=page.getByLabel(/^Firmante 2/);await f1.selectOption(a);await f2.selectOption(b)
 await page.getByRole('button',{name:'Guardar cambios'}).click();await expect(page.getByText('Firmantes guardados')).toBeVisible()
 const marco=page.getByTitle('Vista previa del certificado');await expect(marco).toBeVisible()
 const limpio=s=>s.replace(/\s+/g,'');let p,lectura='';
 await expect.poll(async()=>{const b64=await marco.evaluate(async e=>{const x=new Uint8Array(await(await fetch(e.src.split('#')[0])).arrayBuffer());let s='';for(const c of x)s+=String.fromCharCode(c);return btoa(s)}).catch(e=>{lectura=e.message.split('\n')[0];return ''});if(!b64)return lectura;p=await L.leer(Buffer.from(b64,'base64'));return L.bloques(p).map(z=>limpio(z.filas.map(f=>f.t).join('')))},{message:'la vista previa muestra completos los dos firmantes guardados'}).toEqual([limpio(N1+C1),limpio(N2+C1)])
 for(const z of L.bloques(p))for(const f of z.filas)expect(f.y-0.21*f.size,'línea sobre la raya del pie').toBeGreaterThan(p.pie)
 expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),'sin desborde horizontal').toBeLessThanOrEqual(1)
 await expect(page.getByRole('link',{name:'Abrir en otra pestaña'})).toBeVisible();await page.waitForTimeout(1500);await page.screenshot({path:`${L.EV}/cp-1121-${info.project.name}.png`,fullPage:true})
 await page.reload();await expect(f1).toHaveValue(a);await expect(f2).toHaveValue(b)
})
