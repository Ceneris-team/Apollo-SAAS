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
  // La fila está en _prisma_migrations y en el repositorio no hay ni carpeta.
  SIN_ARCHIVO: 'REGISTRADA_SIN_ARCHIVO',
  // La carpeta está en el repositorio pero le falta migration.sql. Son dos
  // problemas distintos del repositorio, no del historial, y por eso no se
  // mezclan con REGISTRADA_SIN_ARCHIVO ni con una PENDIENTE normal.
  SIN_SQL: 'SIN_SQL_EN_REPOSITORIO',
  REGISTRADA_SIN_SQL: 'REGISTRADA_SIN_SQL',
}

// Estados que merecen atención humana antes de desplegar. PENDIENTE queda
// fuera a propósito: es el estado normal de una migración nueva antes de
// `migrate deploy`, y confundirla con un hallazgo haría que el modo estricto
// fallara en todo despliegue que traiga migraciones.
const ESTADOS_CON_HALLAZGO = new Set([
  ESTADOS.APLICADA_MODIFICADA,
  ESTADOS.FALLIDA,
  ESTADOS.REVERTIDA,
  ESTADOS.SIN_ARCHIVO,
  ESTADOS.SIN_SQL,
  ESTADOS.REGISTRADA_SIN_SQL,
])

// Hallazgos que se detectan sin consultar la base: son del repositorio.
const ESTADOS_CON_HALLAZGO_SIN_BD = new Set([ESTADOS.SIN_SQL, ESTADOS.REGISTRADA_SIN_SQL])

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
 * Clasifica una migración cruzando el repositorio con su fila de
 * _prisma_migrations.
 *
 * `archivo` es null cuando en el repositorio no hay ni carpeta; es
 * `{ nombre, huellas: null }` cuando la carpeta existe pero le falta
 * migration.sql; y lleva `huellas` cuando se pudo leer el SQL. `registro` es
 * null si la migración todavía no se aplicó en esa base.
 *
 * Se distinguen los cinco escenarios de docs/migraciones-checksum.md:
 * carpeta + SQL sin fila (PENDIENTE), carpeta + SQL con fila (comparación de
 * checksum), carpeta sin SQL y sin fila (SIN_SQL_EN_REPOSITORIO), carpeta sin
 * SQL con fila (REGISTRADA_SIN_SQL) y fila sin carpeta
 * (REGISTRADA_SIN_ARCHIVO).
 */
function clasificar(archivo, registro) {
  // Escenario E: ni carpeta ni archivo en el repositorio.
  if (!archivo)
    return {
      estado: ESTADOS.SIN_ARCHIVO,
      detalle: 'figura en _prisma_migrations pero no está en el repositorio',
    }

  // El historial de la base manda sobre lo que falte en el repositorio: una
  // fallida bloquea `migrate deploy` (P3009) aunque además falte el SQL.
  if (registro?.rolled_back_at)
    return { estado: ESTADOS.REVERTIDA, detalle: `revertida el ${registro.rolled_back_at}` }
  if (registro && !registro.finished_at)
    return {
      estado: ESTADOS.FALLIDA,
      detalle: 'quedó sin terminar: migrate deploy no aplicará nada más',
    }

  // Escenarios C y D: la carpeta existe, pero sin migration.sql no hay nada
  // que comparar. No es una carpeta inexistente ni una pendiente normal.
  if (!archivo.huellas)
    return registro
      ? {
          estado: ESTADOS.REGISTRADA_SIN_SQL,
          detalle:
            'figura aplicada y la carpeta existe, pero no tiene migration.sql: no hay con qué verificar el checksum registrado',
        }
      : {
          estado: ESTADOS.SIN_SQL,
          detalle: 'la carpeta existe en el repositorio pero no tiene migration.sql',
        }

  // Escenario A: hay SQL y todavía no se aplicó.
  if (!registro) return { estado: ESTADOS.PENDIENTE, detalle: 'todavía no se aplicó en esta base' }

  // Escenario B: hay SQL y fila; decide la comparación de checksum.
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
      } catch (error) {
        // Solo «no existe» significa carpeta sin SQL. Un error de permisos o de
        // lectura se informa tal cual en vez de clasificarse mal como si el
        // archivo no estuviera.
        if (error.code === 'ENOENT' || error.code === 'EISDIR')
          return { nombre, huellas: null, sinSql: true }
        throw new Error(`No se pudo leer ${ruta}: ${error.message}`, { cause: error })
      }
    })
}

/** Cruza repositorio e historial y devuelve una fila por migración. */
function revisar(migraciones, registros) {
  const porNombre = new Map(registros.map((fila) => [fila.migration_name, fila]))
  const filas = migraciones.map((archivo) => {
    // El archivo se pasa tal cual: anularlo cuando falta migration.sql hacía
    // que una carpeta sin SQL se informara como REGISTRADA_SIN_ARCHIVO.
    const registro = porNombre.get(archivo.nombre) ?? null
    return {
      nombre: archivo.nombre,
      huellas: archivo.huellas ?? null,
      registro,
      ...clasificar(archivo, registro),
    }
  })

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

/** Cliente real de PostgreSQL; las pruebas inyectan uno falso. */
function conectarPg(connectionString) {
  const { Client } = require('pg')
  return new Client({ connectionString })
}

/**
 * Lee _prisma_migrations. Solo emite SELECT: este script nunca escribe en el
 * historial. La conexión se cierra en `finally` aunque la consulta falle.
 */
async function leerHistorial(connectionString, crearCliente = conectarPg) {
  const client = crearCliente(connectionString)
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
    // Sin base no hay estado que informar, salvo los hallazgos que se ven solo
    // con el repositorio: una carpeta sin migration.sql hay que mostrarla
    // igual, no esconderla tras la etiqueta REPOSITORIO.
    const esHallazgoDelRepo = ESTADOS_CON_HALLAZGO_SIN_BD.has(fila.estado)
    const etiqueta = conBase || esHallazgoDelRepo ? fila.estado : 'REPOSITORIO'
    console.log(`${fila.nombre.padEnd(ancho)}  ${etiqueta}`)
    if ((conBase || esHallazgoDelRepo) && fila.estado !== ESTADOS.APLICADA)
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
    const filas = revisar(migraciones, [])
    imprimir(filas, { conBase: false })
    console.log(
      `\n${migraciones.length} migraciones en el repositorio. Sin consultar la base (--sin-bd).`,
    )
    const hallazgos = filas.filter((fila) => ESTADOS_CON_HALLAZGO_SIN_BD.has(fila.estado))
    if (hallazgos.length > 0) {
      console.log('\nRevisar en el repositorio:')
      for (const fila of hallazgos)
        console.log(`  ${fila.nombre}: ${fila.estado} — ${fila.detalle}`)
      console.log('\nQué hacer con cada estado: docs/migraciones-checksum.md')
      if (estricto) process.exitCode = 2
    }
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

  if (historial.sinTabla)
    console.log('La base no tiene _prisma_migrations: ninguna migración se aplicó todavía.')

  // Sin tabla, el historial es una lista vacía: todas quedan PENDIENTE, pero el
  // resumen y el modo estricto siguen corriendo para no perder los hallazgos
  // que son del repositorio.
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
  ESTADOS_CON_HALLAZGO_SIN_BD,
  calcularHuellas,
  clasificar,
  revisar,
  leerMigraciones,
  leerHistorial,
  cadenaDeConexion,
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
}
