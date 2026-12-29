# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: r2_ui.spec.cjs >> CP-1101 buscar «nivel» cuando hay una foto «Nivel de burbuja sobre una viga»
- Location: r2_ui.spec.cjs:12:1

# Error details

```
Error: expect(received).toContain(expected) // indexOf

Expected substring: "Nivel de burbuja"
Received string:    "Elegir del banco de tu empresa No hubo coincidencias por etiquetas; puedes elegir otra foto del banco o probar otra búsqueda. Cerrar Buscar por etiquetas en el banco Buscar Ver sugeridas No encontramos fotos parecidas a “nivel”. Otras fotos del banco Montacargas en almacén montacargas almacén Usar esta imagen Escalera de tijera escalera tijera Usar esta imagen Lentes claros lentes claros Usar esta imagen Guantes de cuero guantes cuero Usar esta imagen Botas de acero botas acero Usar esta imagen Casco amarillo casco amarillo Usar esta imagen"
```

# Page snapshot

```yaml
- generic [ref=f2e2]:
  - generic [ref=f2e3]:
    - link "Saltar al contenido" [ref=f2e4] [cursor=pointer]:
      - /url: "#contenido"
    - complementary [ref=f2e5]:
      - generic [ref=f2e6]:
        - link "Apollo, inicio" [ref=f2e7] [cursor=pointer]:
          - /url: /supervisor
          - generic [ref=f2e8]: Apollo
        - button "Contraer menú lateral" [expanded] [ref=f2e14] [cursor=pointer]
      - navigation "Navegación principal" [ref=f2e20]:
        - generic [ref=f2e21]:
          - paragraph [ref=f2e22]: Equipo
          - list [ref=f2e23]:
            - listitem [ref=f2e24]:
              - link "Inicio" [ref=f2e25] [cursor=pointer]:
                - /url: /supervisor
            - listitem [ref=f2e30]:
              - link "Mi equipo" [ref=f2e31] [cursor=pointer]:
                - /url: /supervisor/equipo
            - listitem [ref=f2e38]:
              - link "Verificar identidad" [ref=f2e39] [cursor=pointer]:
                - /url: /supervisor/verificaciones-identidad
            - listitem [ref=f2e47]:
              - link "Capacitaciones" [ref=f2e48] [cursor=pointer]:
                - /url: /supervisor/capacitaciones
            - listitem [ref=f2e52]:
              - link "Reportes" [ref=f2e53] [cursor=pointer]:
                - /url: /supervisor/reportes
            - listitem [ref=f2e57]:
              - link "Archivos" [ref=f2e58] [cursor=pointer]:
                - /url: /supervisor/archivos
      - generic [ref=f2e65]:
        - generic [aria-hidden] [ref=f2e66]: SU
        - generic [ref=f2e67]:
          - generic [ref=f2e68]: sup.d6537435
          - generic [ref=f2e69]: QA HU32 d6537435
    - generic [ref=f2e70]:
      - banner [ref=f2e71]:
        - generic [ref=f2e72]:
          - navigation "Migas de pan" [ref=f2e73]:
            - link "Capacitaciones" [ref=f2e75] [cursor=pointer]:
              - /url: /supervisor/capacitaciones
          - heading "Seguridad en planta" [level=1] [ref=f2e78]
        - generic "QA HU32 d6537435" [ref=f2e80]:
          - generic [aria-hidden] [ref=f2e81]: QH
          - generic [ref=f2e82]:
            - generic [ref=f2e83]: Empresa
            - generic [ref=f2e84]: QA HU32 d6537435
        - button "Notificaciones" [ref=f2e85] [cursor=pointer]
        - button "Menú de perfil de sup.d6537435" [ref=f2e89] [cursor=pointer]: SU
      - main [ref=f2e90]:
        - generic [ref=f2e91]:
          - generic [ref=f2e92]:
            - navigation "Secciones de la capacitación" [ref=f2e94]:
              - link "Material" [ref=f2e95] [cursor=pointer]:
                - /url: /supervisor/capacitaciones/0ee6ea9c-8cd2-48a2-a80d-a7c7ba34d016/materiales
              - link "Cápsulas" [ref=f2e100] [cursor=pointer]:
                - /url: /supervisor/capacitaciones/0ee6ea9c-8cd2-48a2-a80d-a7c7ba34d016/capsulas
              - link "Imágenes" [ref=f2e105] [cursor=pointer]:
                - /url: ""
              - link "Preguntas" [ref=f2e110] [cursor=pointer]:
                - /url: /supervisor/capacitaciones/0ee6ea9c-8cd2-48a2-a80d-a7c7ba34d016/preguntas
              - link "Nota" [ref=f2e114] [cursor=pointer]:
                - /url: /supervisor/capacitaciones/0ee6ea9c-8cd2-48a2-a80d-a7c7ba34d016/nota
              - link "Recorrido" [ref=f2e119] [cursor=pointer]:
                - /url: /supervisor/capacitaciones/0ee6ea9c-8cd2-48a2-a80d-a7c7ba34d016/recorrido
              - link "Configuración" [ref=f2e123] [cursor=pointer]:
                - /url: /supervisor/capacitaciones/0ee6ea9c-8cd2-48a2-a80d-a7c7ba34d016/revision
            - paragraph [ref=f2e127]: Consulta qué fotos pide la IA para los juegos y sube imágenes optimizadas al banco de la empresa.
          - region "Imágenes de los juegos" [ref=f2e128]:
            - heading "Imágenes de los juegos" [level=2] [ref=f2e129]
            - list [ref=f2e130]:
              - listitem [ref=f2e131]:
                - generic [ref=f2e132]:
                  - generic [ref=f2e133]:
                    - link "Juego de seguridad" [ref=f2e134] [cursor=pointer]:
                      - /url: /supervisor/capacitaciones/0ee6ea9c-8cd2-48a2-a80d-a7c7ba34d016/capsulas/991a23a7-fe3d-4c80-aa3f-640831e5b8ec/juego
                    - paragraph [ref=f2e135]: Casco
                  - generic [ref=f2e136]: Pendiente
                - generic [ref=f2e137]:
                  - generic [ref=f2e138]:
                    - generic [ref=f2e139]: Sin imagen
                    - generic [ref=f2e146]:
                      - button "Seleccionar imagen para Casco" [ref=f2e147]
                      - generic [ref=f2e148]:
                        - paragraph [ref=f2e149]: Arrastra una imagen aquí o selecciónala desde tu equipo. Formatos JPG, PNG o WebP (máximo 10 MB).
                        - paragraph [ref=f2e150]: Se recomienda no subir fotos con rostros reconocibles sin autorización.
                        - generic [ref=f2e151]:
                          - button "Subir imagen" [ref=f2e152] [cursor=pointer]
                          - button "Elegir del banco" [ref=f2e156] [cursor=pointer]
                          - button "Solo texto" [ref=f2e162] [cursor=pointer]
                  - region "Banco de imágenes de la empresa" [ref=f2e166]:
                    - generic [ref=f2e167]:
                      - generic [ref=f2e168]:
                        - generic [ref=f2e169]: Elegir del banco de tu empresa
                        - paragraph [ref=f2e176]: No hubo coincidencias por etiquetas; puedes elegir otra foto del banco o probar otra búsqueda.
                      - button "Cerrar" [ref=f2e177] [cursor=pointer]
                    - generic [ref=f2e181]:
                      - generic [ref=f2e182]: Buscar por etiquetas en el banco
                      - searchbox "Buscar por etiquetas en el banco" [ref=f2e183]: nivel
                      - button "Buscar" [ref=f2e184] [cursor=pointer]
                      - button "Ver sugeridas" [ref=f2e188] [cursor=pointer]
                    - generic [ref=f2e189]:
                      - status [ref=f2e190]: No encontramos fotos parecidas a “nivel”.
                      - generic [ref=f2e191]:
                        - paragraph [ref=f2e192]: Otras fotos del banco
                        - list [ref=f2e193]:
                          - listitem [ref=f2e194]:
                            - img "Montacargas en almacén" [ref=f2e196]
                            - generic [ref=f2e197]:
                              - generic [ref=f2e198]:
                                - paragraph [ref=f2e199]: Montacargas en almacén
                                - generic [ref=f2e200]:
                                  - generic [ref=f2e201]: montacargas
                                  - generic [ref=f2e202]: almacén
                              - button "Usar esta imagen" [ref=f2e203] [cursor=pointer]
                          - listitem [ref=f2e204]:
                            - img "Escalera de tijera" [ref=f2e206]
                            - generic [ref=f2e207]:
                              - generic [ref=f2e208]:
                                - paragraph [ref=f2e209]: Escalera de tijera
                                - generic [ref=f2e210]:
                                  - generic [ref=f2e211]: escalera
                                  - generic [ref=f2e212]: tijera
                              - button "Usar esta imagen" [ref=f2e213] [cursor=pointer]
                          - listitem [ref=f2e214]:
                            - img "Lentes claros" [ref=f2e216]
                            - generic [ref=f2e217]:
                              - generic [ref=f2e218]:
                                - paragraph [ref=f2e219]: Lentes claros
                                - generic [ref=f2e220]:
                                  - generic [ref=f2e221]: lentes
                                  - generic [ref=f2e222]: claros
                              - button "Usar esta imagen" [ref=f2e223] [cursor=pointer]
                          - listitem [ref=f2e224]:
                            - img "Guantes de cuero" [ref=f2e226]
                            - generic [ref=f2e227]:
                              - generic [ref=f2e228]:
                                - paragraph [ref=f2e229]: Guantes de cuero
                                - generic [ref=f2e230]:
                                  - generic [ref=f2e231]: guantes
                                  - generic [ref=f2e232]: cuero
                              - button "Usar esta imagen" [ref=f2e233] [cursor=pointer]
                          - listitem [ref=f2e234]:
                            - img "Botas de acero" [ref=f2e236]
                            - generic [ref=f2e237]:
                              - generic [ref=f2e238]:
                                - paragraph [ref=f2e239]: Botas de acero
                                - generic [ref=f2e240]:
                                  - generic [ref=f2e241]: botas
                                  - generic [ref=f2e242]: acero
                              - button "Usar esta imagen" [ref=f2e243] [cursor=pointer]
                          - listitem [ref=f2e244]:
                            - img "Casco amarillo" [ref=f2e246]
                            - generic [ref=f2e247]:
                              - generic [ref=f2e248]:
                                - paragraph [ref=f2e249]: Casco amarillo
                                - generic [ref=f2e250]:
                                  - generic [ref=f2e251]: casco
                                  - generic [ref=f2e252]: amarillo
                              - button "Usar esta imagen" [ref=f2e253] [cursor=pointer]
  - region "Notifications alt+T"
```

# Test source

```ts
  1  | // QA HU-32 (APO-152) R2 · pantalla, casos nuevos · dev 609cbca
  2  | const {test,expect}=require('../../../../apps/api/node_modules/playwright/test'),q=require('./lib.cjs'),{empresa,llenar,curso,E,DOCE,lista,sec,sql}=q
  3  | const EV=require('path').resolve(__dirname,'../../03_Evidencias/HU31/R4-00fa738/reg32'),ev=n=>`${EV}/${n}.png`
  4  | async function entrar(page,e){await page.goto('/login');await page.getByLabel('Subdominio de la empresa').fill(e.sub);await page.locator('#usuario').fill(e.usuario('sup'));await page.locator('input[type=password]').fill(sec.clave);await page.getByRole('button',{name:'Ingresar'}).click();await page.waitForURL(u=>!u.pathname.startsWith('/login'))}
  5  | const abrir=(page,x)=>page.goto(`/supervisor/capacitaciones/${x.c}/imagenes`),fila=(page,n=0)=>page.locator('section[aria-labelledby="imagenes-juegos"]>ul>li').nth(n)
  6  | const sel=f=>f.getByRole('region',{name:'Banco de imágenes de la empresa'}),fotos=f=>sel(f).getByRole('listitem'),B=(f,name)=>f.getByRole('button',{name,exact:true})
  7  | const cargadas=async l=>{for(const i of await l.all()){await i.scrollIntoViewIfNeeded();await expect.poll(()=>i.evaluate(e=>e.complete&&e.naturalWidth>0)).toBe(true)}}
  8  | const ancho=page=>page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)
  9  | const buscar=async(page,f,t)=>{const r=page.waitForResponse(z=>z.url().includes('/imagenes-banco?')&&z.url().includes('q='));await sel(f).getByRole('searchbox').fill(t);await B(sel(f),'Buscar').click();await r;await expect(sel(f).getByText('Buscando imágenes')).toHaveCount(0)}
  10 | async function foto(page,f,n){await cargadas(fotos(f).getByRole('img'));const v=page.viewportSize();await page.setViewportSize({width:v.width,height:v.width>600?1400:v.height*4});await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(400);await page.screenshot({path:ev(n)});await page.setViewportSize(v)}
  11 | const OTROS=['Casco amarillo','Botas de acero','Guantes de cuero','Lentes claros','Escalera de tijera','Montacargas en almacén'].map(x=>[x])
> 12 | test('CP-1101 buscar «nivel» cuando hay una foto «Nivel de burbuja sobre una viga»',async({page})=>{const e=await empresa(['sup']);await llenar(e,[['Nivel de burbuja sobre una viga','NIVEL'],...OTROS]);const x=await curso(e,E('Casco'));await entrar(page,e);await abrir(page,x);const f=fila(page);await B(f,'Elegir del banco').click();await expect(fotos(f)).toHaveCount(6);await buscar(page,f,'burbuja');await foto(page,f,'cp1101-existe');await expect(fotos(f).first()).toContainText('Nivel de burbuja');await buscar(page,f,'nivel');await foto(page,f,'cp1101-nivel');const t=(await sel(f).innerText()).replace(/\s+/g,' ');console.log(t);expect(t).toContain('Nivel de burbuja');expect(t).not.toContain('No encontramos')})
     |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       ^ Error: expect(received).toContain(expected) // indexOf
  13 | test('CP-1103 las etiquetas se ven con tildes',async({page})=>{const e=await empresa(['sup']);await llenar(e,[['Extintor de polvo químico para protección','QUÍMICO'],['Señal de baño','BAÑO']]);const x=await curso(e,E('Extintor químico'));await entrar(page,e);await abrir(page,x);const f=fila(page);await B(f,'Elegir del banco').click();await expect(fotos(f)).toHaveCount(2);await foto(page,f,'cp1103-tildes');const t=await fotos(f).locator('span').allInnerTexts();console.log(t);expect(t).toEqual(expect.arrayContaining(['químico','protección','señal','baño']))})
  14 | for(const m of ['',' @movil'])test('CP-1104 lista mixta, aviso sin parecidas al abrir y al buscar, y volver a las sugeridas'+m,async({page},info)=>{const e=await empresa(['sup']);await llenar(e,[...OTROS,['Extintor rojo','EXTINTOR']]);const x=await curso(e,E('Extintor en la pared','Volcán en erupción'));await entrar(page,e);await abrir(page,x);const f=fila(page),n=info.project.name;await B(f,'Elegir del banco').click();await expect(fotos(f)).toHaveCount(6);await expect(sel(f).getByRole('list')).toHaveCount(2);await expect(sel(f).getByRole('list').first().getByRole('listitem')).toHaveCount(1);await expect(sel(f).getByText('Otras fotos del banco')).toBeVisible();await expect(sel(f).getByRole('status')).toHaveCount(0);await foto(page,f,'cp1104-mixta-'+n);await buscar(page,f,'volcán');await expect(sel(f).getByRole('status')).toHaveText('No encontramos fotos parecidas a “volcán”.');await expect(sel(f).getByText('Otras fotos del banco')).toBeVisible();expect(await ancho(page)).toBe(0);await foto(page,f,'cp1104-sin-parecidas-'+n);await B(sel(f),'Ver sugeridas').click();await expect(sel(f).getByRole('status')).toHaveCount(0);await expect(sel(f).getByRole('list')).toHaveCount(2);await B(sel(f),'Cerrar').click();const g=fila(page,1);await B(g,'Elegir del banco').click();await expect(sel(g).getByRole('status')).toHaveText('No encontramos fotos parecidas a la descripción de este espacio.');await fotos(g).first().getByRole('button').click();await expect(g.getByText('Completado')).toBeVisible()})
  15 | test('CP-1105 mientras asigna, todos los botones del espacio esperan; si falla, vuelven y la foto anterior sigue',async({page})=>{const e=await empresa(['sup']);const b=await llenar(e,DOCE.slice(0,3));const x=await curso(e,E('Extintor','Casco'));await q.asignar(e.K.sup,x,'foto-1',b[1].id);await entrar(page,e);let modo='error';await page.route('**/banco',async r=>{await new Promise(s=>setTimeout(s,4000));return modo==='error'?r.fulfill({status:502,contentType:'text/html',body:'x'}):r.continue()});await abrir(page,x);const f=fila(page),N=['Cambiar imagen','Elegir del banco','Solo texto'];await B(f,'Elegir del banco').click();const est=async()=>[...await Promise.all(N.map(n=>B(f,n).isEnabled())),await B(sel(f),'Cerrar').isEnabled()];await fotos(f).filter({hasText:'Extintor de polvo'}).getByRole('button').click();await page.waitForTimeout(500);const mientras=await est();const v=page.viewportSize();await page.setViewportSize({width:1366,height:1400});await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(200);await page.screenshot({path:ev('cp1105-bloqueados')});await page.setViewportSize(v);expect(mientras).toEqual([false,false,false,false]);await expect(f.getByRole('alert')).toHaveText('No se pudo asignar la imagen del banco.');expect(await est()).toEqual([true,true,true,true]);expect((await lista(e.K.sup,x))[0].imagenUrl).toBe(b[1].url);modo='ok';await fotos(f).filter({hasText:'Extintor de polvo'}).getByRole('button').click();await expect(sel(f)).toHaveCount(0);for(const n of N)await expect(B(f,n)).toBeEnabled();expect((await lista(e.K.sup,x))[0].imagenUrl).toBe(b[0].url);console.log('mientras asigna:',mientras)})
  16 | 
```