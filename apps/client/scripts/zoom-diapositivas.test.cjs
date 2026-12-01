// Ejecutar con: node --test scripts/zoom-diapositivas.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const fuente = fs.readFileSync(path.join(__dirname, '../src/features/diapositivas/zoom.ts'), 'utf8');
const codigo = ts.transpileModule(fuente, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const z = {};
new Function('exports', codigo)(z);

const escenario = { ancho: 1000, alto: 600 };
const base = z.ajustar(escenario, { ancho: 2560, alto: 1440 });

test('ajusta una diapositiva 16:9 al escenario sin deformarla', () => {
  assert.equal(Math.round(base.ancho), 1000);
  assert.equal(Math.round(base.alto), 563);
});

test('el punto bajo el dedo queda quieto al ampliar', () => {
  const punto = { x: 200, y: -100 };
  const v = z.zoomEn(z.VISTA_INICIAL, 2, punto, escenario, base);
  // Punto de la diapositiva bajo el dedo antes y después: (q - t) / s
  assert.ok(Math.abs((punto.x - 0) / 1 - (punto.x - v.x) / v.escala) < 1e-9);
  assert.ok(Math.abs((punto.y - 0) / 1 - (punto.y - v.y) / v.escala) < 1e-9);
});

test('no deja franjas vacías al desplazar ni sale del rango de zoom', () => {
  const v = z.acotar({ escala: 2, x: 5000, y: -5000 }, escenario, base);
  assert.equal(v.x, (base.ancho * 2 - escenario.ancho) / 2);
  assert.equal(v.y, -(base.alto * 2 - escenario.alto) / 2);
  assert.equal(z.acotar({ escala: 0.2, x: 50, y: 50 }, escenario, base).escala, 1);
  assert.equal(z.zoomEn(z.VISTA_INICIAL, 99, { x: 0, y: 0 }, escenario, base).escala, z.ZOOM_MAX);
  // Sin zoom la diapositiva siempre queda centrada.
  assert.deepEqual(z.acotar({ escala: 1, x: 300, y: 80 }, escenario, base), { escala: 1, x: 0, y: 0 });
});

test('doble toque alterna entre ampliar y ver completa', () => {
  const ampliada = z.alternarZoom(z.VISTA_INICIAL, { x: 0, y: 0 }, escenario, base);
  assert.equal(ampliada.escala, z.ZOOM_DOBLE_TOQUE);
  assert.deepEqual(z.alternarZoom(ampliada, { x: 0, y: 0 }, escenario, base), z.VISTA_INICIAL);
});

test('elige la imagen más liviana que se ve nítida', () => {
  assert.equal(z.elegirAncho(360, 2, 1), 1280);     // celular: 720 px físicos
  assert.equal(z.elegirAncho(360, 1, 1), 480);
  assert.equal(z.elegirAncho(1200, 1, 1), 1280);    // PC
  assert.equal(z.elegirAncho(1200, 1, 2.5), 2560);  // zoom: sin pérdida de calidad
  assert.equal(z.elegirAncho(360, 3, 1, true), 480); // red lenta sin zoom
  assert.equal(z.elegirAncho(360, 3, 2, true), 2560); // al ampliar manda la nitidez
});

test('distingue deslizar de un movimiento vertical o corto', () => {
  assert.equal(z.direccionDeslizar(-120, 10, 400), 1);
  assert.equal(z.direccionDeslizar(120, 10, 400), -1);
  assert.equal(z.direccionDeslizar(-20, 0, 400), 0);
  assert.equal(z.direccionDeslizar(-90, 120, 400), 0);
});
