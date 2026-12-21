# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: qa_hu47.spec.cjs >> CP-841 y CP-845 · orden a medias, cierre del reproductor y segunda sesión
- Location: qa_hu47.spec.cjs:160:1

# Error details

```
Test timeout of 60000ms exceeded.
```

```
Error: locator.click: Test timeout of 60000ms exceeded.
Call log:
  - waiting for getByRole('button', { name: 'Abrir módulo' })

```

# Page snapshot

```yaml
- generic [ref=f2e2]:
  - generic [ref=f2e3]:
    - link "Saltar al contenido" [ref=f2e4] [cursor=pointer]:
      - /url: "#contenido"
    - banner [ref=f2e5]:
      - generic [ref=f2e6]:
        - link "Apollo, inicio" [ref=f2e7] [cursor=pointer]:
          - /url: /trabajador
          - generic [ref=f2e8]: Apollo
        - navigation "Mi formación" [ref=f2e14]:
          - link "Inicio" [ref=f2e15] [cursor=pointer]:
            - /url: /trabajador
          - link "Mis capacitaciones" [ref=f2e16] [cursor=pointer]:
            - /url: /trabajador/capacitaciones
          - link "Mi progreso y constancias" [ref=f2e17] [cursor=pointer]:
            - /url: /trabajador/progreso
        - generic "Minera Andina QA S.A.C." [ref=f2e19]:
          - generic [aria-hidden] [ref=f2e20]: MA
          - generic [ref=f2e21]:
            - generic [ref=f2e22]: Empresa
            - generic [ref=f2e23]: Minera Andina QA S.A.C.
        - button "Notificaciones" [ref=f2e24] [cursor=pointer]
        - button "Menú de perfil de t011" [ref=f2e28] [cursor=pointer]: T0
    - main [ref=f2e29]:
      - generic [ref=f2e30]:
        - generic [ref=f2e31]:
          - generic [ref=f2e32]:
            - paragraph [ref=f2e33]: Capacitación
            - heading "[Demo] Bloqueo y aislamiento de equipos" [level=1] [ref=f2e34]
          - generic [ref=f2e35]:
            - generic [ref=f2e36]: 3 de 11 módulos
            - progressbar "Avance de la capacitación" [ref=f2e37]
            - generic [ref=f2e39]: 27%
          - link "Salir" [ref=f2e41] [cursor=pointer]:
            - /url: /trabajador/capacitaciones
        - generic [ref=f2e44]:
          - navigation "Contenido del curso" [ref=f2e45]:
            - paragraph [ref=f2e46]: Contenido del curso
            - list [ref=f2e47]:
              - listitem [ref=f2e48]:
                - 'button "Módulo 1: Antes de iniciar Diapositivas · Completado" [ref=f2e49] [cursor=pointer]':
                  - generic [ref=f2e53]:
                    - generic [ref=f2e54]: "Módulo 1: Antes de iniciar"
                    - generic [ref=f2e55]: Diapositivas · Completado
              - listitem [ref=f2e56]:
                - 'button "Módulo 2: Ordenar los pasos del bloqueo Actividad práctica · Completado" [ref=f2e57] [cursor=pointer]':
                  - generic [ref=f2e61]:
                    - generic [ref=f2e62]: "Módulo 2: Ordenar los pasos del bloqueo"
                    - generic [ref=f2e63]: Actividad práctica · Completado
              - listitem [ref=f2e64]:
                - 'button "Módulo 3: Guía de bloqueo de equipos Actividad práctica · Completado" [ref=f2e65] [cursor=pointer]':
                  - generic [ref=f2e69]:
                    - generic [ref=f2e70]: "Módulo 3: Guía de bloqueo de equipos"
                    - generic [ref=f2e71]: Actividad práctica · Completado
              - listitem [ref=f2e72]:
                - 'button "Módulo 4: Clasificar condiciones de seguridad Actividad práctica · En curso" [ref=f2e73] [cursor=pointer]':
                  - generic [aria-hidden] [ref=f2e74]: "4"
                  - generic [ref=f2e75]:
                    - generic [ref=f2e76]: "Módulo 4: Clasificar condiciones de seguridad"
                    - generic [ref=f2e77]: Actividad práctica · En curso
              - listitem [ref=f2e78]:
                - 'button "Módulo 5: Emparejar equipos de protección Actividad práctica · Bloqueado" [disabled] [ref=f2e79]':
                  - generic [ref=f2e84]:
                    - generic [ref=f2e85]: "Módulo 5: Emparejar equipos de protección"
                    - generic [ref=f2e86]: Actividad práctica · Bloqueado
              - listitem [ref=f2e87]:
                - 'button "Módulo 6: Verdadero o falso de seguridad Actividad práctica · Bloqueado" [disabled] [ref=f2e88]':
                  - generic [ref=f2e93]:
                    - generic [ref=f2e94]: "Módulo 6: Verdadero o falso de seguridad"
                    - generic [ref=f2e95]: Actividad práctica · Bloqueado
              - listitem [ref=f2e96]:
                - 'button "Módulo 7: Decidir ante un riesgo Actividad práctica · Bloqueado" [disabled] [ref=f2e97]':
                  - generic [ref=f2e102]:
                    - generic [ref=f2e103]: "Módulo 7: Decidir ante un riesgo"
                    - generic [ref=f2e104]: Actividad práctica · Bloqueado
              - listitem [ref=f2e105]:
                - 'button "Módulo 8: Emparejar señales de seguridad Actividad práctica · Bloqueado" [disabled] [ref=f2e106]':
                  - generic [ref=f2e111]:
                    - generic [ref=f2e112]: "Módulo 8: Emparejar señales de seguridad"
                    - generic [ref=f2e113]: Actividad práctica · Bloqueado
              - listitem [ref=f2e114]:
                - 'button "Módulo 9: Clasificar hallazgos antes de comenzar Actividad práctica · Bloqueado" [disabled] [ref=f2e115]':
                  - generic [ref=f2e120]:
                    - generic [ref=f2e121]: "Módulo 9: Clasificar hallazgos antes de comenzar"
                    - generic [ref=f2e122]: Actividad práctica · Bloqueado
              - listitem [ref=f2e123]:
                - 'button "Módulo 10: Verdadero o falso de inspección previa Actividad práctica · Bloqueado" [disabled] [ref=f2e124]':
                  - generic [ref=f2e129]:
                    - generic [ref=f2e130]: "Módulo 10: Verdadero o falso de inspección previa"
                    - generic [ref=f2e131]: Actividad práctica · Bloqueado
              - listitem [ref=f2e132]:
                - 'button "Módulo 11: Decidir ante un hallazgo en la zona Actividad práctica · Bloqueado" [disabled] [ref=f2e133]':
                  - generic [ref=f2e138]:
                    - generic [ref=f2e139]: "Módulo 11: Decidir ante un hallazgo en la zona"
                    - generic [ref=f2e140]: Actividad práctica · Bloqueado
              - listitem [ref=f2e141]:
                - button "Evaluación final Se desbloquea al completar los 11 módulos" [disabled] [ref=f2e142]:
                  - generic [ref=f2e147]:
                    - generic [ref=f2e148]: Evaluación final
                    - generic [ref=f2e149]: Se desbloquea al completar los 11 módulos
          - article [active] [ref=f2e150]:
            - generic [ref=f2e151]:
              - paragraph [ref=f2e152]: Módulo 2
              - heading "Ordenar los pasos del bloqueo" [level=2] [ref=f2e153]
              - generic [ref=f2e154]:
                - generic [ref=f2e158]:
                  - paragraph [ref=f2e159]: Actividad práctica
                  - paragraph [ref=f2e160]: Pon en práctica lo aprendido con una actividad interactiva.
                  - paragraph [ref=f2e161]: Completado
                - button "Repasar" [ref=f2e164] [cursor=pointer]
            - generic [ref=f2e167]:
              - 'button "Anterior Módulo 1: Antes de iniciar" [ref=f2e168] [cursor=pointer]':
                - generic [ref=f2e169]: Anterior
                - generic [ref=f2e172]: "Módulo 1: Antes de iniciar"
              - 'button "Siguiente Módulo 3: Guía de bloqueo de equipos" [ref=f2e173] [cursor=pointer]':
                - generic [ref=f2e174]: Siguiente
                - generic [ref=f2e177]: "Módulo 3: Guía de bloqueo de equipos"
  - region "Notifications alt+T"
```

# Test source

```ts
  1   | const path = require('node:path')
  2   | const { randomUUID } = require('node:crypto')
  3   | const { test, expect } = require('../../../../apps/api/node_modules/playwright/test')
  4   | const { usuario: password } = require('../ht20/secretos.json')
  5   | const ev = path.resolve(__dirname, '../../03_Evidencias/HU47/R3-da23969')
  6   | const course = '08f293fe-476e-47a5-8b02-97ec54ae1d67'
  7   | const coursePath = '/trabajador/capacitaciones/' + course
  8   | const api = '/api/mis-capacitaciones/' + course
  9   | 
  10  | async function login(page, user = 't011', company = 'qa-ht20-a') {
  11  |   await page.goto('/login')
  12  |   await page.getByLabel('Subdominio de la empresa').fill(company)
  13  |   await page.locator('#usuario').fill(user)
  14  |   await page.locator('input[type=password]').fill(password)
  15  |   await page.getByRole('button', { name: 'Ingresar' }).click()
  16  |   await page.waitForURL('**/trabajador')
  17  | }
  18  | async function read(page) {
  19  |   const response = await page.request.get(api + '/capsulas')
  20  |   expect(response.status()).toBe(200)
  21  |   return response.json()
  22  | }
  23  | async function open(page, name) {
  24  |   await page.goto(coursePath)
  25  |   if (name) {
  26  |     await page.getByRole('navigation', { name: 'Contenido del curso' })
  27  |       .getByRole('button', {name, exact:false}).click()
  28  |   }
> 29  |   await page.getByRole('button', { name: 'Abrir módulo' }).click()
      |                                                            ^ Error: locator.click: Test timeout of 60000ms exceeded.
  30  | }
  31  | async function point(page, data) {
  32  |   const response = await page.request.put(api + '/avance', { data })
  33  |   const body = await response.json()
  34  |   return { status: response.status(), body }
  35  | }
  36  | 
  37  | test('CP-840 y CP-842 · intervalo, sin cambios, y apertura en otro contexto', async ({ browser, page }) => {
  38  |   await login(page)
  39  |   const route = await read(page)
  40  |   const target = route.capsulas[0]
  41  |   const requests = []
  42  |   page.on('request', request => {
  43  |     if (request.method()==='PUT' && request.url().endsWith('/avance')) requests.push(Date.now())
  44  |   })
  45  |   const since = Date.now()
  46  |   await open(page, target.titulo)
  47  |   await expect.poll(() => requests.length, { timeout: 15000 }).toBe(1)
  48  |   console.log('ms desde apertura hasta el PUT:', requests[0] - since)
  49  |   expect(requests[0] - since).toBeGreaterThanOrEqual(9500)
  50  |   await expect.poll(async () => (await read(page)).puntoGuardado?.seccionId).toBe(target.id)
  51  |   await expect.poll(() => Date.now() - requests[0], { timeout: 12500, intervals: [500] }).toBeGreaterThan(10500)
  52  |   expect(requests).toHaveLength(1)
  53  |   const second = await browser.newContext({ baseURL: process.env.QA_WEB })
  54  |   try {
  55  |     const otherDevice = await second.newPage()
  56  |     await login(otherDevice)
  57  |     await otherDevice.goto(coursePath)
  58  |     await expect(otherDevice.locator('#modulo-actual').getByText(target.titulo, { exact:true })).toBeVisible()
  59  |     await otherDevice.screenshot({ path: path.join(ev, 'EV-CP-842_modulo_segundo_contexto.png') })
  60  |   } finally {
  61  |     await second.close()
  62  |   }
  63  | })
  64  | 
  65  | test('CP-850 · PDF en página 2 desde otro contexto', async ({ browser, page }) => {
  66  |   await login(page)
  67  |   await open(page, 'Ordenar los pasos del bloqueo')
  68  |   await completeOrder(page)
  69  |   await page.getByRole('navigation', {name:'Navegación entre secciones'}).getByRole('button', {name:'Siguiente'}).click()
  70  |   const nav = page.getByRole('navigation', { name: 'Páginas del documento' })
  71  |   await nav.getByRole('button', { name: 'Siguiente' }).click()
  72  |   await expect(nav.getByText('Página 2 de 2')).toBeVisible()
  73  |   await page.getByRole('button', {name:'Cerrar', exact:true}).click()
  74  |   await expect.poll(async () => {
  75  |     const { puntoGuardado, capsulas } = await read(page)
  76  |     const id = capsulas.find(c => c.titulo === 'Guía de bloqueo de equipos').id
  77  |     return puntoGuardado?.posiciones?.[id]?.juego?.estado
  78  |   }, { timeout: 12000 }).toBeTruthy()
  79  |   const other = await browser.newContext({ baseURL:process.env.QA_WEB })
  80  |   try {
  81  |     const restored = await other.newPage()
  82  |     await login(restored)
  83  |     await open(restored)
  84  |     await expect(restored.getByText('Página 2 de 2', {exact:true})).toBeVisible()
  85  |     await restored.screenshot({ path:path.join(ev,'EV-CP-850_pdf_pagina_2.png') })
  86  |   } finally {
  87  |     await other.close()
  88  |   }
  89  | })
  90  | 
  91  | test('CP-851 · secuencia atrasada con guardado del segundo contexto intercalado', async ({ page }) => {
  92  |   await login(page)
  93  |   const route = await read(page)
  94  |   const a = randomUUID()
  95  |   const b = randomUUID()
  96  |   const [first, second] = route.capsulas
  97  |   const base = { version: route.versionRecorrido, completadas: [], respuestas: {}, posiciones: {} }
  98  |   const a2 = await point(page, { ...base, origen: a, secuencia: 2, seccionId: second.id, completadas: [first.id] })
  99  |   const b1 = await point(page, { ...base, origen: b, secuencia: 1, seccionId: second.id })
  100 |   const a1 = await point(page, { ...base, origen: a, secuencia: 1, seccionId: first.id })
  101 |   const actual = (await read(page)).puntoGuardado
  102 |   console.log('A2, B1, A1 - HTTP:', a2.status,b1.status,a1.status, 'sección esperada:',second.id,'guardada:',actual?.seccionId)
  103 |   expect(a2.status).toBe(200)
  104 |   expect(b1.status).toBe(200)
  105 |   expect(a1.status).toBe(200)
  106 |   expect(actual.completadas).toContain(first.id)
  107 |   expect(actual.seccionId).toBe(second.id)
  108 | })
  109 | 
  110 | test('CP-853 · versión inválida y límite ASCII/multibyte', async ({ page }) => {
  111 |   await login(page)
  112 |   const route = await read(page)
  113 |   const [capsule] = route.capsulas
  114 |   const base = { version: route.versionRecorrido, completadas: [], respuestas: {}, seccionId: capsule.id,
  115 |     posiciones: { [capsule.id]: { juego: { revisionId: randomUUID(), estado: { nota: '' } } } } }
  116 |   expect((await point(page,{ ...base, version: 'inválida' })).status).toBe(400)
  117 |   const overhead = Buffer.byteLength(JSON.stringify(base))
  118 |   base.posiciones[capsule.id].juego.estado.nota = 'a'.repeat(98304 - overhead)
  119 |   const size1 = Buffer.byteLength(JSON.stringify(base))
  120 |   const ascii = await point(page, base)
  121 |   base.posiciones[capsule.id].juego.estado.nota += 'a'
  122 |   const over = await point(page, base)
  123 |   base.posiciones[capsule.id].juego.estado.nota = 'é'.repeat(Math.ceil((99000-overhead)/2))
  124 |   const size2 = Buffer.byteLength(JSON.stringify(base))
  125 |   const multibyte = await point(page, base)
  126 |   console.log('ASCII',size1,ascii.status,'ASCII +1',over.status,'UTF-8',size2,multibyte.status)
  127 |   expect(ascii.status).toBe(200)
  128 |   expect(over.status).toBe(400)
  129 |   expect(multibyte.status).toBe(400)
```