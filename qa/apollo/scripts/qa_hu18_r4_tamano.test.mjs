// QA HU-18 (APO-88) ronda 4 · tamaño y plurales de la lista de materiales (DEF-64, DEF-65) y bordes (CP-617).
// Uso (desde la raíz): node --experimental-strip-types --test qa/apollo/scripts/qa_hu18_r4_tamano.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const { formatoTamano, cantidad } = await import(pathToFileURL(resolve('apps/client/src/shared/lib/tamano.ts')));

test('CP-416 · DEF-64: singular con 1, plural con 0, 2 y 1 000', () => {
  assert.equal(cantidad(1, 'página'), '1 página');
  assert.equal(cantidad(1, 'diapositiva'), '1 diapositiva');
  assert.equal(cantidad(0, 'página'), '0 páginas');
  assert.equal(cantidad(2, 'diapositiva'), '2 diapositivas');
  assert.match(cantidad(1000, 'página'), /páginas$/);
});
test('CP-416 · DEF-65: los archivos de la R3 ya no salen en «0 MB»', () => {
  assert.equal(formatoTamano(1731), '2 KB');
  assert.equal(formatoTamano(300_000), '300 KB');
});
test('CP-617 · de 1 byte a 5 GB el tamaño nunca es cero', () => {
  for (let b = 1; b <= 5e9; b = Math.ceil(b * 1.01)) assert.ok(!/^0\D/.test(formatoTamano(b)), `${b}: ${formatoTamano(b)}`);
});
test('CP-617 · DEF-40 sigue corregido: 2 decimales como máximo en GB y 1 en MB', () => {
  assert.equal(formatoTamano(2_204_185_647), '2.2 GB');
  assert.equal(formatoTamano(5_000_000_000), '5 GB');
  assert.equal(formatoTamano(1_550_000), '1.6 MB');
});
test('CP-617 · bordes de unidad (OBS-100: no suben de unidad)', (t) => {
  for (const b of [999, 1000, 999_499, 999_500, 999_999, 1_000_000, 999_949_999, 999_950_000, 999_999_999, 1_000_000_000]) t.diagnostic(`${b} bytes → ${formatoTamano(b)}`);
  assert.equal(formatoTamano(1_000_000), '1 MB');
  assert.equal(formatoTamano(1_000_000_000), '1 GB');
});
