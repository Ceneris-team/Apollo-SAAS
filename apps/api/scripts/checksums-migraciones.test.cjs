const test = require('node:test')
const assert = require('node:assert/strict')
const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const {
  ESTADOS,
  ESTADOS_CON_HALLAZGO,
  ESTADOS_CON_HALLAZGO_SIN_BD,
  calcularHuellas,
  clasificar,
  revisar,
  leerMigraciones,
  leerHistorial,
  cadenaDeConexion,
} = require('./checksums-migraciones.cjs')

const SQL_LF = Buffer.from('CREATE TABLE "a" ("id" UUID);\nSELECT 1;\n', 'utf8')
const SQL_CRLF = Buffer.from('CREATE TABLE "a" ("id" UUID);\r\nSELECT 1;\r\n', 'utf8')

const archivo = (nombre, crudo) => ({ nombre, huellas: calcularHuellas(crudo) })
// Lo que devuelve leerMigraciones() para una carpeta sin migration.sql.
const carpetaSinSql = (nombre) => ({ nombre, huellas: null, sinSql: true })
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

// --- Carpeta de migración sin migration.sql -------------------------------
// Antes, revisar() anulaba el archivo cuando faltaba el SQL y cualquiera de
// estos casos salía como REGISTRADA_SIN_ARCHIVO, que significa justo lo
// contrario: que en el repositorio no hay ni carpeta.

test('escenario C: carpeta sin migration.sql y sin fila en la base', () => {
  const { estado, detalle } = clasificar(carpetaSinSql('20261217150000_sin_sql'), null)
  assert.equal(estado, ESTADOS.SIN_SQL)
  assert.notEqual(estado, ESTADOS.SIN_ARCHIVO, 'la carpeta sí existe en el repositorio')
  assert.notEqual(estado, ESTADOS.PENDIENTE, 'no es una pendiente normal')
  assert.match(detalle, /migration\.sql/)
})

test('escenario D: carpeta sin migration.sql con fila aplicada en la base', () => {
  const nombre = '20261217150000_sin_sql'
  const { estado, detalle } = clasificar(carpetaSinSql(nombre), aplicada(nombre, 'abc'))
  assert.equal(estado, ESTADOS.REGISTRADA_SIN_SQL)
  assert.notEqual(estado, ESTADOS.SIN_ARCHIVO, 'la carpeta existe: no es un registro sin carpeta')
  assert.match(detalle, /migration\.sql/)
})

test('escenario D: una fila fallida manda sobre el SQL que falta', () => {
  const nombre = '20261217150000_sin_sql'
  const fila = { ...aplicada(nombre, 'abc'), finished_at: null }
  // P3009 bloquea migrate deploy aunque además falte el archivo.
  assert.equal(clasificar(carpetaSinSql(nombre), fila).estado, ESTADOS.FALLIDA)
})

test('escenario D: una fila revertida manda sobre el SQL que falta', () => {
  const nombre = '20261217150000_sin_sql'
  const fila = { ...aplicada(nombre, 'abc'), rolled_back_at: '2026-12-18T00:00:00Z' }
  assert.equal(clasificar(carpetaSinSql(nombre), fila).estado, ESTADOS.REVERTIDA)
})

test('revisar() distingue carpeta sin SQL de fila sin carpeta en la misma pasada', () => {
  const ok = archivo('20261126160000_a', SQL_LF)
  const filas = revisar(
    [ok, carpetaSinSql('20261217150000_sin_sql'), carpetaSinSql('20261217160000_sin_sql_aplicada')],
    [
      aplicada(ok.nombre, ok.huellas.disco),
      aplicada('20261217160000_sin_sql_aplicada', 'abc'),
      aplicada('20250101000000_vieja', 'sinarchivo'),
    ],
  )
  assert.deepEqual(
    filas.map((f) => [f.nombre, f.estado]),
    [
      ['20250101000000_vieja', ESTADOS.SIN_ARCHIVO],
      ['20261126160000_a', ESTADOS.APLICADA],
      ['20261217150000_sin_sql', ESTADOS.SIN_SQL],
      ['20261217160000_sin_sql_aplicada', ESTADOS.REGISTRADA_SIN_SQL],
    ],
  )
  // La fila conserva huellas en null: no hay checksum que enseñar.
  assert.equal(filas.find((f) => f.nombre === '20261217150000_sin_sql').huellas, null)
})

test('leerMigraciones() informa la carpeta sin migration.sql sin reventar', () => {
  const raiz = mkdtempSync(join(tmpdir(), 'apollo-migraciones-'))
  try {
    mkdirSync(join(raiz, '20261126160000_con_sql'))
    writeFileSync(join(raiz, '20261126160000_con_sql', 'migration.sql'), SQL_LF)
    // Carpeta creada a mano o migración a medio generar: existe, pero vacía.
    mkdirSync(join(raiz, '20261217150000_sin_sql'))
    // Un archivo suelto en la raíz no es una migración.
    writeFileSync(join(raiz, 'README.md'), '# no es una migración\n')

    const migraciones = leerMigraciones(raiz)
    assert.deepEqual(
      migraciones.map((m) => [m.nombre, m.huellas === null]),
      [
        ['20261126160000_con_sql', false],
        ['20261217150000_sin_sql', true],
      ],
    )
    // El problema real: sin fila en la base tiene que salir como carpeta sin
    // SQL, no como registro sin archivo.
    assert.deepEqual(
      revisar(migraciones, []).map((f) => [f.nombre, f.estado]),
      [
        ['20261126160000_con_sql', ESTADOS.PENDIENTE],
        ['20261217150000_sin_sql', ESTADOS.SIN_SQL],
      ],
    )
  } finally {
    rmSync(raiz, { recursive: true, force: true })
  }
})

// --- Modo estricto --------------------------------------------------------

test('el modo estricto cubre todo hallazgo que impide desplegar con confianza', () => {
  for (const estado of [
    ESTADOS.APLICADA_MODIFICADA,
    ESTADOS.FALLIDA,
    ESTADOS.REVERTIDA,
    ESTADOS.SIN_ARCHIVO,
    ESTADOS.SIN_SQL,
    ESTADOS.REGISTRADA_SIN_SQL,
  ])
    assert.ok(ESTADOS_CON_HALLAZGO.has(estado), `${estado} debería salir con código distinto de 0`)
})

test('una migración aplicada o pendiente no es un hallazgo', () => {
  // PENDIENTE es el estado normal antes de migrate deploy: si fallara, el modo
  // estricto frenaría todo despliegue que traiga migraciones nuevas.
  for (const estado of [ESTADOS.APLICADA, ESTADOS.APLICADA_EOL, ESTADOS.PENDIENTE])
    assert.ok(!ESTADOS_CON_HALLAZGO.has(estado), `${estado} no debería frenar el despliegue`)
})

test('sin consultar la base solo son hallazgos los del repositorio', () => {
  assert.deepEqual([...ESTADOS_CON_HALLAZGO_SIN_BD].sort(), [
    ESTADOS.REGISTRADA_SIN_SQL,
    ESTADOS.SIN_SQL,
  ])
  for (const estado of ESTADOS_CON_HALLAZGO_SIN_BD)
    assert.ok(ESTADOS_CON_HALLAZGO.has(estado), 'también son hallazgos con base')
})

// --- Lectura de _prisma_migrations ----------------------------------------

/** Cliente de pg falso que anota cada consulta y cada cierre. */
function clienteFalso({ existeTabla = true, registros = [], fallaConsulta = null } = {}) {
  const estado = { consultas: [], conectado: false, cerrado: 0 }
  const client = {
    async connect() {
      estado.conectado = true
    },
    async query(sql) {
      estado.consultas.push(sql)
      if (fallaConsulta) throw new Error(fallaConsulta)
      if (sql.includes('to_regclass')) return { rows: [{ existe: existeTabla }] }
      return { rows: registros }
    },
    async end() {
      estado.cerrado += 1
    },
  }
  return { estado, crear: () => client }
}

test('leerHistorial solo emite consultas de lectura y cierra la conexión', async () => {
  const fila = aplicada('20261126160000_a', 'abc')
  const { estado, crear } = clienteFalso({ registros: [fila] })

  const historial = await leerHistorial('postgresql://irrelevante/db', crear)

  assert.equal(historial.sinTabla, false)
  assert.deepEqual(historial.registros, [fila])
  assert.equal(estado.cerrado, 1, 'la conexión se cierra una vez')
  assert.ok(estado.consultas.length > 0)
  for (const sql of estado.consultas) {
    assert.match(sql, /^\s*SELECT/i, 'toda consulta empieza por SELECT')
    assert.doesNotMatch(
      sql,
      /\b(INSERT|UPDATE|DELETE|ALTER|DROP|CREATE|TRUNCATE|GRANT)\b/i,
      `el script nunca escribe: ${sql}`,
    )
  }
})

test('leerHistorial avisa cuando la base no tiene _prisma_migrations', async () => {
  const { estado, crear } = clienteFalso({ existeTabla: false })
  const historial = await leerHistorial('postgresql://irrelevante/db', crear)
  assert.deepEqual(historial, { sinTabla: true, registros: [] })
  assert.equal(estado.cerrado, 1)
  assert.equal(estado.consultas.length, 1, 'no consulta el historial si no hay tabla')
})

test('leerHistorial cierra la conexión aunque la consulta falle', async () => {
  const { estado, crear } = clienteFalso({ fallaConsulta: 'permission denied' })
  await assert.rejects(
    () => leerHistorial('postgresql://irrelevante/db', crear),
    /permission denied/,
  )
  assert.equal(estado.cerrado, 1, 'el finally cierra la conexión')
})

test('leerHistorial propaga el fallo de conexión', async () => {
  const crear = () => ({
    async connect() {
      throw Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:5432'), {
        code: 'ECONNREFUSED',
      })
    },
    async query() {
      throw new Error('no debería consultar sin conexión')
    },
    async end() {},
  })
  await assert.rejects(() => leerHistorial('postgresql://irrelevante/db', crear), /ECONNREFUSED/)
})
