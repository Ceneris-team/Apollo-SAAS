const test = require('node:test')
const assert = require('node:assert/strict')
const {
  ESTADOS,
  calcularHuellas,
  clasificar,
  revisar,
  cadenaDeConexion,
} = require('./checksums-migraciones.cjs')

const SQL_LF = Buffer.from('CREATE TABLE "a" ("id" UUID);\nSELECT 1;\n', 'utf8')
const SQL_CRLF = Buffer.from('CREATE TABLE "a" ("id" UUID);\r\nSELECT 1;\r\n', 'utf8')

const archivo = (nombre, crudo) => ({ nombre, huellas: calcularHuellas(crudo) })
const aplicada = (migration_name, checksum) => ({
  migration_name,
  checksum,
  started_at: '2026-12-10T12:00:00Z',
  finished_at: '2026-12-10T12:00:01Z',
  rolled_back_at: null,
  applied_steps_count: 1,
})

test('las tres huellas distinguen los finales de línea', () => {
  const lf = calcularHuellas(SQL_LF)
  const crlf = calcularHuellas(SQL_CRLF)
  assert.equal(lf.disco, lf.lf)
  assert.equal(crlf.disco, crlf.crlf)
  assert.equal(lf.lf, crlf.lf, 'normalizadas a LF, las dos variantes son el mismo archivo')
  assert.notEqual(lf.disco, crlf.disco)
})

test('coincidencia exacta: APLICADA', () => {
  const a = archivo('20261210120000_x', SQL_LF)
  const { estado } = clasificar(a, aplicada(a.nombre, a.huellas.disco))
  assert.equal(estado, ESTADOS.APLICADA)
})

test('solo cambian los finales de línea: APLICADA_SOLO_EOL', () => {
  const enDisco = archivo('20261210120000_x', SQL_CRLF)
  const comoSeAplico = calcularHuellas(SQL_LF).disco
  const { estado, detalle } = clasificar(enDisco, aplicada(enDisco.nombre, comoSeAplico))
  assert.equal(estado, ESTADOS.APLICADA_EOL)
  assert.match(detalle, /LF/)
})

test('el SQL cambió de verdad: APLICADA_SQL_MODIFICADO', () => {
  const a = archivo('20261210120000_x', SQL_LF)
  const otro = calcularHuellas(Buffer.from('SELECT 2;\n', 'utf8')).disco
  const { estado } = clasificar(a, aplicada(a.nombre, otro))
  assert.equal(estado, ESTADOS.APLICADA_MODIFICADA)
})

test('sin fila en la base: PENDIENTE', () => {
  assert.equal(clasificar(archivo('20261217150000_y', SQL_LF), null).estado, ESTADOS.PENDIENTE)
})

test('sin finished_at: FALLIDA', () => {
  const a = archivo('20261217150000_y', SQL_LF)
  const fila = { ...aplicada(a.nombre, a.huellas.disco), finished_at: null }
  assert.equal(clasificar(a, fila).estado, ESTADOS.FALLIDA)
})

test('con rolled_back_at: REVERTIDA', () => {
  const a = archivo('20261217150000_y', SQL_LF)
  const fila = { ...aplicada(a.nombre, a.huellas.disco), rolled_back_at: '2026-12-18T00:00:00Z' }
  assert.equal(clasificar(a, fila).estado, ESTADOS.REVERTIDA)
})

test('registrada en la base pero sin archivo en el repositorio', () => {
  assert.equal(
    clasificar(null, aplicada('20260101000000_desaparecida', 'abc')).estado,
    ESTADOS.SIN_ARCHIVO,
  )
})

test('revisar() cruza repositorio e historial y ordena por nombre', () => {
  const aplicadaOk = archivo('20261126160000_a', SQL_LF)
  const modificada = archivo('20261210120000_b', SQL_LF)
  const pendiente = archivo('20261217150000_c', SQL_LF)
  const filas = revisar(
    [pendiente, aplicadaOk, modificada],
    [
      aplicada(aplicadaOk.nombre, aplicadaOk.huellas.disco),
      aplicada(modificada.nombre, calcularHuellas(Buffer.from('otra cosa\n', 'utf8')).disco),
      aplicada('20250101000000_vieja', 'sinarchivo'),
    ],
  )
  assert.deepEqual(
    filas.map((f) => [f.nombre, f.estado]),
    [
      ['20250101000000_vieja', ESTADOS.SIN_ARCHIVO],
      ['20261126160000_a', ESTADOS.APLICADA],
      ['20261210120000_b', ESTADOS.APLICADA_MODIFICADA],
      ['20261217150000_c', ESTADOS.PENDIENTE],
    ],
  )
})

test('cadenaDeConexion prefiere DATABASE_URL y arma la URL con DB_*', () => {
  assert.equal(cadenaDeConexion({ DATABASE_URL: ' postgresql://a/b ' }), 'postgresql://a/b')
  assert.equal(cadenaDeConexion({}), undefined)
  const url = cadenaDeConexion({
    DB_HOST: 'db',
    DB_PORT: '5432',
    DB_NAME: 'apollo',
    DB_USER: 'u',
    DB_PASSWORD: 'p',
  })
  assert.equal(url, 'postgresql://u:p@db:5432/apollo')
})
