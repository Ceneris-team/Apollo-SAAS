# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: qa_hu47_cursos_r3.spec.cjs >> CP-848 · respuesta y posición se retoman
- Location: qa\apollo\_local\hu47\qa_hu47_cursos_r3.spec.cjs:111:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByText(/Pregunta 2 de /)
Expected: visible
Timeout: 9000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByText(/Pregunta 2 de /) with timeout 9000ms
  - waiting for getByText(/Pregunta 2 de /)

```

```yaml
- main:
  - article:
    - paragraph: Módulo 1
    - heading "Verdadero o falso de seguridad" [level=2]
    - paragraph: Actividad práctica
    - paragraph: Pon en práctica lo aprendido con una actividad interactiva.
    - button "Abrir módulo"
    - button "Siguiente Evaluación final"
- region "Notifications alt+T"
- 'dialog "QA HU47: Verdadero o falso de seguridad"':
  - 'heading "QA HU47: Verdadero o falso de seguridad" [level=2]'
  - paragraph: Recorrido de la capacitación
  - button "Cerrar"
  - navigation "Secciones del curso":
    - list:
      - listitem:
        - button "1. Verdadero o falso de seguridad Minijuego":
          - strong: 1. Verdadero o falso de seguridad
          - text: Minijuego
  - banner:
    - paragraph: Sección 1 de 1
    - heading "Verdadero o falso de seguridad" [level=2]
    - button "Expandir reproductor"
    - button "Usar tema claro"
  - paragraph: Completa esta sección para continuar.
  - region "Verdadero o falso de seguridad":
    - paragraph: Pregunta 1 de 5
    - progressbar "Pregunta actual"
    - group "Una señal de advertencia permite ignorar el peligro.":
      - text: Una señal de advertencia permite ignorar el peligro.
      - paragraph: "Tiempo restante: 10 s"
      - radio "Verdadero"
      - text: Verdadero
      - radio "Falso"
      - text: Falso
      - button "Confirmar respuesta" [disabled]
  - text: Progreso del curso
  - strong: 0/1
  - progressbar "Progreso del curso"
  - navigation "Navegación entre secciones":
    - button "Anterior" [disabled]
    - text: Paso 1 de 1
    - button "Finalizar curso" [disabled]
```

# Test source

```ts
  28  |   expect(response.status()).toBe(200)
  29  |   return response.json()
  30  | }
  31  | async function close(page, course) {
  32  |   const saved = page.waitForResponse(r=> r.request().method()==='PUT' && r.url().endsWith(route(course)+'/avance'))
  33  |   await dialog(page).getByRole('button',{name:'Cerrar',exact:true}).click()
  34  |   expect((await saved).status()).toBe(200)
  35  | }
  36  | async function restore(browser, course, check) {
  37  |   const other = await browser.newContext({baseURL})
  38  |   try {
  39  |     const page = await other.newPage()
  40  |     await login(page)
  41  |     await open(page, course)
  42  |     await check(page)
  43  |   } finally {await other.close()}
  44  | }
  45  | 
  46  | test('CP-840 · guardado periódico, luego un ciclo sin cambios', async ({page})=>{
  47  |   const course = courses[1]
  48  |   await login(page)
  49  |   const starts = []
  50  |   page.on('request',r=>{if(r.method()==='PUT'&&r.url().endsWith(route(course)+'/avance')) starts.push(Date.now())})
  51  |   const start = Date.now()
  52  |   await open(page,course)
  53  |   await expect.poll(()=>starts.length,{timeout:14000}).toBe(1)
  54  |   expect(starts[0]-start).toBeGreaterThanOrEqual(9500)
  55  |   expect(starts[0]-start).toBeLessThan(13000)
  56  |   await expect.poll(async ()=>(await read(page,course)).puntoGuardado?.seccionId).toBe(course.capsula)
  57  |   await expect.poll(()=>Date.now()-starts[0],{timeout:14000,intervals:[500]}).toBeGreaterThan(10500)
  58  |   expect(starts).toHaveLength(1)
  59  |   console.log('Intervalo medido:',starts[0]-start,'ms; PUT adicionales sin cambios:',starts.length-1)
  60  | })
  61  | 
  62  | test('CP-841 y CP-845 · orden parcial, cierre del reproductor y reanudación',async({browser,page})=>{
  63  |   const course=courses[2]
  64  |   await login(page)
  65  |   await open(page,course)
  66  |   const steps=page.getByRole('list',{name:'Pasos'})
  67  |   const first=await steps.getByRole('listitem').first().getByRole('button').first().getAttribute('aria-label')
  68  |   await steps.getByRole('button',{name:first,exact:true}).click()
  69  |   await steps.getByRole('button',{name:'Posición 2',exact:true}).click()
  70  |   const order=await steps.getByRole('listitem').allTextContents()
  71  |   await close(page,course)
  72  |   await expect.poll(async()=>(await read(page,course)).puntoGuardado?.posiciones?.[course.capsula]?.juego?.estado?.length).toBe(3)
  73  |   await restore(browser,course,async second=>{
  74  |     const resumed=second.getByRole('list',{name:'Pasos'})
  75  |     await expect(resumed).toBeVisible()
  76  |     expect(await resumed.getByRole('listitem').allTextContents()).toEqual(order)
  77  |     await shot(second,'EV-CP-845_orden_reanudado')
  78  |   })
  79  | })
  80  | 
  81  | test('CP-846 · clasificación parcial al cerrar la pestaña',async({browser,page})=>{
  82  |   const course=courses[4]
  83  |   await login(page)
  84  |   await open(page,course)
  85  |   await page.getByRole('button',{name:'Pasillo libre de obstáculos',exact:true}).click()
  86  |   await page.getByRole('button',{name:'Condición segura',exact:true}).click()
  87  |   const routePayload = () => page.context().request.get(route(course)+'/capsulas').then(r=>r.json())
  88  |   await page.close({runBeforeUnload:true})
  89  |   await expect.poll(async()=>Object.keys((await routePayload()).puntoGuardado?.posiciones?.[course.capsula]?.juego?.estado??{}).length).toBe(1)
  90  |   await restore(browser,course,async second=>{
  91  |     await expect(second.getByRole('list',{name:'Tarjetas en Condición segura'}).getByRole('button',{name:'Pasillo libre de obstáculos',exact:true})).toBeVisible()
  92  |     await shot(second,'EV-CP-846_clasificacion_reanudada')
  93  |   })
  94  | })
  95  | 
  96  | test('CP-847 · emparejamiento parcial entre contextos',async({browser,page})=>{
  97  |   const course=courses[5]
  98  |   await login(page)
  99  |   await open(page,course)
  100 |   await page.getByRole('button',{name:'Protección de la cabeza',exact:true}).click()
  101 |   await page.getByRole('button',{name:'Casco de seguridad',exact:true}).click()
  102 |   await close(page,course)
  103 |   await expect.poll(async()=>Object.keys((await read(page,course)).puntoGuardado?.posiciones?.[course.capsula]?.juego?.estado??{}).length).toBe(1)
  104 |   await restore(browser,course,async second=>{
  105 |     await expect(second.getByRole('button',{name:'Casco de seguridad',exact:true})).toHaveAttribute('aria-description','Emparejada con Protección de la cabeza')
  106 |     await shot(second,'EV-CP-847_emparejamiento_reanudado')
  107 |   })
  108 | })
  109 | 
  110 | for (const [index,cp] of [[6,848],[7,849]]) {
  111 |   test('CP-'+cp+' · respuesta y posición se retoman',async({browser,page})=>{
  112 |     const course=courses[index]
  113 |     await login(page)
  114 |     await open(page,course)
  115 |     const status=page.getByText(/Tiempo restante: \d+ s/)
  116 |     await page.getByRole('radio').first().focus()
  117 |     await page.keyboard.press('Space')
  118 |     await page.getByRole('button',{name:'Confirmar respuesta'}).click({timeout:9000})
  119 |     await expect(page.getByText(/Pregunta 2 de /)).toBeVisible()
  120 |     let remaining
  121 |     if(index===6){
  122 |       const initial=Number((await status.innerText()).match(/\d+/)[0])
  123 |       await expect.poll(async()=>Number((await status.innerText()).match(/\d+/)[0])).toBeLessThanOrEqual(initial-2)
  124 |       remaining=Number((await status.innerText()).match(/\d+/)[0])
  125 |     }
  126 |     await close(page,course)
  127 |     await restore(browser,course,async second=>{
> 128 |       await expect(second.getByText(/Pregunta 2 de /)).toBeVisible()
      |                                                        ^ Error: expect(locator).toBeVisible() failed
  129 |       if(index===6){
  130 |         const time=Number((await second.getByText(/Tiempo restante: \d+ s/).innerText()).match(/\d+/)[0])
  131 |         console.log('Segundos al guardar:',remaining,'al retomar:',time)
  132 |         expect(time).toBeLessThanOrEqual(remaining)
  133 |         expect(time).toBeGreaterThanOrEqual(remaining-1)
  134 |       }
  135 |       await second.getByRole('button',{name:'Pregunta anterior'}).click()
  136 |       await expect(second.getByRole('radio').first()).toBeChecked()
  137 |       await shot(second,'EV-CP-'+cp+'_respuesta_reanudada')
  138 |     })
  139 |   })
  140 | }
  141 | 
  142 | test('CP-855 · versión nueva durante la reproducción, aviso y cese de envíos',async({page})=>{
  143 |   const course=courses[2]
  144 |   await login(page)
  145 |   await open(page,course)
  146 |   expect(course.curso).toMatch(/^[0-9a-f-]{36}$/)
  147 |   execFileSync('docker',['exec','apollo-qa-db','psql','-v','ON_ERROR_STOP=1','-U','apollo','-d','apollo_hu47_r1_716bb24','-c',
  148 |     "update capacitaciones set version_capsulas=version_capsulas+1 where id='"+course.curso+"'::uuid"])
  149 |   const attempts=[]
  150 |   page.on('response',r=>{if(r.request().method()==='PUT'&&r.url().endsWith(route(course)+'/avance'))attempts.push(r.status())})
  151 |   await expect(page.getByText(/Tu avance ya no se está guardando/)).toBeVisible({timeout:15000})
  152 |   expect(attempts).toEqual([409])
  153 |   await shot(page,'EV-CP-855_aviso_version')
  154 |   await dialog(page).getByRole('button',{name:'Cerrar',exact:true}).click()
  155 |   await expect(dialog(page)).toHaveCount(0)
  156 |   expect(attempts).toEqual([409])
  157 | })
  158 | 
  159 | 
  160 | 
```