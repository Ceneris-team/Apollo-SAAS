/* Proceso aislado: el parsing no bloquea el hilo HTTP de Nest. No ejecuta macros. */
const fs = require('node:fs/promises')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const { PDFDocument } = require('pdf-lib')
const JSZip = require('jszip')
const CFB = require('cfb')
const { XMLParser, XMLValidator } = require('fast-xml-parser')
function xmlSeguro(xml) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml) || XMLValidator.validate(xml) !== true)
    throw new Error('El PPTX contiene XML inválido.')
  return new XMLParser({
    ignoreAttributes: false,
    removeNSPrefix: true,
    processEntities: false,
  }).parse(xml)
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
    }
  }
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
    // Rechazar archivos comprimidos desproporcionados antes de descomprimirlos.
    let expandido = 0
    for (const archivo of Object.values(zip.files)) {
      const bytes = archivo._data?.uncompressedSize || 0
      expandido += bytes
      if (bytes > 256 * 1024 * 1024 || expandido > 2_000_000_000)
        throw new Error('El PPTX excede el límite de contenido descomprimido seguro.')
    }
    const entrada = zip.file('ppt/presentation.xml')
    if (
      !entrada ||
      !zip.file('[Content_Types].xml') ||
      !zip.file('ppt/_rels/presentation.xml.rels')
    )
      throw new Error('El contenido no corresponde a una presentación PPTX.')
    const presentation = xmlSeguro(await entrada.async('string')).presentation
    const slideIds = presentation?.sldIdLst?.sldId
    const ids = !slideIds ? [] : Array.isArray(slideIds) ? slideIds : [slideIds]
    const diapositivas = ids.length
    if (!diapositivas) throw new Error('La presentación no contiene diapositivas.')
    const slides = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    if (slides.length < diapositivas) throw new Error('Faltan diapositivas en el PPTX.')
    for (const nombre of slides) {
      const slide = xmlSeguro(await zip.file(nombre).async('string'))
      if (!slide.sld) throw new Error('Una diapositiva del PPTX no es válida.')
    }
    return { formato: 'PPTX', diapositivas }
  }
  if (extension === 'ppt') {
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
    if (!stream?.content || !current?.content)
      throw new Error('El PPT no tiene una estructura de PowerPoint válida o está cifrado.')
    const user = Buffer.from(current.content)
    if (user.length < 16 || user.readUInt32LE(12) === 0xf3d1c4df)
      throw new Error('El PPT está protegido con contraseña o incompleto.')
    const documento = Buffer.from(stream.content)
    let offset = 0,
      registros = 0,
      tieneDocumento = false
    while (offset + 8 <= documento.length) {
      const tipo = documento.readUInt16LE(offset + 2)
      const largo = documento.readUInt32LE(offset + 4)
      if (offset + 8 + largo > documento.length) throw new Error('El PPT está truncado o dañado.')
      if (tipo === 1000) tieneDocumento = true
      offset += 8 + largo
      registros++
    }
    if (!registros || !tieneDocumento || offset !== documento.length)
      throw new Error('El PPT no contiene un documento válido.')
    // No contar registros de versiones históricas como diapositivas actuales.
    return { formato: 'PPT', estructuraValidada: true }
  }
  throw new Error('Formato no permitido.')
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
