/* Proceso aislado: el parsing no bloquea el hilo HTTP de Nest. No ejecuta macros. */
const fs = require('node:fs/promises')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const { PDFDocument } = require('pdf-lib')
const JSZip = require('jszip')
const CFB = require('cfb')
const { XMLParser, XMLValidator } = require('fast-xml-parser')
const {
  abrirLector,
  pdfPorPartes,
  pptPorPartes,
  pptxPorPartes,
} = require('./inspeccion-por-partes.cjs')

/**
 * DEF-39: hasta este tamaño el documento se verifica en memoria; por encima, por
 * partes (fs.readFile no lee más de 2 GiB y el contenedor tiene 1 GiB de RAM).
 * INSPECCION_LIMITE_MEMORIA solo existe para las pruebas.
 */
const limiteEnMemoria = () => Number(process.env.INSPECCION_LIMITE_MEMORIA) || 200 * 1024 * 1024

/** XML que se descomprime y analiza (presentación y diapositivas). */
const MAX_XML_PPTX = 256 * 1024 * 1024
/**
 * Contenido descomprimido que puede declarar un PPTX además de su propio tamaño:
 * los videos se guardan casi sin comprimir, una bomba ZIP declara mucho más.
 */
const MAX_EXPANSION_PPTX = 2_000_000_000
function xmlSeguro(xml) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml) || XMLValidator.validate(xml) !== true)
    throw new Error('El PPTX contiene XML inválido.')
  return new XMLParser({
    ignoreAttributes: false,
    removeNSPrefix: true,
    processEntities: false,
  }).parse(xml)
}

/** El archivo ya leído, con la misma interfaz que el lector por partes. */
function lectorEnMemoria(datos) {
  return {
    tamano: datos.length,
    leer: async (posicion, largo) => datos.subarray(posicion, posicion + largo),
    cerrar: async () => {},
  }
}

async function inspeccionar(ruta, extension) {
  if (extension === 'mp4' || extension === 'mov') {
    const probe = process.env.FFPROBE_PATH || 'ffprobe'
    let salida
    try {
      salida = await promisify(execFile)(
        probe,
        [
          '-v',
          'error',
          '-protocol_whitelist',
          'file',
          '-show_format',
          '-show_streams',
          '-of',
          'json',
          ruta,
        ],
        { timeout: 120000, maxBuffer: 2 * 1024 * 1024, windowsHide: true },
      )
    } catch (e) {
      if (e.code === 'ENOENT')
        throw new Error(
          'El procesador de videos no está instalado (ffprobe). Contacta al administrador.',
        )
      throw new Error('El video está dañado o no puede leerse.')
    }
    const data = JSON.parse(salida.stdout)
    const video = data.streams?.find((s) => s.codec_type === 'video')
    const duracion = Number(data.format?.duration)
    if (
      !data.format?.format_name?.split(',').some((f) => ['mov', 'mp4'].includes(f)) ||
      !video ||
      !video.codec_name ||
      !Number.isFinite(duracion) ||
      duracion <= 0 ||
      salida.stderr.trim()
    ) {
      throw new Error('El archivo no contiene un video MP4/MOV válido y legible.')
    }
    return {
      formato: extension.toUpperCase(),
      duracionSegundos: duracion,
      ancho: video.width ?? 0,
      alto: video.height ?? 0,
      codec: video.codec_name,
      tieneAudio: data.streams.some((stream) => stream.codec_type === 'audio'),
    }
  }
  if (!['pdf', 'pptx', 'ppt'].includes(extension)) throw new Error('Formato no permitido.')
  const { size } = await fs.stat(ruta)
  if (size > limiteEnMemoria()) return inspeccionarPorPartes(ruta, extension)

  const datos = await fs.readFile(ruta)
  if (extension === 'pdf') {
    if (!datos.subarray(0, 1024).includes(Buffer.from('%PDF-')))
      throw new Error('El contenido no corresponde a un PDF.')
    let pdf
    try {
      pdf = await PDFDocument.load(datos, { throwOnInvalidObject: true })
    } catch {
      throw new Error(
        'El PDF está dañado o protegido con contraseña. Sube una copia sin protección.',
      )
    }
    const paginas = pdf.getPageCount()
    if (paginas < 1) throw new Error('El PDF no contiene páginas.')
    return { formato: 'PDF', paginas }
  }
  if (extension === 'pptx') {
    let zip
    try {
      zip = await JSZip.loadAsync(datos)
    } catch {
      throw new Error('El PPTX está dañado o protegido con contraseña.')
    }
    // DEF-63: JSZip lee el tamaño descomprimido como entero de 32 bits con signo
    // (un PPTX que declara 5 GB sumaba un número negativo). Los tamaños salen del
    // directorio central con la misma lectura que el camino por partes (incluye ZIP64).
    let tamanos
    try {
      ;({ tamanos } = await pptxPorPartes(lectorEnMemoria(datos)))
    } catch {
      throw new Error('El PPTX está dañado o protegido con contraseña.')
    }
    return validarPptx(
      {
        tamanos,
        leerTexto: (nombre) => zip.file(nombre).async('string'),
      },
      size,
    )
  }
  if (datos.subarray(0, 8).toString('hex') !== 'd0cf11e0a1b11ae1')
    throw new Error('El contenido no corresponde a un PPT.')
  let cfb
  try {
    cfb = CFB.read(datos, { type: 'buffer' })
  } catch {
    throw new Error('El PPT está dañado.')
  }
  const stream = CFB.find(cfb, 'PowerPoint Document')
  const current = CFB.find(cfb, 'Current User')
  const documento = stream?.content ? Buffer.from(stream.content) : null
  return validarPpt({
    documento: documento && {
      tamano: documento.length,
      leer: async (o, n) => documento.subarray(o, o + n),
    },
    usuarioActual: current?.content ? Buffer.from(current.content) : null,
  })
}

/** DEF-39: documentos grandes, leyendo solo las partes necesarias del archivo. */
async function inspeccionarPorPartes(ruta, extension) {
  const lector = await abrirLector(ruta)
  try {
    if (extension === 'pdf') return await pdfPorPartes(lector)
    if (extension === 'pptx') return await validarPptx(await pptxPorPartes(lector), lector.tamano)
    return await validarPpt(await pptPorPartes(lector))
  } finally {
    await lector.cerrar()
  }
}

/**
 * Reglas del PPTX, iguales en memoria y por partes. `tamanos`: contenido
 * descomprimido de cada archivo interno; `leerTexto`: descomprime uno.
 */
async function validarPptx({ tamanos, leerTexto }, tamanoArchivo) {
  // Rechazar archivos comprimidos desproporcionados antes de descomprimirlos.
  let expandido = 0
  for (const bytes of tamanos.values()) expandido += bytes
  if (expandido > tamanoArchivo + MAX_EXPANSION_PPTX)
    throw new Error('El PPTX excede el límite de contenido descomprimido seguro.')
  const leerXml = async (nombre) => {
    if (tamanos.get(nombre) > MAX_XML_PPTX)
      throw new Error('El PPTX excede el límite de contenido descomprimido seguro.')
    return xmlSeguro(await leerTexto(nombre))
  }
  if (
    !tamanos.has('ppt/presentation.xml') ||
    !tamanos.has('[Content_Types].xml') ||
    !tamanos.has('ppt/_rels/presentation.xml.rels')
  )
    throw new Error('El contenido no corresponde a una presentación PPTX.')
  const presentation = (await leerXml('ppt/presentation.xml')).presentation
  const slideIds = presentation?.sldIdLst?.sldId
  const ids = !slideIds ? [] : Array.isArray(slideIds) ? slideIds : [slideIds]
  const diapositivas = ids.length
  if (!diapositivas) throw new Error('La presentación no contiene diapositivas.')
  const slides = [...tamanos.keys()].filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
  if (slides.length < diapositivas) throw new Error('Faltan diapositivas en el PPTX.')
  for (const nombre of slides) {
    if (!(await leerXml(nombre)).sld) throw new Error('Una diapositiva del PPTX no es válida.')
  }
  return { formato: 'PPTX', diapositivas }
}

/**
 * Reglas del PPT, iguales en memoria y por partes: «Current User» sin cifrar y
 * registros de primer nivel de «PowerPoint Document» completos, con el documento
 * (tipo 1000). Solo se leen los encabezados de 8 bytes: los registros grandes se
 * saltan sin cargarlos.
 */
async function validarPpt({ documento, usuarioActual }) {
  if (!documento || !usuarioActual)
    throw new Error('El PPT no tiene una estructura de PowerPoint válida o está cifrado.')
  if (usuarioActual.length < 16 || usuarioActual.readUInt32LE(12) === 0xf3d1c4df)
    throw new Error('El PPT está protegido con contraseña o incompleto.')
  let offset = 0,
    registros = 0,
    tieneDocumento = false
  while (offset + 8 <= documento.tamano) {
    const cabecera = await documento.leer(offset, 8)
    const tipo = cabecera.readUInt16LE(2)
    const largo = cabecera.readUInt32LE(4)
    if (offset + 8 + largo > documento.tamano) throw new Error('El PPT está truncado o dañado.')
    if (tipo === 1000) tieneDocumento = true
    offset += 8 + largo
    registros++
  }
  if (!registros || !tieneDocumento || offset !== documento.tamano)
    throw new Error('El PPT no contiene un documento válido.')
  // No contar registros de versiones históricas como diapositivas actuales.
  return { formato: 'PPT', estructuraValidada: true }
}

if (require.main === module) {
  inspeccionar(process.argv[2], process.argv[3]).then(
    (metadatos) => process.stdout.write(JSON.stringify({ ok: true, metadatos })),
    (error) => {
      process.stdout.write(JSON.stringify({ ok: false, motivo: error.message }))
    },
  )
}
module.exports = { inspeccionar }
