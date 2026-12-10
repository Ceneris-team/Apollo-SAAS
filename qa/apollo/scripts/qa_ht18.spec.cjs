// QA HT-18 (APO-399) · CP-375 a CP-386 y CP-388. CP-387 (flujo real) se prueba aparte.
const { test, expect } = require(process.env.PW_TEST);
const path = require('path');
const fs = require('fs');
const SALIDA = process.env.HT18_SALIDA;
const URL_PRACTICA = 'http://localhost:5173/dev/ht-18';
const AXE = path.resolve(__dirname, '../../../node_modules/.pnpm/axe-core@4.14.1/node_modules/axe-core/axe.min.js');

const T = ['Pasillo libre de obstáculos', 'Salida de emergencia bloqueada', 'Zona de trabajo señalizada', 'Piso mojado sin aviso'];
const COL = ['Condición segura', 'Condición de riesgo', 'Condición segura', 'Condición de riesgo'];
const PASOS = ['Detener la tarea de forma segura', 'Alejarse del área de riesgo', 'Reportar el riesgo al supervisor'];
const PARES = [['Protección de la cabeza', 'Casco de seguridad'], ['Protección ocular', 'Gafas de seguridad'], ['Protección auditiva', 'Protectores auditivos']];

test.beforeEach(async ({ page }) => {
  // El fixture apunta a example.org: se corta para no salir a internet (prueba además la imagen rota).
  await page.route(/example\.org/, (r) => r.abort());
  await page.goto(URL_PRACTICA);
  await expect(page.getByRole('heading', { name: 'Clasificación', exact: true })).toBeVisible();
});

const zona = (page, n) => page.getByRole('region', { name: n });
const boton = (z, n) => z.getByRole('button', { name: n, exact: true });
const asa = (z, n) => boton(z, `Arrastrar ${n}`);
const enColumna = (z, c) => z.getByRole('list', { name: `Tarjetas en ${c}` }).getByRole('listitem');
const ordenActual = (z) => z.getByRole('list', { name: 'Pasos' }).locator('button.ht18-seleccionar').allInnerTexts();
const pareja = (z, p) => z.getByRole('list', { name: 'Piezas' }).getByRole('listitem').filter({ hasText: p }).locator('p');
const foto = (page, n) => page.screenshot({ path: `${SALIDA}/${n}_${test.info().project.name}.png`, fullPage: true });
const centro = async (l) => {
  const b = await l.boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const alCentro = (l) => l.evaluate((e) => e.scrollIntoView({ block: 'center' }));

async function arrastreTactil(page, origen, destino) {
  await alCentro(origen);
  const cdp = await page.context().newCDPSession(page);
  const a = await centro(origen);
  const b = await centro(destino);
  const toque = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
  await toque('touchStart', a);
  await page.waitForTimeout(250);
  for (let i = 1; i <= 12; i++) {
    await toque('touchMove', { x: a.x + ((b.x - a.x) * i) / 12, y: a.y + ((b.y - a.y) * i) / 12 });
    await page.waitForTimeout(25);
  }
  await toque('touchEnd');
  await page.waitForTimeout(300);
}
async function arrastreMouse(page, origen, destino) {
  await alCentro(origen);
  const a = await centro(origen);
  const b = await centro(destino);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 15 });
  await page.mouse.up();
  await page.waitForTimeout(300);
}
async function tabHasta(page, objetivo) {
  for (const tecla of ['Tab', 'Shift+Tab']) {
    for (let i = 0; i < 60; i++) {
      if (await objetivo.evaluate((e) => e === document.activeElement)) return;
      await page.keyboard.press(tecla);
    }
  }
  throw new Error(`No se llegó con Tab a ${await objetivo.getAttribute('aria-label')}`);
}
async function colocarTeclado(page, z, p, d) {
  await tabHasta(page, boton(z, p));
  await page.keyboard.press('Space');
  await tabHasta(page, boton(z, d));
  await page.keyboard.press('Enter');
}

test('CP-375 tocar la tarjeta y luego la columna la mueve @tactil', async ({ page }) => {
  const z = zona(page, 'Clasificación');
  for (let i = 0; i < T.length; i++) {
    await boton(z, T[i]).tap();
    await expect(boton(z, T[i])).toHaveAttribute('aria-pressed', 'true');
    await boton(z, COL[i]).tap();
    await expect(enColumna(z, COL[i]).filter({ hasText: T[i] })).toHaveCount(1);
  }
  await foto(page, 'CP-375_clasificacion_toque');
});

test('CP-376 tocar y colocar en Orden y Emparejar @tactil', async ({ page }) => {
  const o = zona(page, 'Orden');
  for (let i = 0; i < PASOS.length; i++) {
    await boton(o, PASOS[i]).tap();
    await boton(o, `Posición ${i + 1}`).tap();
  }
  expect(await ordenActual(o)).toEqual(PASOS);
  const e = zona(page, 'Emparejar');
  for (const [p, d] of PARES) {
    await boton(e, p).tap();
    await boton(e, d).tap();
    await expect(pareja(e, p)).toHaveText(`Pareja: ${d}`);
  }
  // Ocupar un destino ya usado libera la pieza anterior.
  await boton(e, PARES[1][0]).tap();
  await boton(e, PARES[0][1]).tap();
  await expect(pareja(e, PARES[1][0])).toHaveText(`Pareja: ${PARES[0][1]}`);
  await expect(pareja(e, PARES[0][0])).toHaveText('Sin emparejar');
  await foto(page, 'CP-376_orden_emparejar_toque');
});

test('CP-377 arrastre táctil por el asa en los 3 juegos @tactil', async ({ page }) => {
  const z = zona(page, 'Clasificación');
  await arrastreTactil(page, asa(z, T[0]), boton(z, COL[0]));
  await expect(enColumna(z, COL[0]).filter({ hasText: T[0] })).toHaveCount(1);
  const o = zona(page, 'Orden');
  await arrastreTactil(page, asa(o, PASOS[0]), boton(o, 'Posición 1'));
  expect((await ordenActual(o))[0]).toBe(PASOS[0]);
  const e = zona(page, 'Emparejar');
  await arrastreTactil(page, asa(e, PARES[1][0]), boton(e, PARES[1][1]));
  await expect(pareja(e, PARES[1][0])).toHaveText(`Pareja: ${PARES[1][1]}`);
  await foto(page, 'CP-377_arrastre_tactil');
});

test('CP-377b desplazar la página desde la tarjeta no mueve la pieza @tactil', async ({ page }) => {
  const z = zona(page, 'Clasificación');
  const antes = await page.evaluate(() => scrollY);
  const a = await centro(boton(z, T[3]));
  const cdp = await page.context().newCDPSession(page);
  const toque = (type, y) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y === null ? [] : [{ x: a.x, y }] });
  await toque('touchStart', a.y);
  for (let i = 1; i <= 10; i++) {
    await toque('touchMove', a.y - i * 25);
    await page.waitForTimeout(16);
  }
  await toque('touchEnd', null);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(antes);
  await expect(z.getByText('Sin clasificar')).toHaveCount(4);
});

test('CP-385 ancho de celular: sin desborde y controles de 44 px @tactil', async ({ page }) => {
  const [total, visible] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(total).toBeLessThanOrEqual(visible);
  const chicos = await page.locator('.ht18-control').evaluateAll(
    (els) => els.map((e) => e.getBoundingClientRect()).filter((r) => r.width < 43.9 || r.height < 43.9).length,
  );
  expect(chicos).toBe(0);
  await foto(page, 'CP-385_celular');
});

test('CP-379 mouse: arrastrar y clic-clic en los 3 juegos', async ({ page }) => {
  const z = zona(page, 'Clasificación');
  for (let i = 0; i < 4; i++) {
    if (i < 2) await arrastreMouse(page, asa(z, T[i]), boton(z, COL[i]));
    else {
      await boton(z, T[i]).click();
      await boton(z, COL[i]).click();
    }
    await expect(enColumna(z, COL[i]).filter({ hasText: T[i] })).toHaveCount(1);
  }
  const o = zona(page, 'Orden');
  await arrastreMouse(page, asa(o, PASOS[0]), boton(o, 'Posición 1'));
  await boton(o, PASOS[1]).click();
  await boton(o, 'Posición 2').click();
  expect(await ordenActual(o)).toEqual(PASOS);
  const e = zona(page, 'Emparejar');
  await arrastreMouse(page, asa(e, PARES[0][0]), boton(e, PARES[0][1]));
  for (const [p, d] of PARES.slice(1)) {
    await boton(e, p).click();
    await boton(e, d).click();
  }
  for (const [p, d] of PARES) await expect(pareja(e, p)).toHaveText(`Pareja: ${d}`);
  await foto(page, 'CP-379_mouse');
});

test('CP-380 completar los 3 juegos solo con teclado (Tab, Espacio, Intro)', async ({ page }) => {
  const z = zona(page, 'Clasificación');
  for (let i = 0; i < T.length; i++) await colocarTeclado(page, z, T[i], COL[i]);
  for (let i = 0; i < T.length; i++) await expect(enColumna(z, COL[i]).filter({ hasText: T[i] })).toHaveCount(1);
  const o = zona(page, 'Orden');
  for (let i = 0; i < PASOS.length; i++) await colocarTeclado(page, o, PASOS[i], `Posición ${i + 1}`);
  expect(await ordenActual(o)).toEqual(PASOS);
  const e = zona(page, 'Emparejar');
  for (const [p, d] of PARES) await colocarTeclado(page, e, p, d);
  for (const [p, d] of PARES) await expect(pareja(e, p)).toHaveText(`Pareja: ${d}`);
  await foto(page, 'CP-380_teclado_completo');
});

test('CP-381 asa con teclado: flechas, soltar y cancelar', async ({ page }) => {
  const z = zona(page, 'Clasificación');
  await tabHasta(page, asa(z, T[1]));
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(150);
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(200);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  await expect(enColumna(z, COL[1]).filter({ hasText: T[1] })).toHaveCount(1);
  await expect(asa(z, T[1])).toBeFocused();
  for (const tecla of ['Escape', 'Tab']) {
    await tabHasta(page, asa(z, T[0]));
    await page.keyboard.press('Enter');
    await page.waitForTimeout(150);
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(150);
    await page.keyboard.press(tecla);
    await page.waitForTimeout(300);
    await expect(z.getByText('Sin clasificar')).toHaveCount(3);
  }
});

test('CP-382 casos borde: cancelar, destino sin pieza, soltar fuera y recargar', async ({ page }) => {
  const z = zona(page, 'Clasificación');
  await boton(z, COL[0]).click({ force: true });
  await expect(z.getByText('Sin clasificar')).toHaveCount(4);
  await boton(z, T[0]).click();
  await boton(z, T[0]).click();
  await expect(boton(z, T[0])).toHaveAttribute('aria-pressed', 'false');
  await boton(z, T[0]).click();
  await boton(z, T[1]).click();
  await expect(boton(z, T[0])).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Escape');
  await expect(boton(z, T[1])).toHaveAttribute('aria-pressed', 'false');
  await expect(z.getByRole('status').first()).toHaveText('Selección cancelada.');
  await arrastreMouse(page, asa(z, T[0]), page.getByRole('heading', { level: 1 }));
  await expect(z.getByText('Sin clasificar')).toHaveCount(4);
  await expect(zona(page, 'Emparejar').getByText('Casco de seguridad').first()).toBeVisible();
  await boton(z, T[0]).click();
  await boton(z, COL[0]).click();
  await page.reload();
  await expect(zona(page, 'Clasificación').getByText('Sin clasificar')).toHaveCount(4);
});

test('CP-383 foco visible, anuncios en español y modo oscuro', async ({ page }) => {
  const z = zona(page, 'Clasificación');
  await tabHasta(page, boton(z, T[0]));
  const contorno = await boton(z, T[0]).evaluate((e) => `${getComputedStyle(e).outlineStyle} ${getComputedStyle(e).outlineWidth}`);
  expect(contorno).toBe('solid 2px');
  await page.keyboard.press('Space');
  await expect(z.getByRole('status').first()).toHaveText(`${T[0]} seleccionada.`);
  await foto(page, 'CP-383_foco_claro');
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await foto(page, 'CP-383_foco_oscuro');
});

test('CP-384 axe sin violaciones serias ni críticas', async ({ page }) => {
  await page.addScriptTag({ path: AXE });
  const r = await page.evaluate(async () =>
    (await window.axe.run(document)).violations.map((v) => ({
      id: v.id, impacto: v.impact, nodos: v.nodes.length, ayuda: v.help, ejemplo: v.nodes[0]?.html.slice(0, 160),
    })),
  );
  fs.writeFileSync(`${SALIDA}/CP-384_axe.json`, JSON.stringify(r, null, 2));
  expect(r.filter((v) => ['serious', 'critical'].includes(v.impacto))).toEqual([]);
});

test('CP-386 verdadero/falso y escenario se pueden jugar', async ({ page }) => {
  await foto(page, 'CP-386_juegos_presentes');
  await expect.soft(page.getByText('Las salidas de emergencia deben estar libres.')).toBeVisible();
  await expect.soft(page.getByText('Encuentras una salida de emergencia bloqueada por cajas.')).toBeVisible();
});

test('CP-388 completar con teclado deja todo colocado sin perder el foco', async ({ page }) => {
  const e = zona(page, 'Emparejar');
  for (const [p, d] of PARES) await colocarTeclado(page, e, p, d);
  await expect(e.getByText('Sin emparejar')).toHaveCount(0);
  await expect(boton(e, PARES[2][1])).toBeFocused();
  await foto(page, 'CP-388_emparejar_completo');
});
