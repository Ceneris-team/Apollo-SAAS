/*
 * DEF-39 (HU-18): verificación de documentos grandes sin cargarlos en memoria.
 *
 * fs.readFile no lee archivos de más de 2 GiB y el contenedor tiene 1 GiB de RAM:
 * un PDF, PPTX o PPT grande (hasta el límite de la empresa, 5 GB por defecto) se
 * verifica leyendo solo las partes que hacen falta, por posición en el archivo:
 * - PDF: el índice (xref) y el árbol de páginas, con pdf.js por rangos.
 * - PPTX: el directorio central del ZIP (también ZIP64) y los XML de la
 *   presentación; los videos e imágenes incrustados no se descomprimen.
 * - PPT: la estructura del archivo compuesto (CFB v3 y v4) y los encabezados de
 *   registro del flujo «PowerPoint Document».
 */
const fs = require('node:fs/promises')
const zlib = require('node:zlib')

class ErrorArchivo extends Error {}

/** Acceso por posición a un archivo abierto. */
async function abrirLector(ruta) {
  const handle = await fs.open(ruta, 'r')
  const { size } = await handle.stat()
  return {
    tamano: size,
    async leer(posicion, largo) {
      if (posicion < 0 || largo < 0 || posicion + largo > size)
        throw new ErrorArchivo('El archivo está truncado o dañado.')
      const buffer = Buffer.alloc(largo)
      let leidos = 0
      while (leidos < largo) {
        const { bytesRead } = await handle.read(buffer, leidos, largo - leidos, posicion + leidos)
        if (!bytesRead) throw new ErrorArchivo('El archivo está truncado o dañado.')
        leidos += bytesRead
      }
      return buffer
    },
    cerrar: () => handle.close(),
  }
}

// ───────────────────────────── PDF ─────────────────────────────

/**
 * Comprobación barata antes de pdf.js: cabecera, «%%EOF» al final y «startxref»
 * apuntando a una tabla xref o a un flujo XRef. Sin esto, pdf.js intentaría
 * reconstruir el índice leyendo el archivo entero.
 */
async function estructuraPdf(lector) {
  const inicio = await lector.leer(0, Math.min(1024, lector.tamano))
  if (!inicio.includes(Buffer.from('%PDF-')))
    throw new ErrorArchivo('El contenido no corresponde a un PDF.')
  const largoCola = Math.min(4096, lector.tamano)
  const cola = (await lector.leer(lector.tamano - largoCola, largoCola)).toString('latin1')
  const ultimo = cola.lastIndexOf('%%EOF')
  const xref = /startxref\s+(\d+)\s*$/.exec(cola.slice(0, ultimo === -1 ? 0 : ultimo))
  const posicion = xref ? Number(xref[1]) : NaN
  if (ultimo === -1 || !Number.isSafeInteger(posicion) || posicion >= lector.tamano)
    throw new ErrorArchivo('El PDF está dañado o incompleto.')
  const destino = (await lector.leer(posicion, Math.min(64, lector.tamano - posicion))).toString(
    'latin1',
  )
  if (!/^\s*(xref\b|\d+\s+\d+\s+obj\b)/.test(destino))
    throw new ErrorArchivo('El PDF está dañado o incompleto.')
}

async function pdfPorPartes(lector) {
  await estructuraPdf(lector)
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')

  class Transporte extends pdfjs.PDFDataRangeTransport {
    requestDataRange(inicio, fin) {
      lector.leer(inicio, fin - inicio).then(
        (datos) => this.onDataRange(inicio, new Uint8Array(datos)),
        () => tarea.destroy(),
      )
    }
  }

  const tarea = pdfjs.getDocument({
    range: new Transporte(lector.tamano, null),
    length: lector.tamano,
    rangeChunkSize: 64 * 1024,
    disableAutoFetch: true,
    disableStream: true,
    isEvalSupported: false,
    stopAtErrors: true,
    verbosity: 0,
  })
  let documento
  try {
    documento = await tarea.promise
  } catch {
    throw new ErrorArchivo(
      'El PDF está dañado o protegido con contraseña. Sube una copia sin protección.',
    )
  }
  try {
    const paginas = documento.numPages
    if (paginas < 1) throw new ErrorArchivo('El PDF no contiene páginas.')
    return { formato: 'PDF', paginas }
  } finally {
    await tarea.destroy()
  }
}

// ───────────────────────────── PPTX (ZIP) ─────────────────────────────

const MAX_DIRECTORIO_ZIP = 64 * 1024 * 1024

async function directorioZip(lector) {
  const largoCola = Math.min(lector.tamano, 22 + 0xffff)
  const cola = await lector.leer(lector.tamano - largoCola, largoCola)
  let eocd = -1
  for (let i = cola.length - 22; i >= 0; i--) {
    if (cola.readUInt32LE(i) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd === -1) throw new ErrorArchivo('El PPTX está dañado o protegido con contraseña.')
  let total = cola.readUInt16LE(eocd + 10)
  let largo = cola.readUInt32LE(eocd + 12)
  let posicion = cola.readUInt32LE(eocd + 16)
  if (cola.readUInt16LE(eocd + 4) !== 0 || cola.readUInt16LE(eocd + 6) !== 0)
    throw new ErrorArchivo('El PPTX está dañado.')
  if (total === 0xffff || largo === 0xffffffff || posicion === 0xffffffff) {
    // ZIP64: el localizador va justo antes del fin de directorio clásico.
    const absoluto = lector.tamano - largoCola + eocd
    if (absoluto < 20) throw new ErrorArchivo('El PPTX está dañado.')
    const localizador = await lector.leer(absoluto - 20, 20)
    if (localizador.readUInt32LE(0) !== 0x07064b50) throw new ErrorArchivo('El PPTX está dañado.')
    const registro = await lector.leer(Number(localizador.readBigUInt64LE(8)), 56)
    if (registro.readUInt32LE(0) !== 0x06064b50) throw new ErrorArchivo('El PPTX está dañado.')
    total = Number(registro.readBigUInt64LE(32))
    largo = Number(registro.readBigUInt64LE(40))
    posicion = Number(registro.readBigUInt64LE(48))
  }
  if (largo > MAX_DIRECTORIO_ZIP)
    throw new ErrorArchivo('El PPTX tiene demasiados archivos internos.')
  const datos = await lector.leer(posicion, largo)
  const entradas = new Map()
  let i = 0
  for (let n = 0; n < total; n++) {
    if (i + 46 > datos.length || datos.readUInt32LE(i) !== 0x02014b50)
      throw new ErrorArchivo('El PPTX está dañado.')
    const flags = datos.readUInt16LE(i + 8)
    const metodo = datos.readUInt16LE(i + 10)
    const crc = datos.readUInt32LE(i + 16)
    let comprimido = datos.readUInt32LE(i + 20)
    let tamano = datos.readUInt32LE(i + 24)
    const largoNombre = datos.readUInt16LE(i + 28)
    const largoExtra = datos.readUInt16LE(i + 30)
    const largoComentario = datos.readUInt16LE(i + 32)
    let local = datos.readUInt32LE(i + 42)
    const nombre = datos.toString('utf8', i + 46, i + 46 + largoNombre)
    // Campo extra ZIP64 (0x0001): solo trae los valores que no cupieron en 32 bits.
    let e = i + 46 + largoNombre
    const finExtra = e + largoExtra
    while (e + 4 <= finExtra) {
      const id = datos.readUInt16LE(e)
      const largoCampo = datos.readUInt16LE(e + 2)
      if (id === 0x0001) {
        let c = e + 4
        if (tamano === 0xffffffff) {
          tamano = Number(datos.readBigUInt64LE(c))
          c += 8
        }
        if (comprimido === 0xffffffff) {
          comprimido = Number(datos.readBigUInt64LE(c))
          c += 8
        }
        if (local === 0xffffffff) local = Number(datos.readBigUInt64LE(c))
      }
      e += 4 + largoCampo
    }
    if (flags & 1) throw new ErrorArchivo('El PPTX está dañado o protegido con contraseña.')
    if (!nombre.endsWith('/')) entradas.set(nombre, { metodo, crc, comprimido, tamano, local })
    i = finExtra + largoComentario
  }
  return entradas
}

async function leerEntradaZip(lector, entrada) {
  const cabecera = await lector.leer(entrada.local, 30)
  if (cabecera.readUInt32LE(0) !== 0x04034b50) throw new ErrorArchivo('El PPTX está dañado.')
  const inicio = entrada.local + 30 + cabecera.readUInt16LE(26) + cabecera.readUInt16LE(28)
  const datos = await lector.leer(inicio, entrada.comprimido)
  let contenido
  if (entrada.metodo === 0) contenido = datos
  else if (entrada.metodo === 8) {
    try {
      contenido = zlib.inflateRawSync(datos, { maxOutputLength: Math.max(1, entrada.tamano) })
    } catch {
      throw new ErrorArchivo('El PPTX está dañado.')
    }
  } else throw new ErrorArchivo('El PPTX usa una compresión no admitida.')
  if (contenido.length !== entrada.tamano || zlib.crc32(contenido) !== entrada.crc)
    throw new ErrorArchivo('El PPTX está dañado.')
  return contenido
}

/** Entradas del ZIP y lectura de una de ellas, para la validación común del PPTX. */
async function pptxPorPartes(lector) {
  const entradas = await directorioZip(lector)
  return {
    tamanos: new Map([...entradas].map(([nombre, e]) => [nombre, e.tamano])),
    leerTexto: async (nombre) =>
      (await leerEntradaZip(lector, entradas.get(nombre))).toString('utf8'),
  }
}

// ───────────────────────────── PPT (CFB) ─────────────────────────────

const FIN_CADENA = 0xfffffffe
const SECTOR_MAXIMO = 0xfffffffa

/**
 * Archivo compuesto de Microsoft (MS-CFB): tabla FAT, directorio y lectura de un
 * flujo por posición, siguiendo su cadena de sectores sin cargarlo entero.
 */
async function abrirCfb(lector) {
  const dañado = () => new ErrorArchivo('El PPT está dañado.')
  const h = await lector.leer(0, Math.min(512, lector.tamano))
  if (h.length < 512 || h.subarray(0, 8).toString('hex') !== 'd0cf11e0a1b11ae1')
    throw new ErrorArchivo('El contenido no corresponde a un PPT.')
  const version = h.readUInt16LE(26)
  const shift = h.readUInt16LE(30)
  if (!((version === 3 && shift === 9) || (version === 4 && shift === 12))) throw dañado()
  const ss = 1 << shift
  const porSector = ss / 4
  const sectores = Math.ceil((lector.tamano - ss) / ss)
  const posicion = (s) => (s + 1) * ss
  const nFat = h.readUInt32LE(44)
  if (nFat > Math.ceil(sectores / porSector) + 1) throw dañado()

  // Sectores de la FAT: 109 en la cabecera y el resto en la cadena DIFAT.
  const sectoresFat = []
  for (let k = 0; k < 109; k++) {
    const v = h.readUInt32LE(76 + 4 * k)
    if (v <= SECTOR_MAXIMO) sectoresFat.push(v)
  }
  let difat = h.readUInt32LE(68)
  for (let k = 0; k < h.readUInt32LE(72) && difat <= SECTOR_MAXIMO; k++) {
    const bloque = await lector.leer(posicion(difat), ss)
    for (let j = 0; j < porSector - 1; j++) {
      const v = bloque.readUInt32LE(4 * j)
      if (v <= SECTOR_MAXIMO) sectoresFat.push(v)
    }
    difat = bloque.readUInt32LE(ss - 4)
  }
  if (sectoresFat.length < nFat) throw dañado()
  const fat = new Uint32Array(nFat * porSector)
  const copiar = (bloque, tabla, desde) => {
    for (let j = 0; j < porSector; j++) tabla[desde + j] = bloque.readUInt32LE(4 * j)
  }
  for (let k = 0; k < nFat; k++) {
    copiar(await lector.leer(posicion(sectoresFat[k]), ss), fat, k * porSector)
  }

  /** Cadena de sectores desde `inicio`, con detección de ciclos. */
  const cadena = (tabla, inicio, maximo) => {
    const lista = []
    for (let s = inicio; s !== FIN_CADENA; s = tabla[s]) {
      if (s > SECTOR_MAXIMO || s >= tabla.length || lista.length >= maximo) throw dañado()
      lista.push(s)
    }
    return lista
  }

  // Directorio: entradas de 128 bytes (nombre UTF-16, tipo, sector inicial, tamaño).
  const entradas = []
  for (const s of cadena(fat, h.readUInt32LE(48), sectores)) {
    const bloque = await lector.leer(posicion(s), ss)
    for (let o = 0; o < ss; o += 128) {
      const largoNombre = bloque.readUInt16LE(o + 64)
      if (largoNombre < 2 || largoNombre > 64) continue
      entradas.push({
        nombre: bloque.toString('utf16le', o, o + largoNombre - 2),
        tipo: bloque[o + 66],
        inicio: bloque.readUInt32LE(o + 116),
        // En la versión 3 los 32 bits altos del tamaño pueden traer basura.
        tamano:
          version === 3 ? bloque.readUInt32LE(o + 120) : Number(bloque.readBigUInt64LE(o + 120)),
      })
    }
  }
  const raiz = entradas.find((e) => e.tipo === 5)
  if (!raiz) throw dañado()
  const corte = h.readUInt32LE(56)

  let mini
  const miniFlujo = async () => {
    if (mini) return mini
    const sectoresMiniFat = cadena(fat, h.readUInt32LE(60), sectores)
    const miniFat = new Uint32Array(sectoresMiniFat.length * porSector)
    for (const [k, s] of sectoresMiniFat.entries()) {
      copiar(await lector.leer(posicion(s), ss), miniFat, k * porSector)
    }
    mini = { miniFat, raiz: cadena(fat, raiz.inicio, sectores) }
    return mini
  }

  /** Flujo por nombre: tamaño y lectura por posición dentro del flujo. */
  async function flujo(nombre) {
    const e = entradas.find((x) => x.tipo === 2 && x.nombre.toLowerCase() === nombre.toLowerCase())
    if (!e) return null
    if (e.tamano < corte) {
      // Flujos pequeños: sectores de 64 bytes dentro del flujo de la raíz.
      const { miniFat, raiz: sectoresRaiz } = await miniFlujo()
      const lista = e.tamano ? cadena(miniFat, e.inicio, Math.ceil(e.tamano / 64)) : []
      const partes = []
      for (const m of lista) {
        const enRaiz = m * 64
        const s = sectoresRaiz[Math.floor(enRaiz / ss)]
        if (s === undefined) throw dañado()
        partes.push(await lector.leer(posicion(s) + (enRaiz % ss), 64))
      }
      const datos = Buffer.concat(partes).subarray(0, e.tamano)
      if (datos.length < e.tamano) throw dañado()
      return { tamano: e.tamano, leer: async (o, n) => datos.subarray(o, o + n) }
    }
    const lista = cadena(fat, e.inicio, Math.ceil(e.tamano / ss))
    if (lista.length < Math.ceil(e.tamano / ss)) throw dañado()
    return {
      tamano: e.tamano,
      async leer(o, n) {
        if (o + n > e.tamano) throw dañado()
        const partes = []
        while (n > 0) {
          const dentro = o % ss
          const tomar = Math.min(n, ss - dentro)
          partes.push(await lector.leer(posicion(lista[Math.floor(o / ss)]) + dentro, tomar))
          o += tomar
          n -= tomar
        }
        return Buffer.concat(partes)
      },
    }
  }
  return { flujo }
}

async function pptPorPartes(lector) {
  const cfb = await abrirCfb(lector)
  const documento = await cfb.flujo('PowerPoint Document')
  const usuario = await cfb.flujo('Current User')
  return {
    documento,
    usuarioActual: usuario ? await usuario.leer(0, usuario.tamano) : null,
  }
}

module.exports = { ErrorArchivo, abrirLector, pdfPorPartes, pptxPorPartes, pptPorPartes }
