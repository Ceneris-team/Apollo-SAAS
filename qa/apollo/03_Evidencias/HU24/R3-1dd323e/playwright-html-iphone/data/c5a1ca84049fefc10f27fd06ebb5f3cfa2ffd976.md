# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: qa_hu24_r3_ui.spec.cjs >> CP-625 · a una cápsula generada antes del arreglo se le puede cambiar solo el título (DEF-114)
- Location: qa_hu24_r3_ui.spec.cjs:23:1

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: "Título nuevo"
Received: "Parte 2: trabajo en altura"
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
          - button
          - button: AD
        - main:
          - generic:
            - generic [aria-hidden]:
              - generic:
                - navigation:
                  - link:
                    - /url: /admin/capacitaciones/512430de-a882-4b0f-bfc4-f1379bd9cea8/materiales
                    - text: Material
                  - link:
                    - /url: ""
                    - text: Cápsulas
                  - link:
                    - /url: /admin/capacitaciones/512430de-a882-4b0f-bfc4-f1379bd9cea8/imagenes
                    - text: Imágenes
                  - link:
                    - /url: /admin/capacitaciones/512430de-a882-4b0f-bfc4-f1379bd9cea8/preguntas
                    - text: Preguntas
                  - link:
                    - /url: /admin/capacitaciones/512430de-a882-4b0f-bfc4-f1379bd9cea8/nota
                    - text: Nota
                  - link:
                    - /url: /admin/capacitaciones/512430de-a882-4b0f-bfc4-f1379bd9cea8/recorrido
                    - text: Recorrido
                  - link:
                    - /url: /admin/capacitaciones/512430de-a882-4b0f-bfc4-f1379bd9cea8/resultados
                    - text: Resultados
                  - link:
                    - /url: /admin/capacitaciones/512430de-a882-4b0f-bfc4-f1379bd9cea8/revision
                    - text: Configuración
              - paragraph: Divide el contenido en cápsulas cortas y ordénalas arrastrándolas. El trabajador las recorrerá de arriba hacia abajo.
              - generic:
                - generic: Estado de la capacitación
                - generic: Borrador
                - generic: Edición habilitada
            - generic [aria-hidden]:
              - generic:
                - heading [level=2]: Ampliar cápsulas con IA
                - paragraph: Usa los materiales procesados para agregar contenido sin reemplazar el existente.
              - button [disabled]: Añadir cápsulas con IA
            - generic:
              - region "Cápsulas (2/50)":
                - generic [aria-hidden]:
                  - generic:
                    - heading [level=2]:
                      - text: Cápsulas
                      - generic: (2/50)
                    - paragraph: 9:00 de video · Arrastra desde el asa o usa el menú para mover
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
                        - paragraph: Video · 0:00 – 4:30 · 4:30 · altura.mp4
                      - button
                  - listitem:
                    - generic:
                      - button
                      - generic [aria-hidden]: "2"
                      - generic:
                        - paragraph: "Parte 2: trabajo en altura"
                        - paragraph: Video · 4:30 – 9:00 · 4:30 · altura.mp4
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
                      - paragraph: 0:00 – 4:30 · 4:30
                  - listitem:
                    - generic: "2"
                    - generic:
                      - paragraph: "Parte 2: trabajo en altura"
                      - paragraph: 4:30 – 9:00 · 4:30
                - link:
                  - /url: /admin/capacitaciones/512430de-a882-4b0f-bfc4-f1379bd9cea8/vista-previa
                  - text: Abrir vista previa
            - region "Orden de preguntas":
              - generic [aria-hidden]:
                - heading [level=2]: Orden de preguntas
                - link:
                  - /url: /admin/capacitaciones/512430de-a882-4b0f-bfc4-f1379bd9cea8/preguntas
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
            - generic: No se pudo guardar la cápsula
            - generic: Los cortes deben coincidir con el inicio o fin de una frase de la transcripción.
  - dialog "Editar cápsula" [active] [ref=f3e2]:
    - generic [ref=f3e3]:
      - generic [ref=f3e4]:
        - heading "Editar cápsula" [level=2] [ref=f3e5]
        - paragraph [ref=f3e6]: Paso 2 del recorrido
      - button "Cerrar" [ref=f3e7] [cursor=pointer]
    - generic [ref=f3e12]:
      - paragraph [ref=f3e13]: Cápsula de video
      - generic [ref=f3e20]:
        - generic [ref=f3e21]: Título
        - textbox "Título" [ref=f3e22]:
          - /placeholder: Ej. Uso correcto del casco
          - text: Título nuevo
        - paragraph [ref=f3e23]: Lo verá el trabajador como nombre del paso.
      - generic [ref=f3e24]:
        - generic [ref=f3e25]: Resumen
        - textbox "Resumen" [ref=f3e26]:
          - /placeholder: Qué aprenderá en esta cápsula
          - text: Resumen de la parte 2 del video de trabajo en altura.
      - generic [ref=f3e27]:
        - generic [ref=f3e28]: Material
        - combobox "Material" [disabled] [ref=f3e30]:
          - option "Selecciona un archivo…"
          - option "altura.mp4" [selected]
      - group "Fragmento del video" [ref=f3e31]:
        - generic [ref=f3e36]:
          - generic [ref=f3e37]: 0:00
          - generic [ref=f3e38]: 9:00
        - generic [ref=f3e39]:
          - generic [ref=f3e40]:
            - generic [ref=f3e41]: Inicio
            - textbox "Inicio" [ref=f3e42]:
              - /placeholder: 0:00
              - text: 4:30.000
          - generic [ref=f3e43]:
            - generic [ref=f3e44]: Fin
            - textbox "Fin" [ref=f3e45]:
              - /placeholder: 9:00
              - text: 9:00.000
        - generic [ref=f3e46]:
          - generic [ref=f3e47]: "Duración: 4:30 · Video de 9:00"
          - button "Usar video completo" [ref=f3e48] [cursor=pointer]
      - alert [ref=f3e49]: Los cortes deben coincidir con el inicio o fin de una frase de la transcripción.
    - generic [ref=f3e50]:
      - button "Cancelar" [ref=f3e51] [cursor=pointer]
      - button "Guardar cambios" [ref=f3e52] [cursor=pointer]
```

# Test source

```ts
  1  | // QA HU-24 (APO-116) · Ronda 3 (dev 1dd323e) · pantalla real «Recorrido de la capacitación» con API, base y cliente compilados; IA simulada.
  2  | const { test, expect } = require(process.env.PW_TEST), { sec, id } = require('./qa_hu24_env.cjs'), { sql, guion, curso, tramos, capsulas, preguntas, capsula, sesion, pide, publicarCurso, visto } = require('./qa_hu24_lib.cjs')
  3  | const foto = async (p, t, n) => { await p.waitForTimeout(700); const f = `${process.env.HU24_SALIDA}/${n}-${/iPhone/.test(t.project.name) ? 'iphone' : /Pixel/.test(t.project.name) ? 'pixel' : 'laptop'}.png`; await p.screenshot({ path: f }); await t.attach(n, { path: f, contentType: 'image/png' }) }
  4  | const nota = (t, n, x) => t.attach(n, { body: typeof x === 'string' ? x : JSON.stringify(x, null, 1), contentType: 'text/plain' })
  5  | const abrir = async (p, x) => { await p.goto('/login'); await p.getByLabel('Subdominio de la empresa').fill('qa-hu24-a'); await p.locator('#usuario').fill('admin.a'); await p.locator('input[type=password]').fill(sec.usuario); await p.getByRole('button', { name: 'Ingresar' }).click(); await p.waitForURL(u => !u.pathname.includes('login')); await p.goto(`/admin/capacitaciones/${x.c}/capsulas`); await p.getByRole('heading', { name: /^Cápsulas/ }).waitFor() }
  6  | const boton = p => p.getByRole('button', { name: 'Generar con IA' }), editar = async (p, n) => { await p.getByRole('button', { name: new RegExp(`Acciones de «Parte ${n}`) }).click(); await p.getByRole('menuitem', { name: 'Editar' }).click(); const d = p.getByRole('dialog'); await expect(d.getByLabel('Fin')).toBeVisible(); return d }
  7  | const generada = async (p, dur, ...t) => { const segs = Array.isArray(t.at(-1)) ? t.pop() : undefined; const x = await curso({ dur, segs }); await guion({ capsulas: t.slice(1).map((f, i) => capsula(i + 1, t[i], f)) }); await abrir(p, x); await boton(p).click(); await expect(p.getByText('Cápsulas generadas')).toBeVisible(); return x }
  8  | const guardar = d => d.getByRole('button', { name: /Guardar cambios|Desanclar y guardar/ }).click()
  9  | test.beforeAll(() => sql('update empresas set limite_creditos_ia=10000000'))
  10 | 
  11 | const bordes = (...b) => b.slice(1).map((f, i) => ({ inicioSeg: b[i], finSeg: f, texto: `Frase ${i + 1}.` }))
  12 | // Desde R2 los cortes deben caer en el borde de una frase (frases de 20 s): la cápsula 1 va de 0:00 a 4:40.
  13 | test('CP-620 · generar desde la pantalla muestra las cápsulas en orden', async ({ page }, t) => { const x = await curso({ dur: 720 }); await guion({ esperaMs: 1500 }); await abrir(page, x); await boton(page).click(); await expect(boton(page)).toBeDisabled(); await foto(page, t, 'cp620-generando'); await expect(page.getByText('Cápsulas generadas')).toBeVisible(); for (const n of [1, 2, 3]) await expect(page.getByRole('button', { name: new RegExp(`Mover «Parte ${n}`) })).toBeVisible(); await foto(page, t, 'cp620-generadas') })
  14 | test('CP-629 · mover el fin, guardar y recargar conserva el corte', async ({ page }, t) => { const x = await generada(page, 540, 0, 280, 540); const d = await editar(page, 2); await d.getByLabel('Fin').fill('8:20'); await guardar(d); await expect(page.getByText('Cápsula actualizada')).toBeVisible(); await page.reload(); await expect(page.getByText(/4:40 – 8:20/).first()).toBeVisible(); expect((await tramos(x.c))[1]).toEqual([280, 500]); await foto(page, t, 'cp629-guardado') })
  15 | test('CP-630 · los cortes inválidos se avisan junto al campo y no se guardan', async ({ page }, t) => { const x = await generada(page, 540, 0, 280, 540); const d = await editar(page, 1), fin = d.getByLabel('Fin'); for (const [val, m] of [['2:59', /al menos 3 minutos/], ['5:01', /más de 5 minutos/], ['0:00', /menor que el fin/], ['9:30', /El video dura 9:00/], ['abc', /formato m:ss/]]) { await fin.fill(val); await guardar(d); await expect(d.getByText(m).first()).toBeVisible(); await expect(fin).toBeFocused() } expect(await tramos(x.c)).toEqual([[0, 280], [280, 540]]) })
  16 | test('CP-631 · acortar la primera cápsula ajusta la vecina (DEF-111)', async ({ page }, t) => { const x = await generada(page, 540, 0, 280, 540); const d = await editar(page, 1); await d.getByLabel('Fin').fill('4:00'); await guardar(d); await expect(page.getByText('Cápsula actualizada')).toBeVisible(); await page.reload(); await expect(page.getByText(/4:00 – 9:00/).first()).toBeVisible(); await foto(page, t, 'cp631-vecina-ajustada'); expect(await tramos(x.c)).toEqual([[0, 240], [240, 540]]) })
  17 | test('CP-631 · si la vecina quedaría fuera de 3 a 5 min, se avisa y no se guarda', async ({ page }, t) => { const x = await generada(page, 540, 0, 280, 540); const d = await editar(page, 1); await d.getByLabel('Fin').fill('3:40'); await guardar(d); await expect(page.getByText(/cápsula siguiente/).first()).toBeVisible(); await foto(page, t, 'cp631-vecina-invalida'); expect(await tramos(x.c)).toEqual([[0, 280], [280, 540]]) })
  18 | test('CP-625 · un corte a mitad de frase se rechaza con un mensaje claro (DEF-114)', async ({ page }, t) => { const x = await generada(page, 540, 0, 280, 540); const d = await editar(page, 1); await d.getByLabel('Fin').fill('4:50'); await guardar(d); await expect(page.getByText(/frase de la transcripción/).first()).toBeVisible(); await foto(page, t, 'cp625-mitad-frase'); expect(await tramos(x.c)).toEqual([[0, 280], [280, 540]]) })
  19 | // Cápsulas como las que dejó la generación antes del arreglo: el corte quedó en 4:30, dentro de la frase 4:20–4:40.
  20 | const antigua = async p => { const x = await generada(p, 540, 0, 280, 540); await sql("update capsulas set contenido=jsonb_set(contenido,'{finSeg}','270') where capacitacion_id=$1 and orden=1", [x.c]); await sql("update capsulas set contenido=jsonb_set(contenido,'{inicioSeg}','270') where capacitacion_id=$1 and orden=2", [x.c]); await p.reload(); await p.getByRole('heading', { name: /^Cápsulas/ }).waitFor(); return x }
  21 | test('CP-625 · si la IA corta a mitad de frase, la pantalla no guarda cápsulas y pide reintentar (DEF-114)', async ({ page }, t) => { const x = await curso({ dur: 540 }), malo = { capsulas: [capsula(1, 0, 270), capsula(2, 270, 540)] }; await guion(malo, malo); await abrir(page, x); await boton(page).click(); await expect(page.getByText(/Vuelve a intentarlo/).first()).toBeVisible(); await foto(page, t, 'cp625-generar-rechazado'); expect(await capsulas(x.c)).toEqual([]) })
  22 | test('CP-625 · una cápsula generada antes del arreglo se puede editar en su otro borde (DEF-114)', async ({ page }, t) => { const x = await antigua(page); const d = await editar(page, 2); await d.getByLabel('Fin').fill('8:40'); await guardar(d); await page.waitForTimeout(1500); await foto(page, t, 'cp625-editar-otro-borde'); expect((await tramos(x.c))[1]).toEqual([270, 520]) })
> 23 | test('CP-625 · a una cápsula generada antes del arreglo se le puede cambiar solo el título (DEF-114)', async ({ page }, t) => { const x = await antigua(page); const d = await editar(page, 2); await d.locator('input').first().fill('Título nuevo'); await guardar(d); await page.waitForTimeout(1500); await foto(page, t, 'cp625-editar-titulo'); expect((await capsulas(x.c))[1].titulo).toBe('Título nuevo') })
     |                                                                                                                                                                                                                                                                                                                                                                                               ^ Error: expect(received).toBe(expected) // Object.is equality
  24 | test('CP-632 · si el corte deja fuera la pregunta, el editor no ofrece «Desanclar» y dice cómo seguir (DEF-194)', async ({ page }, t) => { const x = await generada(page, 480, 0, 240, 480); const antes = await preguntas(x.c), d = await editar(page, 1); await d.getByLabel('Fin').fill('3:00'); await guardar(d); const av = d.getByText(/debe conservar su pregunta de control/).first(); await expect(av).toBeVisible(); await av.scrollIntoViewIfNeeded(); await nota(t, 'mensaje', await av.innerText()); await foto(page, t, 'cp632-aviso'); await expect(d.getByRole('button', { name: /Desanclar/ })).toHaveCount(0); expect(await tramos(x.c)).toEqual([[0, 240], [240, 480]]); expect(await preguntas(x.c)).toEqual(antes) })
  25 | test('CP-632 · siguiendo el mensaje (ajustar el corte) la cápsula se guarda y conserva su pregunta (DEF-194)', async ({ page }, t) => { const x = await generada(page, 540, 0, 280, 540); const d = await editar(page, 1); await d.getByLabel('Fin').fill('4:00'); await guardar(d); await expect(page.getByText('Cápsula actualizada')).toBeVisible(); const c = await capsulas(x.c), q = await preguntas(x.c); expect(c.map(y => q.filter(z => z.capsula_id === y.id).length)).toEqual([1, 1]) })
  26 | test('CP-632 · el campo se llama «Resumen» y es obligatorio (DEF-113)', async ({ page }, t) => { const x = await generada(page, 540, 0, 280, 540); const d = await editar(page, 1); const rot = await d.locator('label').allInnerTexts(); await nota(t, 'rótulos', rot); expect(rot.some(y => /^Resumen/.test(y.trim()))).toBe(true); expect(rot.some(y => /opcional/i.test(y))).toBe(false); await d.locator('#capsula-descripcion').fill(''); await guardar(d); await expect(d.getByText(/Escribe un resumen/)).toBeVisible(); await foto(page, t, 'cp632-resumen'); expect((await capsulas(x.c))[0].descripcion).toBeTruthy() })
  27 | test('CP-633 · un corte de 5 minutos exactos con decimales se guarda (DEF-115)', async ({ page }, t) => { const x = await generada(page, 600, 0, 300, 600, bordes(0, 64.1, 300, 364.1, 600)); const d = await editar(page, 1); await d.getByLabel('Inicio').fill('1:04.1'); await d.getByLabel('Fin').fill('6:04.1'); await guardar(d); await expect(page.getByText('Cápsula actualizada')).toBeVisible(); await foto(page, t, 'cp633-decimales'); expect((await tramos(x.c)).map(y => y.map(v => +v.toFixed(3)))).toEqual([[64.1, 364.1], [364.1, 600]]) })
  28 | test('CP-624 · un video de 5:30 explica por qué no se puede dividir', async ({ page }, t) => { await abrir(page, await curso({ dur: 330 })); await boton(page).click(); await expect(page.getByText(/no permite dividirlo completamente/)).toBeVisible(); await foto(page, t, 'cp624-no-divisible') })
  29 | test('CP-635 · sin créditos, la pantalla dice que faltan créditos (DEF-116)', async ({ page }, t) => { await sql('update empresas set limite_creditos_ia=0 where id=$1', [id(1, 1)]); try { await abrir(page, await curso()); const r = page.waitForResponse(y => y.url().includes('generar-desde')); await boton(page).click(); await nota(t, 'respuesta de la API', await (await r).text()); await expect(page.getByText(/créditos de IA/).first()).toBeVisible(); await foto(page, t, 'cp635-sin-creditos'); await expect(page.getByText('El recorrido cambió')).toHaveCount(0) } finally { await sql('update empresas set limite_creditos_ia=10000000 where id=$1', [id(1, 1)]) } })
  30 | test('CP-635 · si la IA falla, el mensaje dice qué hacer y se puede reintentar', async ({ page }, t) => { const x = await curso(); await guion({ texto: 'x' }, { texto: 'x' }); await abrir(page, x); await boton(page).click(); await expect(page.getByText(/Vuelve a intentarlo/).first()).toBeVisible(); await foto(page, t, 'cp635-fallo-ia'); await expect(boton(page)).toBeEnabled(); await boton(page).click(); await expect(page.getByText('Cápsulas generadas')).toBeVisible() })
  31 | for (const [estado, motivo, m, n] of [['PROCESANDO', null, /transcripción está en proceso/, 'procesando'], ['ERROR', 'El audio no tiene voz.', /La transcripción falló: El audio no tiene voz/, 'error'], ['NO_APLICA', null, /No hay una transcripción disponible/, 'sin']])
  32 |   test(`CP-635 · sin transcripción (${estado}), la pantalla dice su estado real (DEF-117)`, async ({ page }, t) => { const x = await curso({ segs: null }); await sql('update materiales_capacitacion set transcripcion_estado=$2::"EstadoTranscripcion", transcripcion_motivo=$3 where id=$1', [x.m, estado, motivo]); await abrir(page, x); await expect(page.getByText(m)).toBeVisible(); await expect(page.getByText(/Envía primero la transcripción/)).toHaveCount(0); await foto(page, t, `cp635-transcripcion-${n}`) })
  33 | test('CP-635 · el editor se usa con teclado y no se desborda', async ({ page }, t) => { await generada(page, 540, 0, 280, 540); const o = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth); expect(await o()).toBeLessThanOrEqual(0); const d = await editar(page, 2); expect(await o()).toBeLessThanOrEqual(0); await d.getByLabel('Fin').focus(); await page.keyboard.press('Control+A'); await page.keyboard.type('8:20'); await page.keyboard.press('Enter'); await expect(page.getByText('Cápsula actualizada')).toBeVisible(); await expect(page.getByText(/4:40 – 8:20/).first()).toBeVisible() })
  34 | test('CP-635 · la duración del editor se muestra en m:ss y no contradice el error (DEF-118)', async ({ page }, t) => { await generada(page, 540, 0, 280, 540); const d = await editar(page, 1); await d.getByLabel('Fin').fill('2:45'); await guardar(d); await expect(d.getByText(/al menos 3 minutos/)).toBeVisible(); const x = await d.getByText(/Duración:/).innerText(); await nota(t, 'duración mostrada para 2:45', x); await d.getByText(/Duración:/).scrollIntoViewIfNeeded(); await foto(page, t, 'cp635-duracion'); expect(x).toMatch(/2:45/) })
  35 | // U10: contraste WCAG AA del texto visible y habilitado.
  36 | const medir = (p, sel) => p.evaluate(s => {
  37 |   const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  38 |   const rgba = c => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255] }
  39 |   const L = c => { const [r, g, b] = c.map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b }
  40 |   const out = []
  41 |   for (const e of document.querySelectorAll(s + ' *')) {
  42 |     const t = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(' ').trim()
  43 |     if (!t || !e.getClientRects().length || e.closest('[disabled],[aria-disabled=true]')) continue
  44 |     const pila = []; for (let x = e; x; x = x.parentElement) { const b = rgba(getComputedStyle(x).backgroundColor); pila.push(b); if (b[3] === 1) break }
  45 |     let f = [255, 255, 255]; for (const b of pila.reverse()) f = f.map((v, i) => b[i] * b[3] + v * (1 - b[3]))
  46 |     const c = rgba(getComputedStyle(e).color), fg = f.map((v, i) => c[i] * c[3] + v * (1 - c[3])), a = L(fg), z = L(f)
  47 |     const px = parseFloat(getComputedStyle(e).fontSize), r = (Math.max(a, z) + .05) / (Math.min(a, z) + .05)
  48 |     if (r < (px >= 24 ? 3 : 4.5)) out.push(`${r.toFixed(2)} · ${t.slice(0, 50)}`)
  49 |   }
  50 |   return out
  51 | }, sel)
  52 | test('CP-635 · contraste del recorrido y del editor', async ({ page }, t) => { await generada(page, 540, 0, 280, 540); await page.waitForTimeout(700); const a = await medir(page, 'main'); const d = await editar(page, 1); await d.getByLabel('Fin').fill('2:45'); await guardar(d); await foto(page, t, 'cp635-contraste'); const b = await medir(page, '[role=dialog]'); await nota(t, 'textos bajo AA', { recorrido: a, editor: b }); expect([...a, ...b]).toEqual([]) })
  53 | 
  54 | // CP-1017 · el trabajador después de mover un corte. La pregunta de la cápsula 1 está en q1; el corte pasa de 4:40 a 4:00 desde el editor.
  55 | const recorrido = async (page, t, q1, etiqueta) => {
  56 |   const x = await curso({ dur: 540 }), cs = [capsula(1, 0, 280), capsula(2, 280, 540)]; cs.forEach((c, i) => { c.questions = [{ ...c.questions[0], videoSecond: [q1, 480][i] }] })
  57 |   await guion({ capsulas: cs }); await abrir(page, x); await boton(page).click(); await expect(page.getByText('Cápsulas generadas')).toBeVisible()
  58 |   const d = await editar(page, 2); await d.getByLabel('Inicio').fill('4:00'); await guardar(d); await expect(page.getByText('Cápsula actualizada')).toBeVisible(); await foto(page, t, `cp1017-${etiqueta}-editor`)
  59 |   expect(await publicarCurso(await sesion('admin.a'), x.c)).toBe('PUBLISHED'); const c1 = (await capsulas(x.c))[0]; await visto(x.c, c1.id, 234)
  60 |   await page.context().clearCookies(); await page.goto('/login'); await page.getByLabel('Subdominio de la empresa').fill('qa-hu24-a'); await page.locator('#usuario').fill('trab.a'); await page.locator('input[type=password]').fill(sec.usuario); await page.getByRole('button', { name: 'Ingresar' }).click(); await page.waitForURL(u => !u.pathname.includes('login'))
  61 |   await page.goto(`/trabajador/capacitaciones/${x.c}`); await page.getByRole('button', { name: /^(Empezar|Comenzar|Continuar|Iniciar|Abrir|Ver)/ }).first().click(); const v = page.locator('video'); await expect(v).toBeVisible({ timeout: 15000 }); await page.waitForFunction(() => document.querySelector('video')?.readyState >= 2, null, { timeout: 15000 }); return { x, c1, v }
  62 | }
  63 | test('CP-1017 · con la pregunta en 4:20 y el corte movido a 4:00, el trabajador termina la cápsula 1', async ({ page }, t) => { test.setTimeout(90000); const { x, c1, v } = await recorrido(page, t, 260, 'fuera'); await v.evaluate(e => { e.muted = true; return e.play() }); await page.waitForTimeout(12000); await foto(page, t, 'cp1017-fuera-trabajador'); await nota(t, 'segundo del video', await v.evaluate(e => ({ segundo: e.currentTime, pausado: e.paused }))); const [f] = await sql('select segundo_maximo, completada_en is not null completa from avances_capsula where capsula_id=$1', [c1.id]); await nota(t, 'avance guardado', f); expect(f.completa).toBe(true) })
  64 | test('CP-1017 · control: con la pregunta dentro (3:55), responde y termina la cápsula 1', async ({ page }, t) => { test.setTimeout(90000); const { c1, v } = await recorrido(page, t, 236, 'dentro'); await v.evaluate(e => { e.muted = true; return e.play() }); const r = page.getByRole('button', { name: 'Responder' }); await expect(r).toBeVisible({ timeout: 15000 }); const q = (await sql('select opciones from preguntas where capsula_id=$1', [c1.id]))[0]; await page.getByText(q.opciones.find(o => o.correcta).texto, { exact: true }).click(); await r.click(); await page.getByRole('button', { name: /Continuar/ }).last().click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(9000); await foto(page, t, 'cp1017-dentro-trabajador'); const [f] = await sql('select segundo_maximo, completada_en is not null completa from avances_capsula where capsula_id=$1', [c1.id]); await nota(t, 'avance guardado', f); expect(f.completa).toBe(true) })
  65 | 
```