# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: r4_ui.spec.cjs >> CP-1240 abrir un espacio que pide «Nivel de aceite» con esa foto y 7 más nuevas de aceite @movil
- Location: r4_ui.spec.cjs:14:31

# Error details

```
Error: expect(received).toContain(expected) // indexOf

Expected substring: "Nivel de aceite"
Received string:    "Bomba de aceite·
bomba
aceite
Usar esta imagen | Mancha de aceite·
mancha
aceite
Usar esta imagen | Tambor de aceite·
tambor
aceite
Usar esta imagen | Filtro de aceite·
filtro
aceite
Usar esta imagen | Derrame de aceite·
derrame
aceite
Usar esta imagen | Bidón de aceite·
bidón
aceite
Usar esta imagen"
```

# Page snapshot

```yaml
- generic [ref=f2e2]:
  - generic [ref=f2e3]:
    - link "Saltar al contenido" [ref=f2e4]:
      - /url: "#contenido"
    - generic [ref=f2e5]:
      - banner [ref=f2e6]:
        - button "Abrir menú" [ref=f2e7] [cursor=pointer]
        - generic [ref=f2e9]:
          - navigation "Migas de pan" [ref=f2e10]:
            - link "Capacitaciones" [ref=f2e12]:
              - /url: /supervisor/capacitaciones
          - heading "Seguridad en planta" [level=1] [ref=f2e15]
        - generic "QA HU32 43548d97" [ref=f2e17]:
          - generic [aria-hidden] [ref=f2e18]: QH
        - button "Notificaciones" [ref=f2e19] [cursor=pointer]
        - button "Menú de perfil de sup.43548d97" [ref=f2e23] [cursor=pointer]: SU
      - main [active] [ref=f2e24]:
        - generic [ref=f2e25]:
          - generic [ref=f2e26]:
            - navigation "Secciones de la capacitación" [ref=f2e28]:
              - link "Material" [ref=f2e29]:
                - /url: /supervisor/capacitaciones/4179c641-078a-4c23-9e72-e306165ec324/materiales
              - link "Cápsulas" [ref=f2e34]:
                - /url: /supervisor/capacitaciones/4179c641-078a-4c23-9e72-e306165ec324/capsulas
              - link "Imágenes" [ref=f2e39]:
                - /url: ""
              - link "Preguntas" [ref=f2e44]:
                - /url: /supervisor/capacitaciones/4179c641-078a-4c23-9e72-e306165ec324/preguntas
              - link "Nota" [ref=f2e48]:
                - /url: /supervisor/capacitaciones/4179c641-078a-4c23-9e72-e306165ec324/nota
              - link "Recorrido" [ref=f2e53]:
                - /url: /supervisor/capacitaciones/4179c641-078a-4c23-9e72-e306165ec324/recorrido
              - link "Configuración" [ref=f2e57]:
                - /url: /supervisor/capacitaciones/4179c641-078a-4c23-9e72-e306165ec324/revision
              - link "Consumo de IA" [ref=f2e61]:
                - /url: /supervisor/capacitaciones/4179c641-078a-4c23-9e72-e306165ec324/consumo
            - paragraph [ref=f2e67]: Consulta qué fotos pide la IA para los juegos y sube imágenes optimizadas al banco de la empresa.
          - region "Imágenes de los juegos" [ref=f2e68]:
            - heading "Imágenes de los juegos" [level=2] [ref=f2e69]
            - list [ref=f2e70]:
              - listitem [ref=f2e71]:
                - generic [ref=f2e72]:
                  - generic [ref=f2e73]:
                    - link "Juego de seguridad" [ref=f2e74]:
                      - /url: /supervisor/capacitaciones/4179c641-078a-4c23-9e72-e306165ec324/capsulas/9b05f915-99b6-4882-bc47-0e0d0854f012/juego
                    - paragraph [ref=f2e75]: Nivel de aceite
                  - generic [ref=f2e76]: Pendiente
                - generic [ref=f2e77]:
                  - generic [ref=f2e78]:
                    - generic [ref=f2e79]: Sin imagen
                    - generic [ref=f2e86]:
                      - button "Seleccionar imagen para Nivel de aceite" [ref=f2e87]
                      - generic [ref=f2e88]:
                        - paragraph [ref=f2e89]: Arrastra una imagen aquí o selecciónala desde tu equipo. Formatos JPG, PNG o WebP (máximo 10 MB).
                        - paragraph [ref=f2e90]: Se recomienda no subir fotos con rostros reconocibles sin autorización.
                        - generic [ref=f2e91]:
                          - button "Subir imagen" [ref=f2e92] [cursor=pointer]
                          - button "Elegir del banco" [ref=f2e96] [cursor=pointer]
                          - button "Solo texto" [ref=f2e102] [cursor=pointer]
                  - region "Banco de imágenes de la empresa" [ref=f2e106]:
                    - generic [ref=f2e107]:
                      - generic [ref=f2e108]:
                        - generic [ref=f2e109]: Elegir del banco de tu empresa
                        - paragraph [ref=f2e116]: Se sugieren hasta 6 imágenes más parecidas según sus etiquetas.
                      - button "Cerrar" [ref=f2e117] [cursor=pointer]
                    - generic [ref=f2e121]:
                      - generic [ref=f2e122]: Buscar por etiquetas en el banco
                      - searchbox "Buscar por etiquetas en el banco" [ref=f2e123]
                      - button "Buscar" [ref=f2e124] [cursor=pointer]
                    - list [ref=f2e129]:
                      - listitem [ref=f2e130]:
                        - img "Bomba de aceite" [ref=f2e132]
                        - generic [ref=f2e133]:
                          - generic [ref=f2e134]:
                            - paragraph [ref=f2e135]: Bomba de aceite
                            - generic [ref=f2e136]:
                              - generic [ref=f2e137]: bomba
                              - generic [ref=f2e138]: aceite
                          - button "Usar esta imagen" [ref=f2e139] [cursor=pointer]
                      - listitem [ref=f2e140]:
                        - img "Mancha de aceite" [ref=f2e142]
                        - generic [ref=f2e143]:
                          - generic [ref=f2e144]:
                            - paragraph [ref=f2e145]: Mancha de aceite
                            - generic [ref=f2e146]:
                              - generic [ref=f2e147]: mancha
                              - generic [ref=f2e148]: aceite
                          - button "Usar esta imagen" [ref=f2e149] [cursor=pointer]
                      - listitem [ref=f2e150]:
                        - img "Tambor de aceite" [ref=f2e152]
                        - generic [ref=f2e153]:
                          - generic [ref=f2e154]:
                            - paragraph [ref=f2e155]: Tambor de aceite
                            - generic [ref=f2e156]:
                              - generic [ref=f2e157]: tambor
                              - generic [ref=f2e158]: aceite
                          - button "Usar esta imagen" [ref=f2e159] [cursor=pointer]
                      - listitem [ref=f2e160]:
                        - img "Filtro de aceite" [ref=f2e162]
                        - generic [ref=f2e163]:
                          - generic [ref=f2e164]:
                            - paragraph [ref=f2e165]: Filtro de aceite
                            - generic [ref=f2e166]:
                              - generic [ref=f2e167]: filtro
                              - generic [ref=f2e168]: aceite
                          - button "Usar esta imagen" [ref=f2e169] [cursor=pointer]
                      - listitem [ref=f2e170]:
                        - img "Derrame de aceite" [ref=f2e172]
                        - generic [ref=f2e173]:
                          - generic [ref=f2e174]:
                            - paragraph [ref=f2e175]: Derrame de aceite
                            - generic [ref=f2e176]:
                              - generic [ref=f2e177]: derrame
                              - generic [ref=f2e178]: aceite
                          - button "Usar esta imagen" [ref=f2e179] [cursor=pointer]
                      - listitem [ref=f2e180]:
                        - img "Bidón de aceite" [ref=f2e182]
                        - generic [ref=f2e183]:
                          - generic [ref=f2e184]:
                            - paragraph [ref=f2e185]: Bidón de aceite
                            - generic [ref=f2e186]:
                              - generic [ref=f2e187]: bidón
                              - generic [ref=f2e188]: aceite
                          - button "Usar esta imagen" [ref=f2e189] [cursor=pointer]
  - region "Notifications alt+T"
```

# Test source

```ts
  1  | // QA HU-32 (APO-152) R4 · pantalla: DEF-260 y nombre exacto · dev 724611c3
  2  | const {test,expect}=require('../../../../apps/api/node_modules/playwright/test'),q=require('./lib.cjs'),{empresa,llenar,curso,E,sec}=q
  3  | const EV=require('path').resolve(__dirname,'../../03_Evidencias/HU32/R4-724611c'),ev=n=>`${EV}/${n}.png`
  4  | async function entrar(page,e){await page.goto('/login');await page.getByLabel('Subdominio de la empresa').fill(e.sub);await page.locator('#usuario').fill(e.usuario('sup'));await page.locator('input[type=password]').fill(sec.clave);await page.getByRole('button',{name:'Ingresar'}).click();await page.waitForURL(u=>!u.pathname.startsWith('/login'))}
  5  | const abrir=(page,x)=>page.goto(`/supervisor/capacitaciones/${x.c}/imagenes`),fila=(page,n=0)=>page.locator('section[aria-labelledby="imagenes-juegos"]>ul>li').nth(n)
  6  | const sel=f=>f.getByRole('region',{name:'Banco de imágenes de la empresa'}),fotos=f=>sel(f).getByRole('listitem'),B=(f,name)=>f.getByRole('button',{name,exact:true})
  7  | const buscar=async(page,f,t)=>{const r=page.waitForResponse(z=>z.url().includes('/imagenes-banco?')&&z.url().includes('q='));await sel(f).getByRole('searchbox').fill(t);await B(sel(f),'Buscar').click();await r;await expect(sel(f).getByText('Buscando imágenes')).toHaveCount(0)}
  8  | async function foto(page,f,n){for(const i of await fotos(f).getByRole('img').all()){await i.scrollIntoViewIfNeeded();await expect.poll(()=>i.evaluate(e=>e.complete&&e.naturalWidth>0)).toBe(true)}const v=page.viewportSize();await page.setViewportSize({width:v.width,height:v.width>600?1400:v.height*4});await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(400);await page.screenshot({path:ev(n)});await page.setViewportSize(v)}
  9  | const OTROS=[['Casco amarillo','CASCO'],['Botas de acero','BOTAS'],['Guantes de cuero','GUANTES'],['Lentes claros','LENTES'],['Escalera de tijera','ESCALERA'],['Montacargas en almacén','MONTACARGAS']]
  10 | const preparar=async(page,fotos_,pide)=>{const e=await empresa(['sup']);await llenar(e,fotos_);const x=await curso(e,E(pide));await entrar(page,e);await abrir(page,x);const f=fila(page);await B(f,'Elegir del banco').click();await expect(fotos(f)).toHaveCount(6);return f}
  11 | const texto=async f=>(await sel(f).innerText()).replace(/\s+/g,' ')
  12 | for(const [b,d,r] of [['foto de un puesto','Puesto de control','PUESTO'],['objeto','Caída de objetos','OBJETOS'],['foto de una pantalla','Pantalla facial','PANTALLA']])test(`CP-1150 buscar «${b}» con la foto «${d}» en el banco`,async({page})=>{const f=await preparar(page,[[d,r],...OTROS],'Casco');await buscar(page,f,b);await foto(page,f,'cp1150-'+b.replaceAll(' ','-'));const t=await texto(f);console.log(t);expect(t).toContain(d);expect(t).not.toContain('No encontramos')})
  13 | const ACEITE=['Motor con','Bidón de','Derrame de','Filtro de','Tambor de','Mancha de','Bomba de'].map(s=>[s+' aceite',s.split(' ')[0].toUpperCase()])
> 14 | for(const m of ['',' @movil'])test('CP-1240 abrir un espacio que pide «Nivel de aceite» con esa foto y 7 más nuevas de aceite'+m,async({page},info)=>{const f=await preparar(page,[['Nivel de aceite','NIVEL'],...ACEITE],'Nivel de aceite');await foto(page,f,'cp1240-al-abrir-'+info.project.name);const t=(await fotos(f).allInnerTexts()).join(' | ');console.log(t);expect(t).toContain('Nivel de aceite')})
     |                                                                                                                                                                                                                                                                                                                                                                                    ^ Error: expect(received).toContain(expected) // indexOf
  15 | 
```