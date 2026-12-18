#!/usr/bin/env node
// Compara las migraciones del repositorio con el historial real de Prisma
// (_prisma_migrations) y clasifica cada una. Ver docs/migraciones-checksum.md.
//
//   node apps/api/scripts/checksums-migraciones.cjs            # consulta la base
//   node apps/api/scripts/checksums-migraciones.cjs --sin-bd   # solo huellas del repo
//   node apps/api/scripts/checksums-migraciones.cjs --estricto # sale con error si hay hallazgos
//
// La conexión sale de DATABASE_URL o de DB_HOST/DB_PORT/DB_NAME/DB_USER/
// DB_PASSWORD, igual que el resto de los scripts de apps/api. El script solo
// lee: nunca escribe en _prisma_migrations.
//
// Prisma guarda el sha256 del archivo migration.sql tal como estaba en disco
// en la máquina que aplicó la migración, así que el mismo commit produce
// checksums distintos según los finales de línea del checkout. Por eso se
// comparan tres variantes y se distingue una diferencia de EOL de una
// diferencia real de SQL.

const { createHash } = require('node:crypto')
const { readdirSync, readFileSync, statSync } = require('node:fs')
const { join } = require('node:path')

const ESTADOS = {
  APLICADA: 'APLICADA',
  APLICADA_EOL: 'APLICADA_SOLO_EOL',
  APLICADA_MODIFICADA: 'APLICADA_SQL_MODIFICADO',
  PENDIENTE: 'PENDIENTE',
  FALLIDA: 'FALLIDA',
  REVERTIDA: 'REVERTIDA',
  SIN_ARCHIVO: 'REGISTRADA_SIN_ARCHIVO',
}

// Estados que merecen atención humana antes de desplegar.
const ESTADOS_CON_HALLAZGO = new Set([
  ESTADOS.APLICADA_MODIFICADA,
  ESTADOS.FALLIDA,
  ESTADOS.REVERTIDA,
  ESTADOS.SIN_ARCHIVO,
])

const sha256 = (contenido) => createHash('sha256').update(contenido).digest('hex')
const aLf = (texto) => texto.replace(/\r\n/g, '\n')
const aCrlf = (texto) => aLf(texto).replace(/\n/g, '\r\n')

/** Las tres huellas posibles de un migration.sql según sus finales de línea. */
function calcularHuellas(crudo) {
  const texto = crudo.toString('utf8')
  return {
    disco: sha256(crudo),
    lf: sha256(Buffer.from(aLf(texto), 'utf8')),
    crlf: sha256(Buffer.from(aCrlf(texto), 'utf8')),
  }
}

/**
 * Clasifica una migración cruzando el archivo del repositorio con su fila de
 * _prisma_migrations. `archivo` es null si la fila no tiene archivo;
 * `registro` es null si la migración todavía no se aplicó.
 */
function clasificar(archivo, registro) {
  if (!archivo)
    return {
      estado: ESTADOS.SIN_ARCHIVO,
      detalle: 'figura aplicada pero no está en el repositorio',
    }
  if (!registro) return { estado: ESTADOS.PENDIENTE, detalle: 'todavía no se aplicó en esta base' }
  if (registro.rolled_back_at)
    return { estado: ESTADOS.REVERTIDA, detalle: `revertida el ${registro.rolled_back_at}` }
  if (!registro.finished_at)
    return {
      estado: ESTADOS.FALLIDA,
      detalle: 'quedó sin terminar: migrate deploy no aplicará nada más',
    }

  const { huellas } = archivo
  if (registro.checksum === huellas.disco)
    return { estado: ESTADOS.APLICADA, detalle: 'el archivo coincide con lo aplicado' }
  if (registro.checksum === huellas.lf)
    return {
      estado: ESTADOS.APLICADA_EOL,
      detalle: 'se aplicó con finales de línea LF; este checkout tiene CRLF',
    }
  if (registro.checksum === huellas.crlf)
    return {
      estado: ESTADOS.APLICADA_EOL,
      detalle: 'se aplicó con finales de línea CRLF; este checkout tiene LF',
    }
  return {
    estado: ESTADOS.APLICADA_MODIFICADA,
    detalle: 'el SQL cambió después de aplicarse (no es una diferencia de finales de línea)',
  }
}

/** Lee las migraciones del repositorio, ordenadas como las ordena Prisma. */
function leerMigraciones(directorio) {
  return readdirSync(directorio)
    .filter((nombre) => {
      try {
        return statSync(join(directorio, nombre)).isDirectory()
      } catch {
        return false
      }
    })
    .sort()
    .map((nombre) => {
      const ruta = join(directorio, nombre, 'migration.sql')
      try {
        return { nombre, huellas: calcularHuellas(readFileSync(ruta)) }
      } catch {
        return { nombre, huellas: null, sinSql: true }
      }
    })
}

/** Cruza repositorio e historial y devuelve una fila por migración. */
function revisar(migraciones, registros) {
  const porNombre = new Map(registros.map((fila) => [fila.migration_name, fila]))
  const filas = migraciones.map((archivo) => ({
    nombre: archivo.nombre,
    huellas: archivo.huellas,
    registro: porNombre.get(archivo.nombre) ?? null,
    ...clasificar(archivo.huellas ? archivo : null, porNombre.get(archivo.nombre) ?? null),
  }))

  const conocidas = new Set(migraciones.map((m) => m.nombre))
  for (const fila of registros) {
    if (conocidas.has(fila.migration_name)) continue
    filas.push({
      nombre: fila.migration_name,
      huellas: null,
      registro: fila,
      ...clasificar(null, fila),
    })
  }

  return filas.sort((a, b) => a.nombre.localeCompare(b.nombre))
}

function cadenaDeConexion(entorno = process.env) {
  if (entorno.DATABASE_URL?.trim()) return entorno.DATABASE_URL.trim()
  const { DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD, DB_SSLMODE } = entorno
  if (![DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD].every(Boolean)) return undefined
  const url = new URL('postgresql://localhost')
  url.hostname = DB_HOST
  url.port = DB_PORT
  url.pathname = `/${DB_NAME}`
  url.username = DB_USER
  url.password = DB_PASSWORD
  if (DB_SSLMODE) url.searchParams.set('sslmode', DB_SSLMODE)
  return url.toString()
}

async function leerHistorial(connectionString) {
  const { Client } = require('pg')
  const client = new Client({ connectionString })
  await client.connect()
  try {
    const existe = await client.query(
      "SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS existe",
    )
    if (!existe.rows[0].existe) return { sinTabla: true, registros: [] }
    const { rows } = await client.query(
      `SELECT migration_name, checksum, started_at, finished_at, rolled_back_at, applied_steps_count
       FROM _prisma_migrations ORDER BY started_at`,
    )
    return { sinTabla: false, registros: rows }
  } finally {
    await client.end()
  }
}

function imprimir(filas, { conBase }) {
  const ancho = Math.max(...filas.map((f) => f.nombre.length), 10)
  for (const fila of filas) {
    const etiqueta = conBase ? fila.estado : 'REPOSITORIO'
    console.log(`${fila.nombre.padEnd(ancho)}  ${etiqueta}`)
    if (conBase && fila.estado !== ESTADOS.APLICADA)
      console.log(`${' '.repeat(ancho)}  └ ${fila.detalle}`)
    if (fila.huellas) {
      const { disco, lf, crlf } = fila.huellas
      console.log(
        `${' '.repeat(ancho)}  └ disco ${disco}${disco === lf ? ' (=lf)' : disco === crlf ? ' (=crlf)' : ''}`,
      )
      if (disco !== lf) console.log(`${' '.repeat(ancho)}  └ lf    ${lf}`)
      if (disco !== crlf) console.log(`${' '.repeat(ancho)}  └ crlf  ${crlf}`)
    }
    if (conBase && fila.registro && fila.registro.checksum !== fila.huellas?.disco) {
      console.log(`${' '.repeat(ancho)}  └ base  ${fila.registro.checksum}`)
    }
  }
}

function resumir(filas) {
  const conteo = new Map()
  for (const fila of filas) conteo.set(fila.estado, (conteo.get(fila.estado) ?? 0) + 1)
  return conteo
}

async function main() {
  const args = process.argv.slice(2)
  const sinBase = args.includes('--sin-bd')
  const estricto = args.includes('--estricto')
  const filtro = args.find((a) => !a.startsWith('--'))

  const directorio = join(__dirname, '..', 'prisma', 'migrations')
  let migraciones = leerMigraciones(directorio)
  if (filtro) migraciones = migraciones.filter((m) => m.nombre.includes(filtro))
  if (migraciones.length === 0) {
    console.error(
      filtro ? `Ninguna migración coincide con "${filtro}".` : 'No se encontraron migraciones.',
    )
    process.exitCode = 1
    return
  }

  if (sinBase) {
    imprimir(revisar(migraciones, []), { conBase: false })
    console.log(
      `\n${migraciones.length} migraciones en el repositorio. Sin consultar la base (--sin-bd).`,
    )
    return
  }

  const connectionString = cadenaDeConexion()
  if (!connectionString) {
    console.error(
      'Falta DATABASE_URL (o DB_HOST/DB_PORT/DB_NAME/DB_USER/DB_PASSWORD). Usa --sin-bd para ver solo las huellas del repositorio.',
    )
    process.exitCode = 1
    return
  }

  let historial
  try {
    historial = await leerHistorial(connectionString)
  } catch (error) {
    console.error(`No se pudo leer _prisma_migrations: ${error.message}`)
    process.exitCode = 1
    return
  }

  if (historial.sinTabla) {
    console.log('La base no tiene _prisma_migrations: ninguna migración se aplicó todavía.')
    imprimir(revisar(migraciones, []), { conBase: true })
    return
  }

  const filas = revisar(migraciones, historial.registros)
  imprimir(filas, { conBase: true })

  console.log('\nResumen:')
  for (const [estado, cantidad] of [...resumir(filas)].sort())
    console.log(`  ${estado}: ${cantidad}`)

  const hallazgos = filas.filter((fila) => ESTADOS_CON_HALLAZGO.has(fila.estado))
  if (hallazgos.length === 0) {
    console.log('\nSin hallazgos que revisar antes de desplegar.')
    return
  }

  console.log('\nRevisar antes de desplegar:')
  for (const fila of hallazgos) console.log(`  ${fila.nombre}: ${fila.estado} — ${fila.detalle}`)
  console.log('\nQué hacer con cada estado: docs/migraciones-checksum.md')
  if (estricto) process.exitCode = 2
}

module.exports = {
  ESTADOS,
  ESTADOS_CON_HALLAZGO,
  calcularHuellas,
  clasificar,
  revisar,
  cadenaDeConexion,
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
}
