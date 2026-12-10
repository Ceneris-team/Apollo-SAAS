// QA HT-15 (APO-384) · ronda 1 v1.1 · CP-372 a CP-374: el CA leído completo y en el flujo real.
// Cada prueba afirma lo que pide el ticket; si falla, el defecto sigue abierto.
// Requiere `pnpm build`. node --test qa/apollo/scripts/qa_ht15_defectos.test.mjs
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const require = createRequire(import.meta.url)
const RAIZ = fileURLToPath(new URL('../../../', import.meta.url))
const s = require(join(RAIZ, 'packages/schemas/dist/index.js'))
const examen = JSON.parse(readFileSync(join(RAIZ, 'apps/worker/fixtures/examen-seguridad.json')))
const juego = (tipo) => structuredClone(examen.bloques.find((b) => b.juego.tipo === tipo).juego)

const archivos = (dir) =>
  readdirSync(dir).flatMap((n) => {
    const r = join(dir, n)
    if (statSync(r).isDirectory()) return n === 'node_modules' || n === 'dist' ? [] : archivos(r)
    return /\.(ts|tsx)$/.test(n) && !/\.(test|spec)\.tsx?$|__tests__/.test(r) ? [r] : []
  })
const usan = (dir, patron) =>
  archivos(join(RAIZ, dir))
    .filter((f) => patron.test(readFileSync(f, 'utf8')))
    .map((f) => relative(RAIZ, f).replaceAll('\\', '/'))

// CA2 · el frontend usa los mismos esquemas al renderizar un juego (flujo real).
test('CP-372 el cliente valida con JuegoSchema fuera de la página de desarrollo', () => {
  const lugares = usan('apps/client/src', /\bJuegoSchema\b/)
  console.log(`Archivos del cliente que validan con JuegoSchema: ${lugares.join(', ') || 'ninguno'}`)
  const app = readFileSync(join(RAIZ, 'apps/client/src/App.tsx'), 'utf8')
  console.log(`App.tsx carga la práctica solo en desarrollo: ${/import\.meta\.env\.DEV/.test(app)}`)
  const reales = lugares.filter((f) => !/PracticaInteraccionPage/.test(f))
  assert.ok(reales.length > 0, 'Solo /dev/ht-18 (import.meta.env.DEV) valida con JuegoSchema')
})

test('CP-372 el cliente tiene componente para los 5 tipos de juego', () => {
  const tipos = { clasificacion: 'Clasificacion', orden: 'Orden', emparejar: 'Emparejar', verdadero_falso: 'VerdaderoFalso', escenario: 'Escenario' }
  const dir = 'apps/client/src/features/player/juegos'
  const faltan = Object.entries(tipos)
    .filter(([, comp]) => usan(dir, new RegExp(`export function ${comp}\\b`)).length === 0)
    .map(([tipo]) => tipo)
  console.log(`Tipos sin componente: ${faltan.join(', ') || 'ninguno'}`)
  assert.deepEqual(faltan, [])
})

// CA1 · la salida inválida no se guarda y se reintenta, en el flujo real.
test('CP-373 el worker en ejecución registra GENERAR_EXAMEN', () => {
  const registros = usan('apps/worker/src', /register\(\s*GENERAR_EXAMEN|crearHandlerGenerarExamen\(/).filter(
    (f) => !/handlers\/generar-examen\.ts$/.test(f), // la definición del handler no lo registra
  )
  const pkg = JSON.parse(readFileSync(join(RAIZ, 'apps/worker/package.json')))
  console.log(`Registro del handler fuera de pruebas: ${registros.join(', ') || 'ninguno'}`)
  console.log(`Script de arranque del worker: ${pkg.scripts.start ?? 'no existe'}`)
  assert.ok(registros.length > 0, 'Ningún arranque del worker registra el handler del examen')
})

test('CP-373 el resultado del examen se guarda con una implementación real', () => {
  const impl = usan('apps', /guardarResultado\s*[:(]/).filter((f) => !/handlers\/generar-examen\.ts$/.test(f))
  console.log(`Implementaciones de guardarResultado: ${impl.join(', ') || 'ninguna'}`)
  assert.ok(impl.length > 0, 'guardarResultado solo existe en el contrato y en las pruebas')
})

test('CP-373 preguntas y cápsulas usan el esquema compartido en el backend', () => {
  const usos = usan('apps/api/src', /\b(PreguntaSchema|CapsulaTeoriaSchema)\b/)
  console.log(`API que usa PreguntaSchema o CapsulaTeoriaSchema: ${usos.join(', ') || 'ninguno'}`)
  assert.ok(usos.length > 0, 'El backend valida preguntas con su propio DTO, no con el esquema Zod compartido')
})

// Objetivo del ticket · ningún contenido mal formado llega a la base.
const malformados = {
  'emparejar con dos pares iguales': () => {
    const j = juego('emparejar')
    j.pares[1].izquierda = j.pares[0].izquierda
    j.pares[1].derecha = j.pares[0].derecha
    return j
  },
  'escenario de un solo nodo sin opciones': () => ({
    tipo: 'escenario',
    nodoInicialId: 'a',
    nodos: [{ id: 'a', texto: 'A', opciones: [] }],
  }),
  'clasificación con todas las tarjetas en una columna': () => {
    const j = juego('clasificacion')
    j.tarjetas.forEach((t) => (t.columnaId = j.columnas[0].id))
    return j
  },
}
for (const [nombre, crear] of Object.entries(malformados)) {
  test(`CP-374 rechaza ${nombre}`, () => {
    const r = s.JuegoSchema.safeParse(crear())
    console.log(`${nombre}: ${r.success ? 'ACEPTA' : 'rechaza'}`)
    assert.equal(r.success, false, `El esquema acepta ${nombre}`)
  })
}
