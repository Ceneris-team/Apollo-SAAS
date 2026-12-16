# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: qa_hu24_ui.spec.cjs >> CP-633 · un corte de 5 minutos exactos con decimales se guarda
- Location: qa\apollo\scripts\qa_hu24_ui.spec.cjs:17:1

# Error details

```
Error: expect(received).toEqual(expected) // deep equality

- Expected  - 2
+ Received  + 2

  Array [
-   255.7,
-   555.7,
+   0,
+   300,
  ]
```

# Page snapshot

```yaml
- generic:
  - generic:
    - generic:
      - link [aria-hidden]:
        - /url: "#contenido"
        - text: Saltar al contenido
      - generic:
        - banner [aria-hidden]:
          - button
          - generic:
            - navigation:
              - generic:
                - link:
                  - /url: /admin/capacitaciones
                  - text: Capacitaciones
            - heading [level=1]: Trabajo en altura
          - generic:
            - generic:
              - generic [aria-hidden]: QH
          - button:
            - generic [aria-hidden]: "3"
          - button: AD
        - main:
          - generic:
            - generic [aria-hidden]:
              - generic:
                - navigation:
                  - link:
                    - /url: /admin/capacitaciones/cba26e90-0949-4d2d-b3fe-784e17f9435d/materiales
                    - text: Material
                  - link:
                    - /url: ""
                    - text: Cápsulas
                  - link:
                    - /url: /admin/capacitaciones/cba26e90-0949-4d2d-b3fe-784e17f9435d/preguntas
                    - text: Preguntas
                  - link:
                    - /url: /admin/capacitaciones/cba26e90-0949-4d2d-b3fe-784e17f9435d/nota
                    - text: Nota
                  - link:
                    - /url: /admin/capacitaciones/cba26e90-0949-4d2d-b3fe-784e17f9435d/recorrido
                    - text: Recorrido
                  - link:
                    - /url: /admin/capacitaciones/cba26e90-0949-4d2d-b3fe-784e17f9435d/resultados
                    - text: Resultados
                  - link:
                    - /url: /admin/capacitaciones/cba26e90-0949-4d2d-b3fe-784e17f9435d/revision
                    - text: Configuración
              - paragraph: Divide el contenido en cápsulas cortas y ordénalas arrastrándolas. El trabajador las recorrerá de arriba hacia abajo.
            - generic:
              - region "Cápsulas (2/50)":
                - generic [aria-hidden]:
                  - generic:
                    - heading [level=2]:
                      - text: Cápsulas
                      - generic: (2/50)
                    - paragraph: 10 min de video · Arrastra desde el asa o usa el menú para mover
                  - generic:
                    - generic:
                      - text: Video con transcripción
                      - combobox
                    - generic:
                      - button [disabled]: Generar con IA
                      - paragraph: Ya hay una propuesta para este video.
                    - button: Nueva cápsula
                - list [aria-hidden]:
                  - listitem:
                    - generic:
                      - button
                      - generic [aria-hidden]: "1"
                      - generic:
                        - paragraph: "Parte 1: trabajo en altura"
                        - paragraph: Video · 0:00 – 5:00 · 5 min · altura.mp4
                      - button
                  - listitem:
                    - generic:
                      - button
                      - generic [aria-hidden]: "2"
                      - generic:
                        - paragraph: "Parte 2: trabajo en altura"
                        - paragraph: Video · 5:00 – 10:00 · 5 min · altura.mp4
                      - button
                - status
              - complementary [aria-hidden]:
                - generic:
                  - heading [level=2]: Así lo verá el trabajador
                - paragraph: Orden guardado actualmente.
                - list:
                  - listitem:
                    - generic: "1"
                    - generic:
                      - paragraph: "Parte 1: trabajo en altura"
                      - paragraph: 0:00 – 5:00 · 5 min
                  - listitem:
                    - generic: "2"
                    - generic:
                      - paragraph: "Parte 2: trabajo en altura"
                      - paragraph: 5:00 – 10:00 · 5 min
                - link:
                  - /url: /admin/capacitaciones/cba26e90-0949-4d2d-b3fe-784e17f9435d/vista-previa
                  - text: Abrir vista previa
            - region "Orden de preguntas":
              - generic [aria-hidden]:
                - heading [level=2]: Orden de preguntas
                - link:
                  - /url: /admin/capacitaciones/cba26e90-0949-4d2d-b3fe-784e17f9435d/preguntas
                  - text: Banco de preguntas
              - paragraph [aria-hidden]: Ordena las preguntas sueltas y las de cada pantalla. Las preguntas de video se muestran en el segundo configurado.
              - generic [aria-hidden]:
                - text: Ubicación
                - combobox
              - paragraph [aria-hidden]: Esta sección aún no tiene preguntas.
              - status
    - region "Notifications alt+T":
      - list:
        - listitem:
          - button "Close toast"
          - generic:
            - generic: Cápsulas generadas
            - generic: Revisa los cortes, resúmenes y preguntas antes de publicar la capacitación.
  - dialog "Editar cápsula" [ref=f2e2]:
    - generic [ref=f2e3]:
      - generic [ref=f2e4]:
        - heading "Editar cápsula" [level=2] [ref=f2e5]
        - paragraph [ref=f2e6]: Paso 1 del recorrido
      - button "Cerrar" [ref=f2e7] [cursor=pointer]
    - generic [ref=f2e12]:
      - paragraph [ref=f2e13]: Cápsula de video
      - generic [ref=f2e20]:
        - generic [ref=f2e21]: Título
        - textbox "Título" [ref=f2e22]:
          - /placeholder: Ej. Uso correcto del casco
          - text: "Parte 1: trabajo en altura"
        - paragraph [ref=f2e23]: Lo verá el trabajador como nombre del paso.
      - generic [ref=f2e24]:
        - generic [ref=f2e25]: Descripción (opcional)
        - textbox "Descripción (opcional)" [ref=f2e26]:
          - /placeholder: Qué aprenderá en esta cápsula
          - text: Resumen de la parte 1 del video de trabajo en altura.
      - generic [ref=f2e27]:
        - generic [ref=f2e28]: Material
        - combobox "Material" [disabled] [ref=f2e30]:
          - option "Selecciona un archivo…"
          - option "altura.mp4" [selected]
      - group "Fragmento del video" [ref=f2e31]:
        - generic [ref=f2e36]:
          - generic [ref=f2e37]: 0:00
          - generic [ref=f2e38]: 10:00
        - generic [ref=f2e39]:
          - generic [ref=f2e40]:
            - generic [ref=f2e41]: Inicio
            - textbox "Inicio" [ref=f2e42]:
              - /placeholder: 0:00
              - text: 4:15.7
          - generic [ref=f2e43]:
            - generic [ref=f2e44]: Fin
            - textbox "Fin" [active] [invalid] [ref=f2e45]:
              - /placeholder: 10:00
              - text: 9:15.7
            - paragraph [ref=f2e46]: La cápsula generada no puede durar más de 5 minutos.
        - generic [ref=f2e47]:
          - generic [ref=f2e48]: "Duración: 5 min · Video de 10:00"
          - button "Usar video completo" [ref=f2e49] [cursor=pointer]
    - generic [ref=f2e50]:
      - button "Cancelar" [ref=f2e51] [cursor=pointer]
      - button "Guardar cambios" [ref=f2e52] [cursor=pointer]
```

# Test source

```ts
  1  | // QA HU-24 (APO-116) · pantalla real «Recorrido de la capacitación» con API, base y cliente compilados; IA simulada.
  2  | const { test, expect } = require(process.env.PW_TEST), { sec, id } = require('./qa_hu24_env.cjs'), { sql, guion, curso, tramos, capsulas, preguntas, capsula } = require('./qa_hu24_lib.cjs')
  3  | const foto = async (p, t, n) => { await p.waitForTimeout(700); const f = `${process.env.HU24_SALIDA}/${n}-${/iPhone/.test(t.project.name) ? 'iphone' : /Pixel/.test(t.project.name) ? 'pixel' : 'laptop'}.png`; await p.screenshot({ path: f }); await t.attach(n, { path: f, contentType: 'image/png' }) }
  4  | const nota = (t, n, x) => t.attach(n, { body: typeof x === 'string' ? x : JSON.stringify(x, null, 1), contentType: 'text/plain' })
  5  | const abrir = async (p, x) => { await p.goto('/login'); await p.getByLabel('Subdominio de la empresa').fill('qa-hu24-a'); await p.locator('#usuario').fill('admin.a'); await p.locator('input[type=password]').fill(sec.usuario); await p.getByRole('button', { name: 'Ingresar' }).click(); await p.waitForURL(u => !u.pathname.includes('login')); await p.goto(`/admin/capacitaciones/${x.c}/capsulas`); await p.getByRole('heading', { name: /^Cápsulas/ }).waitFor() }
  6  | const boton = p => p.getByRole('button', { name: 'Generar con IA' }), editar = async (p, n) => { await p.getByRole('button', { name: new RegExp(`Acciones de «Parte ${n}`) }).click(); await p.getByRole('menuitem', { name: 'Editar' }).click(); const d = p.getByRole('dialog'); await expect(d.getByLabel('Fin')).toBeVisible(); return d }
  7  | const generada = async (p, dur, ...t) => { const x = await curso({ dur }); await guion({ capsulas: t.slice(1).map((f, i) => capsula(i + 1, t[i], f)) }); await abrir(p, x); await boton(p).click(); await expect(p.getByText('Cápsulas generadas')).toBeVisible(); return x }
  8  | const guardar = d => d.getByRole('button', { name: /Guardar cambios|Desanclar y guardar/ }).click()
  9  | test.beforeAll(() => sql('update empresas set limite_creditos_ia=10000000'))
  10 | 
  11 | test('CP-620 · generar desde la pantalla muestra las cápsulas en orden', async ({ page }, t) => { const x = await curso({ dur: 720 }); await guion({ esperaMs: 1500 }); await abrir(page, x); await boton(page).click(); await expect(boton(page)).toBeDisabled(); await foto(page, t, 'cp620-generando'); await expect(page.getByText('Cápsulas generadas')).toBeVisible(); for (const n of [1, 2, 3]) await expect(page.getByRole('button', { name: new RegExp(`Mover «Parte ${n}`) })).toBeVisible(); await expect(page.getByText('Ya hay una propuesta para este video.')).toBeVisible(); await foto(page, t, 'cp620-generadas'); await page.screenshot({ path: t.outputPath('completa.png'), fullPage: true }); await t.attach('pantalla completa', { path: t.outputPath('completa.png'), contentType: 'image/png' }) })
  12 | test('CP-629 · mover el fin, guardar y recargar conserva el corte', async ({ page }, t) => { const x = await generada(page, 540, 0, 270, 540); const d = await editar(page, 2); await d.getByLabel('Fin').fill('8:20'); await foto(page, t, 'cp629-editor'); await guardar(d); await expect(page.getByText('Cápsula actualizada')).toBeVisible(); await page.reload(); await expect(page.getByText(/4:30 – 8:20/).first()).toBeVisible(); expect((await tramos(x.c))[1]).toEqual([270, 500]); await foto(page, t, 'cp629-guardado') })
  13 | test('CP-630 · los cortes inválidos se avisan junto al campo y no se guardan', async ({ page }, t) => { const x = await generada(page, 540, 0, 270, 540); const d = await editar(page, 1), fin = d.getByLabel('Fin'), v = []; for (const [val, m] of [['2:59', /al menos 3 minutos/], ['5:01', /más de 5 minutos/], ['0:00', /menor que el fin/], ['9:30', /El video dura 9:00/], ['abc', /formato m:ss/], ['', /formato m:ss/]]) { await fin.fill(val); await guardar(d); await expect(d.getByText(m).first()).toBeVisible(); v.push(val); if (val === '2:59') await foto(page, t, 'cp630-menos-de-3') ; await expect(fin).toBeFocused() } expect(await tramos(x.c)).toEqual([[0, 270], [270, 540]]) })
  14 | test('CP-631 · acortar una cápsula avisa o ajusta la vecina', async ({ page }, t) => { const x = await generada(page, 540, 0, 270, 540); const d = await editar(page, 1); await d.getByLabel('Fin').fill('3:50'); await guardar(d); await expect(page.getByText('Cápsula actualizada')).toBeVisible(); await foto(page, t, 'cp631-hueco'); const tr = await tramos(x.c); await nota(t, 'tramos guardados', tr); const aviso = await page.getByText(/hueco|sin cubrir|queda fuera|no está incluid/i).count(); expect({ hueco: tr[1][0] - tr[0][1], aviso }).toEqual({ hueco: 0, aviso: expect.any(Number) }) })
  15 | test('CP-632 · un corte que deja fuera la pregunta no deja la cápsula sin pregunta', async ({ page }, t) => { const x = await generada(page, 540, 0, 270, 540); const d = await editar(page, 1); await d.getByLabel('Fin').fill('3:20'); await guardar(d); await expect(d.getByText(/quedaría fuera del fragmento/)).toBeVisible(); await foto(page, t, 'cp632-aviso'); await guardar(d); await expect(page.getByText('Cápsula actualizada')).toBeVisible(); await foto(page, t, 'cp632-sin-pregunta'); const c = await capsulas(x.c), q = await preguntas(x.c); expect(q.filter(y => y.capsula_id === c[0].id)).toHaveLength(1) })
  16 | test('CP-632 · el resumen de una cápsula generada es obligatorio', async ({ page }, t) => { const x = await generada(page, 540, 0, 270, 540); const d = await editar(page, 1); await nota(t, 'rótulos', await d.locator('label').allInnerTexts()); const r = d.locator('#capsula-descripcion'); await r.fill(''); await foto(page, t, 'cp632-resumen'); await guardar(d); await page.waitForTimeout(1500); expect((await capsulas(x.c))[0].descripcion).toBeTruthy() })
> 17 | test('CP-633 · un corte de 5 minutos exactos con decimales se guarda', async ({ page }, t) => { const x = await generada(page, 600, 0, 300, 600); await sql("update preguntas set segundo=280 where capacitacion_id=$1 and orden=1", [x.c]); const d = await editar(page, 1); await d.getByLabel('Inicio').fill('4:15.7'); await d.getByLabel('Fin').fill('9:15.7'); await guardar(d); await page.waitForTimeout(800); await foto(page, t, 'cp633-decimales'); expect((await tramos(x.c))[0]).toEqual([255.7, 555.7]) })
     |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               ^ Error: expect(received).toEqual(expected) // deep equality
  18 | test('CP-624 · un video de 5:30 explica por qué no se puede dividir', async ({ page }, t) => { await abrir(page, await curso({ dur: 330 })); await boton(page).click(); await expect(page.getByText(/no permite dividirlo completamente/)).toBeVisible(); await foto(page, t, 'cp624-no-divisible') })
  19 | test('CP-635 · sin créditos, la pantalla dice que faltan créditos', async ({ page }, t) => { await sql('update empresas set limite_creditos_ia=0 where id=$1', [id(1, 1)]); try { await abrir(page, await curso()); const r = page.waitForResponse(y => y.url().includes('generar-desde')); await boton(page).click(); await nota(t, 'respuesta de la API', await (await r).text()); await page.waitForTimeout(1200); await foto(page, t, 'cp635-sin-creditos'); await expect(page.getByText(/créditos/).first()).toBeVisible({ timeout: 2000 }) } finally { await sql('update empresas set limite_creditos_ia=10000000 where id=$1', [id(1, 1)]) } })
  20 | test('CP-635 · si la IA falla, el mensaje dice qué hacer y se puede reintentar', async ({ page }, t) => { const x = await curso(); await guion({ texto: 'x' }, { texto: 'x' }); await abrir(page, x); await boton(page).click(); await expect(page.getByText(/Vuelve a intentarlo/)).toBeVisible(); await foto(page, t, 'cp635-fallo-ia'); await expect(boton(page)).toBeEnabled(); await boton(page).click(); await expect(page.getByText('Cápsulas generadas')).toBeVisible() })
  21 | test('CP-635 · sin transcripción, la pantalla indica una acción posible', async ({ page }, t) => { await abrir(page, await curso({ segs: null })); await foto(page, t, 'cp635-sin-transcripcion'); await expect(boton(page)).toHaveCount(0); await expect(page.getByText(/Envía primero la transcripción/)).toHaveCount(0) })
  22 | test('CP-635 · el editor se usa con teclado y no se desborda', async ({ page }, t) => { await generada(page, 540, 0, 270, 540); const o = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth); expect(await o()).toBeLessThanOrEqual(0); const d = await editar(page, 2); expect(await o()).toBeLessThanOrEqual(0); await d.getByLabel('Fin').focus(); await page.keyboard.press('Control+A'); await page.keyboard.type('8:20'); await page.keyboard.press('Enter'); await expect(page.getByText('Cápsula actualizada')).toBeVisible(); await expect(page.getByText(/4:30 – 8:20/).first()).toBeVisible() })
  23 | test('CP-635 · la duración que muestra el editor no contradice el error', async ({ page }, t) => { await generada(page, 540, 0, 270, 540); const d = await editar(page, 1); await d.getByLabel('Fin').fill('2:45'); await guardar(d); await expect(d.getByText(/al menos 3 minutos/)).toBeVisible(); const x = await d.getByText(/Duración:/).innerText(); await nota(t, 'duración mostrada para 2:45', x); await d.getByText(/Duración:/).scrollIntoViewIfNeeded(); await foto(page, t, 'cp635-duracion'); expect(x).not.toMatch(/Duración: 3 min/) })
  24 | // U10: contraste WCAG AA del texto visible y habilitado.
  25 | const medir = (p, sel) => p.evaluate(s => {
  26 |   const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  27 |   const rgba = c => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255] }
  28 |   const L = c => { const [r, g, b] = c.map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b }
  29 |   const out = []
  30 |   for (const e of document.querySelectorAll(s + ' *')) {
  31 |     const t = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(' ').trim()
  32 |     if (!t || !e.getClientRects().length || e.closest('[disabled],[aria-disabled=true]')) continue
  33 |     const pila = []; for (let x = e; x; x = x.parentElement) { const b = rgba(getComputedStyle(x).backgroundColor); pila.push(b); if (b[3] === 1) break }
  34 |     let f = [255, 255, 255]; for (const b of pila.reverse()) f = f.map((v, i) => b[i] * b[3] + v * (1 - b[3]))
  35 |     const c = rgba(getComputedStyle(e).color), fg = f.map((v, i) => c[i] * c[3] + v * (1 - c[3])), a = L(fg), z = L(f)
  36 |     const px = parseFloat(getComputedStyle(e).fontSize), r = (Math.max(a, z) + .05) / (Math.min(a, z) + .05)
  37 |     if (r < (px >= 24 ? 3 : 4.5)) out.push(`${r.toFixed(2)} · ${t.slice(0, 50)}`)
  38 |   }
  39 |   return out
  40 | }, sel)
  41 | test('CP-635 · contraste del recorrido y del editor', async ({ page }, t) => { await generada(page, 540, 0, 270, 540); await page.waitForTimeout(700); const a = await medir(page, 'main'); const d = await editar(page, 1); await d.getByLabel('Fin').fill('2:45'); await guardar(d); await foto(page, t, 'cp635-contraste'); const b = await medir(page, '[role=dialog]'); await nota(t, 'textos bajo AA', { recorrido: a, editor: b }); expect([...a, ...b]).toEqual([]) })
  42 | 
```