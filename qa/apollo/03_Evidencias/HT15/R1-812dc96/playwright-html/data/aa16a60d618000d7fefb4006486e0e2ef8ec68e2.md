# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: qa_ht15.spec.cjs >> CP-372 los 5 juegos válidos del examen se renderizan
- Location: qa\apollo\scripts\qa_ht15.spec.cjs:15:1

# Error details

```
Error: Verdadero/falso y escenario no se dibujan

expect(received).toBe(expected) // Object.is equality

Expected: 5
Received: 3
```

# Page snapshot

```yaml
- generic [ref=e2]:
  - main [ref=e3]:
    - heading "Inducción de seguridad en el trabajo" [level=1] [ref=e4]
    - region [ref=e5]:
      - generic [ref=e6]:
        - heading "Clasificación" [level=2] [ref=e7]
        - paragraph [ref=e8]: Selecciona una pieza y elige un destino. Escape cancela la selección.
      - status [ref=e9]
      - generic [ref=e10]:
        - list "Tarjetas" [ref=e11]:
          - listitem [ref=e12]:
            - generic [ref=e13]:
              - button "Pasillo libre de obstáculos" [ref=e14] [cursor=pointer]
              - button "Arrastrar Pasillo libre de obstáculos" [ref=e15]
            - paragraph [ref=e23]: Sin clasificar
          - listitem [ref=e24]:
            - generic [ref=e25]:
              - button "Salida de emergencia bloqueada" [ref=e26] [cursor=pointer]
              - button "Arrastrar Salida de emergencia bloqueada" [ref=e27]
            - paragraph [ref=e35]: Sin clasificar
          - listitem [ref=e36]:
            - generic [ref=e37]:
              - button "Zona de trabajo señalizada" [ref=e38] [cursor=pointer]
              - button "Arrastrar Zona de trabajo señalizada" [ref=e39]
            - paragraph [ref=e47]: Sin clasificar
          - listitem [ref=e48]:
            - generic [ref=e49]:
              - button "Piso mojado sin aviso" [ref=e50] [cursor=pointer]
              - button "Arrastrar Piso mojado sin aviso" [ref=e51]
            - paragraph [ref=e59]: Sin clasificar
        - list "Columnas" [ref=e60]:
          - listitem [ref=e61]:
            - button "Condición segura" [disabled] [ref=e62]
            - list "Tarjetas en Condición segura"
          - listitem [ref=e63]:
            - button "Condición de riesgo" [disabled] [ref=e64]
            - list "Tarjetas en Condición de riesgo"
    - status [ref=e65]
    - region [ref=e66]:
      - generic [ref=e67]:
        - heading "Orden" [level=2] [ref=e68]
        - paragraph [ref=e69]: Selecciona una pieza y elige un destino. Escape cancela la selección.
      - status [ref=e70]
      - list "Pasos" [ref=e71]:
        - listitem [ref=e72]:
          - generic [ref=e73]:
            - button "Reportar el riesgo al supervisor" [ref=e74] [cursor=pointer]
            - button "Arrastrar Reportar el riesgo al supervisor" [ref=e75]
          - button "Posición 1" [disabled] [ref=e83]
        - listitem [ref=e84]:
          - generic [ref=e85]:
            - button "Detener la tarea de forma segura" [ref=e86] [cursor=pointer]
            - button "Arrastrar Detener la tarea de forma segura" [ref=e87]
          - button "Posición 2" [disabled] [ref=e95]
        - listitem [ref=e96]:
          - generic [ref=e97]:
            - button "Alejarse del área de riesgo" [ref=e98] [cursor=pointer]
            - button "Arrastrar Alejarse del área de riesgo" [ref=e99]
          - button "Posición 3" [disabled] [ref=e107]
    - status [ref=e108]
    - region [ref=e109]:
      - generic [ref=e110]:
        - heading "Emparejar" [level=2] [ref=e111]
        - paragraph [ref=e112]: Selecciona una pieza y elige un destino. Escape cancela la selección.
      - status [ref=e113]
      - generic [ref=e114]:
        - list "Piezas" [ref=e115]:
          - listitem [ref=e116]:
            - generic [ref=e117]:
              - button "Protección de la cabeza" [ref=e118] [cursor=pointer]
              - button "Arrastrar Protección de la cabeza" [ref=e119]
            - paragraph [ref=e127]: Sin emparejar
          - listitem [ref=e128]:
            - generic [ref=e129]:
              - button "Protección ocular" [ref=e130] [cursor=pointer]
              - button "Arrastrar Protección ocular" [ref=e131]
            - paragraph [ref=e139]: Sin emparejar
          - listitem [ref=e140]:
            - generic [ref=e141]:
              - button "Protección auditiva" [ref=e142] [cursor=pointer]
              - button "Arrastrar Protección auditiva" [ref=e143]
            - paragraph [ref=e151]: Sin emparejar
        - list "Opciones" [ref=e152]:
          - listitem [ref=e153]:
            - button "Gafas de seguridad" [disabled] [ref=e154]
          - listitem [ref=e155]:
            - button "Protectores auditivos" [disabled] [ref=e156]
          - listitem [ref=e157]:
            - button "Casco de seguridad" [disabled] [ref=e158]
    - status [ref=e160]
  - region "Notifications alt+T"
```

# Test source

```ts
  1  | // QA HT-15 (APO-384) · CP-370 y CP-371. Requiere el cliente en desarrollo (:5173).
  2  | // El contenido inválido se simula interceptando el JSON de práctica; no se toca el código.
  3  | const { test, expect } = require(process.env.PW_TEST);
  4  | const examen = require('../../../apps/worker/fixtures/examen-seguridad.json');
  5  | const URL_PRACTICA = 'http://localhost:5173/dev/ht-18';
  6  | const SALIDA = process.env.HT15_SALIDA;
  7  | const titulo = (page, nombre) => page.getByRole('heading', { name: nombre, exact: true });
  8  | 
  9  | test('CP-370 el contenido válido se renderiza como juegos', async ({ page }) => {
  10 |   await page.goto(URL_PRACTICA);
  11 |   for (const nombre of ['Clasificación', 'Orden', 'Emparejar']) await expect(titulo(page, nombre)).toBeVisible();
  12 |   await page.screenshot({ path: `${SALIDA}/CP-370_juegos_validos.png`, fullPage: true });
  13 | });
  14 | 
  15 | test('CP-372 los 5 juegos válidos del examen se renderizan', async ({ page }) => {
  16 |   await page.goto(URL_PRACTICA);
  17 |   await expect(titulo(page, 'Clasificación')).toBeVisible();
  18 |   const tipos = examen.bloques.map((b) => b.juego.tipo);
  19 |   const visibles = (await page.locator('main').getByRole('heading').count()) - 1; // sin el h1 del examen
  20 |   await page.screenshot({ path: `${SALIDA}/CP-372_cinco_juegos.png`, fullPage: true });
  21 |   console.log(`Tipos en el examen: ${tipos.join(', ')} · bloques dibujados: ${visibles}`);
> 22 |   expect(visibles, 'Verdadero/falso y escenario no se dibujan').toBe(tipos.length);
     |                                                                 ^ Error: Verdadero/falso y escenario no se dibujan
  23 | });
  24 | 
  25 | const casos = {
  26 |   'columna inexistente': (e) => { e.bloques.find((b) => b.juego.tipo === 'clasificacion').juego.tarjetas[0].columnaId = 'no-existe'; },
  27 |   'posición repetida': (e) => { const p = e.bloques.find((b) => b.juego.tipo === 'orden').juego.pasos; p[1].posicion = p[0].posicion; },
  28 | };
  29 | for (const [nombre, mutar] of Object.entries(casos)) {
  30 |   test(`CP-371 contenido inválido (${nombre}) no se renderiza`, async ({ page }) => {
  31 |     const datos = structuredClone(examen);
  32 |     mutar(datos);
  33 |     let interceptado = 0;
  34 |     await page.route(/examen-seguridad\.json/, (route) => {
  35 |       interceptado++;
  36 |       return route.fulfill({
  37 |         contentType: 'application/javascript',
  38 |         body: `export default ${JSON.stringify(datos)}`,
  39 |       });
  40 |     });
  41 |     await page.goto(URL_PRACTICA);
  42 |     await expect(page.getByRole('alert').or(page.locator('body'))).toBeVisible();
  43 |     await page.waitForLoadState('networkidle');
  44 |     expect(interceptado).toBeGreaterThan(0);
  45 |     await expect(titulo(page, 'Clasificación')).toHaveCount(0);
  46 |     await expect(page.locator('body')).not.toBeEmpty();
  47 |     await expect(page.getByRole('button').or(page.getByRole('alert')).first()).toBeVisible();
  48 |     await page.screenshot({ path: `${SALIDA}/CP-371_${nombre.replaceAll(' ', '_')}.png`, fullPage: true });
  49 |   });
  50 | }
  51 | 
```