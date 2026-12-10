// QA HT-15 (APO-384) · CP-370 y CP-371. Requiere el cliente en desarrollo (:5173).
// El contenido inválido se simula interceptando el JSON de práctica; no se toca el código.
const { test, expect } = require(process.env.PW_TEST);
const examen = require('../../../apps/worker/fixtures/examen-seguridad.json');
const URL_PRACTICA = 'http://localhost:5173/dev/ht-18';
const SALIDA = process.env.HT15_SALIDA;
const titulo = (page, nombre) => page.getByRole('heading', { name: nombre, exact: true });

test('CP-370 el contenido válido se renderiza como juegos', async ({ page }) => {
  await page.goto(URL_PRACTICA);
  for (const nombre of ['Clasificación', 'Orden', 'Emparejar']) await expect(titulo(page, nombre)).toBeVisible();
  await page.screenshot({ path: `${SALIDA}/CP-370_juegos_validos.png`, fullPage: true });
});

test('CP-372 los 5 juegos válidos del examen se renderizan', async ({ page }) => {
  await page.goto(URL_PRACTICA);
  await expect(titulo(page, 'Clasificación')).toBeVisible();
  const tipos = examen.bloques.map((b) => b.juego.tipo);
  const visibles = (await page.locator('main').getByRole('heading').count()) - 1; // sin el h1 del examen
  await page.screenshot({ path: `${SALIDA}/CP-372_cinco_juegos.png`, fullPage: true });
  console.log(`Tipos en el examen: ${tipos.join(', ')} · bloques dibujados: ${visibles}`);
  expect(visibles, 'Verdadero/falso y escenario no se dibujan').toBe(tipos.length);
});

const casos = {
  'columna inexistente': (e) => { e.bloques.find((b) => b.juego.tipo === 'clasificacion').juego.tarjetas[0].columnaId = 'no-existe'; },
  'posición repetida': (e) => { const p = e.bloques.find((b) => b.juego.tipo === 'orden').juego.pasos; p[1].posicion = p[0].posicion; },
};
for (const [nombre, mutar] of Object.entries(casos)) {
  test(`CP-371 contenido inválido (${nombre}) no se renderiza`, async ({ page }) => {
    const datos = structuredClone(examen);
    mutar(datos);
    let interceptado = 0;
    await page.route(/examen-seguridad\.json/, (route) => {
      interceptado++;
      return route.fulfill({
        contentType: 'application/javascript',
        body: `export default ${JSON.stringify(datos)}`,
      });
    });
    await page.goto(URL_PRACTICA);
    await expect(page.getByRole('alert').or(page.locator('body'))).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(interceptado).toBeGreaterThan(0);
    await expect(titulo(page, 'Clasificación')).toHaveCount(0);
    await expect(page.locator('body')).not.toBeEmpty();
    await expect(page.getByRole('button').or(page.getByRole('alert')).first()).toBeVisible();
    await page.screenshot({ path: `${SALIDA}/CP-371_${nombre.replaceAll(' ', '_')}.png`, fullPage: true });
  });
}
