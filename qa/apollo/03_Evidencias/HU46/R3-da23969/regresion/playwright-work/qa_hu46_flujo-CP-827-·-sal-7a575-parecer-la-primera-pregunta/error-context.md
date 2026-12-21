# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: qa_hu46_flujo.spec.cjs >> CP-827 · salida de pantalla completa estándar al aparecer la primera pregunta
- Location: ..\..\qa\apollo\_local\hu46-r3\qa_hu46_flujo.spec.cjs:125:1

# Error details

```
Test timeout of 100000ms exceeded.
```

```
Error: locator.waitFor: Test timeout of 100000ms exceeded.
Call log:
  - waiting for locator('video') to be visible
    190 × locator resolved to hidden <video playsinline="" preload="metadata" disableremoteplayback="" disablepictureinpicture="" aria-label="Video: Video 1" class="aspect-video w-full bg-black" controlslist="nodownload noplaybackrate noremoteplayback" src="http://127.0.0.1:4566/qa-hu46-c9b5663/qa-hu46/7/fixture.mp4?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Content-Sha256=UNSIGNED-PAYLOAD&X-Amz-Credential=test%2F20261221%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20261221T210000Z&X-Amz-Expires=7200&X-Amz-Signature=c33a3d22afd0529f2df00226f…></video>

```

# Page snapshot

```yaml
- generic:
  - generic:
    - generic:
      - link [aria-hidden]:
        - /url: "#contenido"
        - text: Saltar al contenido
      - banner [aria-hidden]:
        - generic:
          - link:
            - /url: /trabajador
            - generic: Apollo
          - navigation:
            - link:
              - /url: /trabajador
              - text: Inicio
            - link:
              - /url: /trabajador/capacitaciones
              - text: Mis capacitaciones
            - link:
              - /url: /trabajador/progreso
              - text: Mi progreso y constancias
          - generic:
            - generic:
              - generic [aria-hidden]: MA
              - generic:
                - generic: Empresa
                - generic: Minera Andina QA S.A.C.
          - button
          - button: T0
      - main:
        - generic:
          - generic [aria-hidden]:
            - generic:
              - paragraph: Capacitación
              - heading [level=1]: Video de práctica HU-46 7
            - generic:
              - generic: 0 de 1 módulos
              - progressbar
              - generic: 0%
            - generic:
              - link:
                - /url: /trabajador/capacitaciones
                - text: Salir
          - generic:
            - navigation [aria-hidden]:
              - paragraph: Contenido del curso
              - list:
                - listitem:
                  - button:
                    - generic [aria-hidden]: "1"
                    - generic:
                      - generic: "Módulo 1: Video 1"
                      - generic: Video · En curso
                - listitem:
                  - button [disabled]:
                    - generic:
                      - generic: Evaluación final
                      - generic: Se desbloquea al completar los 1 módulos
            - article:
              - generic:
                - paragraph: Módulo 1
                - heading "Video 1" [level=2]
                - generic:
                  - generic:
                    - paragraph: Video
                    - paragraph: Mira el video completo. Se detendrá en algunos momentos para hacerte preguntas.
                  - button "Abrir módulo"
              - generic:
                - button "Siguiente Evaluación final" [disabled]:
                  - generic: Siguiente
                  - generic: Evaluación final
    - region "Notifications alt+T"
  - dialog "Video de práctica HU-46 7" [ref=f2e2]:
    - generic [ref=f2e3]:
      - generic [ref=f2e4]:
        - heading "Video de práctica HU-46 7" [level=2] [ref=f2e5]
        - paragraph [ref=f2e6]: Recorrido de la capacitación
      - button "Cerrar" [ref=f2e7] [cursor=pointer]
    - generic [ref=f2e12]:
      - navigation "Secciones del curso" [ref=f2e13]:
        - list [ref=f2e14]:
          - listitem [ref=f2e15]:
            - button "1. Video 1 Video" [ref=f2e16] [cursor=pointer]:
              - generic [ref=f2e20]:
                - strong [ref=f2e21]: 1. Video 1
                - generic [ref=f2e22]: Video
      - generic [ref=f2e23]:
        - banner [ref=f2e24]:
          - generic [ref=f2e25]:
            - paragraph [ref=f2e26]: Sección 1 de 1
            - heading "Video 1" [level=2] [ref=f2e29]
          - generic [ref=f2e30]:
            - button "Expandir reproductor" [ref=f2e31] [cursor=pointer]
            - button "Usar tema claro" [ref=f2e37] [cursor=pointer]
        - paragraph [ref=f2e44]: Completa esta sección para continuar.
        - generic [ref=f2e46]:
          - generic [ref=f2e47]:
            - generic:
              - 'generic "Video: Video 1"'
            - dialog "Pregunta de control 1" [ref=f2e49]:
              - paragraph [ref=f2e50]: Verdadero o falso
              - paragraph [ref=f2e54]: Pregunta de control 1
              - radiogroup "Pregunta de control 1" [ref=f2e55]:
                - listitem [ref=f2e56]:
                  - radio "Verdadero" [active] [ref=f2e57] [cursor=pointer]
                - listitem [ref=f2e60]:
                  - radio "Falso" [ref=f2e61] [cursor=pointer]
              - button "Responder" [disabled] [ref=f2e65]
          - generic [ref=f2e66]:
            - generic [ref=f2e67]:
              - generic [ref=f2e68]: Visto hasta ahora
              - generic [ref=f2e69]: 0:02 / 0:20
            - progressbar "Parte del video que ya viste" [ref=f2e70]
          - status [ref=f2e72]: Responde la pregunta para continuar el video.
          - paragraph [ref=f2e73]: Mira el video completo para terminar la sección. Puedes retroceder, pero no adelantar más allá de lo que ya viste.
    - generic [ref=f2e75]:
      - generic [ref=f2e76]:
        - generic [ref=f2e77]: Progreso del curso
        - strong [ref=f2e78]: 0/1
        - progressbar "Progreso del curso" [ref=f2e79]
      - navigation "Navegación entre secciones" [ref=f2e80]:
        - button "Anterior" [disabled] [ref=f2e81]
        - generic [ref=f2e84]: Paso 1 de 1
        - button "Finalizar curso" [disabled] [ref=f2e85]
```

# Test source

```ts
  1  | const path = require('node:path')
  2  | const { test, expect, devices } = require('../../../../apps/api/node_modules/playwright/test')
  3  | const { usuario: password } = require('../ht20/secretos.json')
  4  | const base = process.env.HU46_WEB || 'http://127.0.0.1:5141'
  5  | const ev = path.resolve(__dirname, process.env.HU46_SALIDA || '../_local/hu46/capturas')
  6  | const course = index => '40800000-0000-4000-8000-00000000600' + index
  7  | const capsule = index => '40800000-0000-4000-8000-000000600' + index + '01'
  8  | const endpoint = index => '/api/mis-capacitaciones/' + course(index) + '/capsulas/' + capsule(index)
  9  | 
  10 | async function login(page, user) {
  11 |   await page.goto(base + '/login')
  12 |   await page.getByLabel('Subdominio de la empresa').fill('qa-ht20-a')
  13 |   await page.locator('#usuario').fill(user)
  14 |   await page.locator('input[type=password]').fill(password)
  15 |   await page.getByRole('button', { name: 'Ingresar' }).click()
  16 |   await page.waitForURL('**/trabajador')
  17 | }
  18 | 
  19 | async function openCourse(page, index) {
  20 |   await page.goto(base + '/trabajador/capacitaciones/' + course(index))
  21 |   await page.getByRole('button', { name: 'Abrir módulo' }).click()
> 22 |   await page.locator('video').waitFor()
     |                               ^ Error: locator.waitFor: Test timeout of 100000ms exceeded.
  23 |   await expect.poll(() => page.locator('video').evaluate(v => v.readyState)).toBeGreaterThan(0)
  24 | }
  25 | 
  26 | const play = video => video.evaluate(v => { v.muted = true; void v.play().catch(() => {}) })
  27 | const info = video => video.evaluate(v => ({
  28 |   second: Number(v.currentTime.toFixed(2)), paused: v.paused, controls: v.controls,
  29 |   fullscreen: Boolean(document.fullscreenElement), width: Math.round(v.getBoundingClientRect().width)
  30 | }))
  31 | const prompt = (page, number) => page.getByText('Pregunta de control ' + number, { exact: true })
  32 | const save = (page, filename) => page.screenshot({ path: path.join(ev, filename + '.png') })
  33 | const questionData = async (page, index) => (await page.request.get(endpoint(index) + '/preguntas')).json()
  34 | 
  35 | async function answer(page, choice, number, expectedCorrect) {
  36 |   await page.getByRole('radio', { name: choice }).click()
  37 |   const [response] = await Promise.all([
  38 |     page.waitForResponse(r => r.url().includes('/preguntas/') && r.url().endsWith('/respuesta') && r.status() === 200),
  39 |     page.getByRole('button', { name: 'Responder', exact: true }).click()
  40 |   ])
  41 |   const body = await response.json()
  42 |   expect(Object.keys(body).sort()).toEqual(['correcta', 'explicacion', 'numeroIntento'])
  43 |   expect(body.correcta).toBe(expectedCorrect)
  44 |   await expect(page.getByText('Retroalimentación de la pregunta ' + number + '.', { exact: true })).toBeVisible()
  45 |   return body
  46 | }
  47 | 
  48 | module.exports = { test, expect, devices, base, course, endpoint, login, openCourse, play, info, prompt, save, questionData, answer }
  49 | 
```