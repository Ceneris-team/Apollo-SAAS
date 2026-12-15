/*
 * DEF-39: el camino «por partes» (documentos grandes) se prueba con archivos
 * pequeños bajando el límite en memoria a 1 byte; cada caso se compara con el
 * resultado del camino en memoria, que debe ser el mismo.
 */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { mkdtemp, writeFile, rm } = require('node:fs/promises')
const { tmpdir } = require('node:os')
const { join, resolve, sep } = require('node:path')
const zlib = require('node:zlib')
const { PDFDocument } = require('pdf-lib')
const JSZip = require('jszip')
const CFB = require('cfb')
const { inspeccionar } = require('./inspeccionar-material.cjs')

async function conArchivo(bytes, extension, accion) {
  const dir = await mkdtemp(join(tmpdir(), 'apollo-partes-test-'))
  // Solo se borra la carpeta temporal recién creada.
  const temporalValida =
    resolve(dir).startsWith(resolve(tmpdir()) + sep) && dir.includes('apollo-partes-test-')
  try {
    const ruta = join(dir, `original.${extension}`)
    await writeFile(ruta, bytes)
    return await accion(ruta)
  } finally {
    if (temporalValida) await rm(dir, { recursive: true, force: true })
  }
}

/** Inspecciona el mismo archivo en memoria y por partes. */
async function ambos(bytes, extension) {
  return conArchivo(bytes, extension, async (ruta) => {
    const resultado = async (limite) => {
      process.env.INSPECCION_LIMITE_MEMORIA = limite
      try {
        return { ok: await inspeccionar(ruta, extension) }
      } catch (e) {
        return { error: e.message }
      } finally {
        delete process.env.INSPECCION_LIMITE_MEMORIA
      }
    }
    return { enMemoria: await resultado(''), porPartes: await resultado('1') }
  })
}

const pdf = async (paginas, opciones) => {
  const doc = await PDFDocument.create()
  for (let i = 0; i < paginas; i++) doc.addPage()
  return Buffer.from(await doc.save(opciones))
}

test('PDF con flujo XRef (objetos comprimidos): mismas páginas por partes', async () => {
  const r = await ambos(await pdf(3), 'pdf')
  assert.deepEqual(r.porPartes, { ok: { formato: 'PDF', paginas: 3 } })
  assert.deepEqual(r.porPartes, r.enMemoria)
})

test('PDF con tabla xref clásica: mismas páginas por partes', async () => {
  const r = await ambos(await pdf(2, { useObjectStreams: false }), 'pdf')
  assert.deepEqual(r.porPartes, { ok: { formato: 'PDF', paginas: 2 } })
})

test('PDF truncado o con startxref roto se rechaza sin leerlo entero', async () => {
  const bueno = await pdf(1, { useObjectStreams: false })
  const truncado = bueno.subarray(0, bueno.length - 40)
  assert.match((await ambos(truncado, 'pdf')).porPartes.error, /dañado|incompleto/)
  const roto = Buffer.from(
    bueno.toString('latin1').replace(/startxref\s+\d+/, 'startxref\n7'),
    'latin1',
  )
  assert.match((await ambos(roto, 'pdf')).porPartes.error, /dañado|incompleto/)
  assert.match((await ambos('Esto no es un PDF', 'pdf')).porPartes.error, /no corresponde/)
})

const CONTENT_TYPES = '<?xml version="1.0"?><Types xmlns="x"/>'
const RELS = '<?xml version="1.0"?><Relationships xmlns="x"/>'
const presentacion = (n) =>
  `<?xml version="1.0"?><p:presentation xmlns:p="p"><p:sldIdLst>${Array.from(
    { length: n },
    (_, i) => `<p:sldId id="${256 + i}"/>`,
  ).join('')}</p:sldIdLst></p:presentation>`
const SLIDE = '<?xml version="1.0"?><p:sld xmlns:p="p"><p:cSld/></p:sld>'

function archivosPptx(diapositivas, slides = diapositivas) {
  const archivos = {
    '[Content_Types].xml': CONTENT_TYPES,
    'ppt/_rels/presentation.xml.rels': RELS,
    'ppt/presentation.xml': presentacion(diapositivas),
    // Un «video» incrustado: no se descomprime ni se lee.
    'ppt/media/video1.mp4': Buffer.alloc(50_000, 7),
  }
  for (let i = 1; i <= slides; i++) archivos[`ppt/slides/slide${i}.xml`] = SLIDE
  return archivos
}

async function pptx(archivos, compression = 'DEFLATE') {
  const zip = new JSZip()
  for (const [nombre, contenido] of Object.entries(archivos)) zip.file(nombre, contenido)
  return zip.generateAsync({ type: 'nodebuffer', compression })
}

/** ZIP64 hecho a mano (JSZip no lo escribe): tamaños y posiciones en el campo extra 0x0001. */
function zip64(archivos) {
  const locales = []
  const centrales = []
  let posicion = 0
  for (const [nombre, contenido] of Object.entries(archivos)) {
    const datos = Buffer.from(contenido)
    const comprimido = zlib.deflateRawSync(datos)
    const nombreB = Buffer.from(nombre)
    const crc = zlib.crc32(datos)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(45, 4)
    local.writeUInt16LE(8, 8)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(comprimido.length, 18)
    local.writeUInt32LE(datos.length, 22)
    local.writeUInt16LE(nombreB.length, 26)
    locales.push(local, nombreB, comprimido)
    const extra = Buffer.alloc(28)
    extra.writeUInt16LE(0x0001, 0)
    extra.writeUInt16LE(24, 2)
    extra.writeBigUInt64LE(BigInt(datos.length), 4)
    extra.writeBigUInt64LE(BigInt(comprimido.length), 12)
    extra.writeBigUInt64LE(BigInt(posicion), 20)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(45, 4)
    central.writeUInt16LE(45, 6)
    central.writeUInt16LE(8, 10)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(0xffffffff, 20)
    central.writeUInt32LE(0xffffffff, 24)
    central.writeUInt16LE(nombreB.length, 28)
    central.writeUInt16LE(extra.length, 30)
    central.writeUInt32LE(0xffffffff, 42)
    centrales.push(central, nombreB, extra)
    posicion += 30 + nombreB.length + comprimido.length
  }
  const directorio = Buffer.concat(centrales)
  const total = Object.keys(archivos).length
  const fin64 = Buffer.alloc(56)
  fin64.writeUInt32LE(0x06064b50, 0)
  fin64.writeBigUInt64LE(44n, 4)
  fin64.writeUInt16LE(45, 12)
  fin64.writeUInt16LE(45, 14)
  fin64.writeBigUInt64LE(BigInt(total), 24)
  fin64.writeBigUInt64LE(BigInt(total), 32)
  fin64.writeBigUInt64LE(BigInt(directorio.length), 40)
  fin64.writeBigUInt64LE(BigInt(posicion), 48)
  const localizador = Buffer.alloc(20)
  localizador.writeUInt32LE(0x07064b50, 0)
  localizador.writeBigUInt64LE(BigInt(posicion + directorio.length), 8)
  localizador.writeUInt32LE(1, 16)
  const fin = Buffer.alloc(22)
  fin.writeUInt32LE(0x06054b50, 0)
  fin.writeUInt16LE(0xffff, 8)
  fin.writeUInt16LE(0xffff, 10)
  fin.writeUInt32LE(0xffffffff, 12)
  fin.writeUInt32LE(0xffffffff, 16)
  return Buffer.concat([...locales, directorio, fin64, localizador, fin])
}

test('PPTX comprimido y sin comprimir: mismas diapositivas por partes', async () => {
  for (const compresion of ['DEFLATE', 'STORE']) {
    const r = await ambos(await pptx(archivosPptx(2), compresion), 'pptx')
    assert.deepEqual(r.porPartes, { ok: { formato: 'PPTX', diapositivas: 2 } })
    assert.deepEqual(r.porPartes, r.enMemoria)
  }
})

test('PPTX en ZIP64 (archivos de más de 4 GB)', async () => {
  const r = await ambos(zip64(archivosPptx(3)), 'pptx')
  assert.deepEqual(r.porPartes, { ok: { formato: 'PPTX', diapositivas: 3 } })
})

test('PPTX con diapositivas faltantes o datos alterados se rechaza', async () => {
  const faltan = await ambos(await pptx(archivosPptx(3, 2)), 'pptx')
  assert.equal(faltan.porPartes.error, 'Faltan diapositivas en el PPTX.')
  assert.deepEqual(faltan.porPartes, faltan.enMemoria)

  const alterado = Buffer.from(await pptx(archivosPptx(1), 'STORE'))
  const i = alterado.indexOf('<p:cSld/>')
  alterado.write('<p:cSlX/>', i)
  assert.match((await ambos(alterado, 'pptx')).porPartes.error, /dañado/)
})

test('un video grande dentro del PPTX no lo hace pasar por bomba ZIP', async () => {
  // El video declara su tamaño real (casi sin compresión): no cuenta como expansión sospechosa.
  const archivos = archivosPptx(1)
  archivos['ppt/media/video1.mp4'] = require('node:crypto').randomBytes(300_000)
  const r = await ambos(await pptx(archivos), 'pptx')
  assert.deepEqual(r.porPartes, { ok: { formato: 'PPTX', diapositivas: 1 } })
})

test('DEF-63: un PPTX pequeño que declara más de 2 GiB descomprimidos se rechaza en los dos caminos', async () => {
  const datos = await pptx(archivosPptx(1), 'STORE')
  // Bomba ZIP (CP-415): el «video» declara ~4,2 GB descomprimidos en el directorio
  // central. Un tamaño ≥ 2^31 es el que JSZip leía como negativo.
  const bomba = Buffer.from(datos)
  const nombre = Buffer.from('ppt/media/video1.mp4')
  let i = bomba.length - 22
  while (bomba.readUInt32LE(i) !== 0x06054b50) i--
  let c = bomba.readUInt32LE(i + 16)
  while (!bomba.subarray(c + 46, c + 46 + nombre.length).equals(nombre)) {
    c += 46 + bomba.readUInt16LE(c + 28) + bomba.readUInt16LE(c + 30) + bomba.readUInt16LE(c + 32)
  }
  bomba.writeUInt32LE(0xfa000000, c + 24) // ~4,2 GB descomprimidos
  const r = await ambos(bomba, 'pptx')
  assert.match(r.enMemoria.error ?? '', /descomprimido seguro/)
  assert.match(r.porPartes.error ?? '', /descomprimido seguro/)
})

/** PPT mínimo: «Current User» y un registro Document (tipo 1000) de `largo` bytes. */
function ppt(largo, { cifrado = false } = {}) {
  const usuario = Buffer.alloc(20)
  usuario.writeUInt32LE(cifrado ? 0xf3d1c4df : 0xe391c05f, 12)
  const documento = Buffer.alloc(8 + largo)
  documento.writeUInt16LE(0x000f, 0)
  documento.writeUInt16LE(1000, 2)
  documento.writeUInt32LE(largo, 4)
  const cfb = CFB.utils.cfb_new()
  CFB.utils.cfb_add(cfb, '/Current User', usuario)
  CFB.utils.cfb_add(cfb, '/PowerPoint Document', documento)
  return Buffer.from(CFB.write(cfb, { type: 'buffer' }))
}

test('PPT con flujo pequeño (mini FAT) y grande (FAT): igual que en memoria', async () => {
  for (const largo of [16, 200_000]) {
    const r = await ambos(ppt(largo), 'ppt')
    assert.deepEqual(r.porPartes, { ok: { formato: 'PPT', estructuraValidada: true } })
    assert.deepEqual(r.porPartes, r.enMemoria)
  }
})

test('PPT cifrado, truncado o que no es PPT se rechaza por partes', async () => {
  const cifrado = await ambos(ppt(16, { cifrado: true }), 'ppt')
  assert.equal(cifrado.porPartes.error, 'El PPT está protegido con contraseña o incompleto.')
  const truncado = ppt(200_000).subarray(0, 100_000)
  assert.match((await ambos(truncado, 'ppt')).porPartes.error, /dañado|truncado/)
  assert.match((await ambos('Esto no es un PPT', 'ppt')).porPartes.error, /no corresponde/)
})
