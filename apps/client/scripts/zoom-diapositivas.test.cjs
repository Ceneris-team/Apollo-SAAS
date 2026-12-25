// Ejecutar con: node --test scripts/zoom-diapositivas.test.cjs
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

const fuente = fs.readFileSync(path.join(__dirname, '../src/features/diapositivas/zoom.ts'), 'utf8')
const codigo = ts.transpileModule(fuente, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText
const z = {}
new Function('exports', codigo)(z)

const escenario = { ancho: 1000, alto: 600 }
const base = z.ajustar(escenario, { ancho: 2560, alto: 1440 })

test('ajusta una diapositiva 16:9 al escenario sin deformarla', () => {
  assert.equal(Math.round(base.ancho), 1000)
  assert.equal(Math.round(base.alto), 563)
})

test('el punto bajo el dedo queda quieto al ampliar', () => {
  const punto = { x: 200, y: -100 }
  const v = z.zoomEn(z.VISTA_INICIAL, 2, punto, escenario, base)
  // Punto de la diapositiva bajo el dedo antes y después: (q - t) / s
  assert.ok(Math.abs((punto.x - 0) / 1 - (punto.x - v.x) / v.escala) < 1e-9)
  assert.ok(Math.abs((punto.y - 0) / 1 - (punto.y - v.y) / v.escala) < 1e-9)
})

test('no deja franjas vacías al desplazar ni sale del rango de zoom', () => {
  const v = z.acotar({ escala: 2, x: 5000, y: -5000 }, escenario, base)
  assert.equal(v.x, (base.ancho * 2 - escenario.ancho) / 2)
  assert.equal(v.y, -(base.alto * 2 - escenario.alto) / 2)
  assert.equal(z.acotar({ escala: 0.2, x: 50, y: 50 }, escenario, base).escala, 1)
  assert.equal(z.zoomEn(z.VISTA_INICIAL, 99, { x: 0, y: 0 }, escenario, base).escala, z.ZOOM_MAX)
  // Sin zoom la diapositiva siempre queda centrada.
  assert.deepEqual(z.acotar({ escala: 1, x: 300, y: 80 }, escenario, base), {
    escala: 1,
    x: 0,
    y: 0,
  })
})

test('doble toque alterna entre ampliar y ver completa', () => {
  const ampliada = z.alternarZoom(z.VISTA_INICIAL, { x: 0, y: 0 }, escenario, base)
  assert.equal(ampliada.escala, z.ZOOM_DOBLE_TOQUE)
  assert.deepEqual(z.alternarZoom(ampliada, { x: 0, y: 0 }, escenario, base), z.VISTA_INICIAL)
})

test('elige la imagen más liviana que se ve nítida', () => {
  // DEF-183 (ronda 6): un celular corriente (720 px físicos) se lleva la de 960, no la
  // de 1280: la mitad de peso para la primera diapositiva con 4G.
  assert.equal(z.elegirAncho(360, 2, 1), 960)
  // Un render anterior no tiene la de 960: sigue usando la de 1280.
  assert.equal(z.elegirAncho(360, 2, 1, false, [480, 1280, 2560, 5120]), 1280)
  assert.equal(z.elegirAncho(360, 1, 1), 480)
  assert.equal(z.elegirAncho(1200, 1, 1), 1280) // PC
  assert.equal(z.elegirAncho(1200, 1, 2.5), 5120) // zoom: sin pérdida de calidad
  assert.equal(z.elegirAncho(1200, 1, 2.5, false, [480, 1280, 2560]), 2560) // render anterior
  assert.equal(z.elegirAncho(360, 3, 1, true), 480) // red lenta sin zoom
  assert.equal(z.elegirAncho(360, 3, 2, true), 2560) // al ampliar manda la nitidez
  // DEF-42: con 5120 disponible, la pantalla densa ampliada la usa; sin ella, la mayor que haya.
  assert.equal(z.elegirAncho(1400, 2, 2), 5120)
  assert.equal(z.elegirAncho(1400, 2, 2, false, [480, 1280, 2560]), 2560)
})

test('DEF-42: ampliada no usa la tolerancia: con 5120 disponible no muestra la de 2560 estirada', () => {
  // Visor de ~455 px CSS a ×1,25 y 500 %: hacen falta 2845 px; 2560 daría relación 0,9.
  assert.equal(z.elegirAncho(455, 1.25, 5), 5120)
  // Sin zoom la tolerancia del 10 % sigue: 1180 px necesarios → 1280.
  assert.equal(z.elegirAncho(1300, 1, 1), 1280)
  // Render anterior (hasta 2560): se usa la mayor que haya.
  assert.equal(z.elegirAncho(455, 1.25, 5, false, [480, 1280, 2560]), 2560)
})

test('DEF-42 (ronda 5): en el tope hay un píxel de imagen por píxel físico', () => {
  // Relación = píxeles de imagen / píxeles físicos que ocupa en el tope. QA pide ≥ 0,98.
  const relacion = (anchoBase, dpr, imagen) =>
    imagen / (anchoBase * dpr * z.zoomMaximo(anchoBase, dpr, imagen))
  // Laptop 1440×900 ×2 a pantalla completa: diapositiva de ~1422 px CSS (antes 0,93).
  assert.ok(relacion(1422, 2, 5120) >= 0.98)
  // Monitor 2560×1440 ×1,5: diapositiva de ~1600 px CSS (antes 0,90).
  assert.ok(relacion(1600, 1.5, 5120) >= 0.98)
  // Monitor denso del reporte: ~2343 px CSS a ×1,5 (antes 0,90).
  assert.ok(relacion(2343, 1.5, 5120) >= 0.98)
  // Celular 375 ×3: también en el tope (antes 0,90).
  assert.ok(relacion(340, 3, 5120) >= 0.98)
  // Y se sigue pudiendo ampliar de verdad en pantallas densas.
  assert.ok(z.zoomMaximo(1422, 2, 5120) > 1.75)
  assert.ok(z.zoomMaximo(1600, 1.5, 5120) > 2)
  assert.ok(z.zoomMaximo(1100, 2, 5120) > 2)
})

test('DEF-17 sigue: el tope es lo que la imagen muestra nítido, nunca más', () => {
  // PC 1920 ×1 con la imagen de 2560 (render anterior): manda el nítido, no un 200 % fijo.
  assert.ok(Math.abs(z.zoomMaximo(1700, 1, 2560, 2560) - 2560 / 1700) < 1e-9)
  // Por encima del 200 % manda el nítido: con 5120 en un escenario angosto, más zoom…
  assert.ok(z.zoomMaximo(1100, 2, 5120) > 2)
  // …y a igual densidad, un escenario más ancho da menos.
  assert.ok(z.zoomMaximo(1100, 2, 5120) > z.zoomMaximo(1300, 2, 5120))
  // Celular 375 ×3 con 5120: tope absoluto respetado.
  assert.ok(z.zoomMaximo(340, 3, 5120) <= z.ZOOM_MAX)
})

test('DEF-42/DEF-184 (CP-822): el visor no amplía estirando la imagen', () => {
  // El caso del reporte: monitor 2560×1440 al 150 %, diapositiva de ~2343 px CSS.
  // Con la de 5120 amplía, pero solo hasta donde sigue nítida (no hasta el 200 %).
  const denso = z.zoomMaximo(2343, 1.5, 5120)
  assert.ok(denso > z.ZOOM_MIN && denso < 2)
  // En el tope la imagen cubre los píxeles físicos, nunca menos (DEF-42 ronda 5).
  assert.ok(denso * 2343 * 1.5 <= 5120 + 1e-9)
  // DEF-184: en ese mismo monitor un render anterior (2560) ya no se estira al doble.
  assert.equal(z.zoomMaximo(2343, 1.5, 2560, 2560), z.ZOOM_MIN)
  assert.equal(z.zoomMaximo(1900, 2, 2560, 2560), z.ZOOM_MIN)
  // Con la de 5120 el máximo es mayor que con el render anterior.
  assert.ok(z.zoomMaximo(1100, 2, 5120) > z.zoomMaximo(1100, 2, 2560, 2560))
  // Sin diapositiva medida todavía no se amplía.
  assert.equal(z.zoomMaximo(0, 2, 5120), z.ZOOM_MIN)
})

test('DEF-42: una página sin la versión densa usa la de 2560 y la que sí la tiene usa 5120', () => {
  // Las URLs firmadas mandan: el servidor solo firma 5120 en las páginas que la tienen.
  assert.deepEqual(z.anchosDisponibles({ 480: 'a', 1280: 'b', 2560: 'c' }, 2560), [480, 1280, 2560])
  assert.deepEqual(
    z.anchosDisponibles({ 480: 'a', 1280: 'b', 2560: 'c', 5120: 'd' }, 5120),
    [480, 1280, 2560, 5120],
  )
})

test('DEF-42: anchos disponibles según URLs firmadas o el tamaño de la hoja', () => {
  assert.deepEqual(z.anchosDisponibles({ 480: 'a', 1280: 'b', 2560: 'c' }, 5120), [480, 1280, 2560])
  assert.deepEqual(z.anchosDisponibles(undefined, 2560), [480, 1280, 2560])
  assert.deepEqual(z.anchosDisponibles(undefined, 5120), [480, 1280, 2560, 5120])
})

test('distingue deslizar de un movimiento vertical o corto', () => {
  assert.equal(z.direccionDeslizar(-120, 10, 400), 1)
  assert.equal(z.direccionDeslizar(120, 10, 400), -1)
  assert.equal(z.direccionDeslizar(-20, 0, 400), 0)
  assert.equal(z.direccionDeslizar(-90, 120, 400), 0)
})
