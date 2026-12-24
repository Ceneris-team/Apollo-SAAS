// Ejecutar con: node --test scripts/renderizar-diapositivas.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { renderizar } from './renderizar-diapositivas.mjs'

const require = createRequire(import.meta.url)
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib')
const sharp = require('sharp')
sharp.cache(false)

async function conCarpeta(accion) {
  const dir = await mkdtemp(join(tmpdir(), 'apollo-render-test-'))
  try {
    await accion(dir)
  } finally {
    if (!resolve(dir).startsWith(resolve(tmpdir()) + sep) || !dir.includes('apollo-render-test-'))
      throw new Error('Ruta temporal inválida')
    await rm(dir, { recursive: true, force: true })
  }
}

async function pdf(paginas) {
  const doc = await PDFDocument.create()
  const fuente = await doc.embedFont(StandardFonts.Helvetica)
  for (const [i, [w, h]] of paginas.entries()) {
    const p = doc.addPage([w, h])
    p.drawRectangle({
      x: 0,
      y: h - 80,
      width: w,
      height: 80,
      color: rgb(0.03, 0.34, 0.65),
    })
    p.drawText(`Seguridad ${i + 1}`, {
      x: 30,
      y: h - 140,
      size: 28,
      font: fuente,
    })
  }
  return doc.save()
}

test('genera cinco anchos WebP (960 y 5120), vista previa y texto por página', async () => {
  await conCarpeta(async (dir) => {
    const archivo = join(dir, 'original.pdf')
    await writeFile(
      archivo,
      await pdf([
        [960, 540],
        [595, 842],
      ]),
    )
    const m = await renderizar(archivo, 'pdf', join(dir, 'salida'))
    assert.equal(m.paginas, 2)
    assert.deepEqual(m.anchos, [480, 960, 1280, 2560, 5120])
    // La hoja informa la versión mayor (5120). Vertical: el alto a 5120 y el ancho proporcional.
    assert.deepEqual([m.hojas[0].ancho, m.hojas[0].alto], [5120, 2880])
    assert.equal(m.hojas[1].alto, 5120)
    assert.ok(m.hojas[1].ancho < 5120)
    assert.ok(
      m.hojas.every((h) => h.lqip.startsWith('data:image/webp;base64,') && h.lqip.length < 1000),
    )

    const archivos = (await readdir(join(dir, 'salida', 'paginas'))).sort()
    assert.deepEqual(archivos, [
      '1-1280.webp',
      '1-2560.webp',
      '1-480.webp',
      '1-5120.webp',
      '1-960.webp',
      '2-1280.webp',
      '2-2560.webp',
      '2-480.webp',
      '2-5120.webp',
      '2-960.webp',
    ])
    // La de 2560 sigue igual que antes de DEF-42 (misma rasterización y calidad).
    const zoom = await sharp(
      await readFile(join(dir, 'salida', 'paginas', '1-2560.webp')),
    ).metadata()
    assert.deepEqual([zoom.width, zoom.height], [2560, 1440])
    const densa = await sharp(
      await readFile(join(dir, 'salida', 'paginas', '1-5120.webp')),
    ).metadata()
    assert.deepEqual([densa.width, densa.height], [5120, 2880])
    // DEF-183: la de 960 px es la que se lleva un celular corriente; tiene que ser liviana.
    const celular = await readFile(join(dir, 'salida', 'paginas', '1-960.webp'))
    assert.equal((await sharp(celular).metadata()).width, 960)
    assert.ok(celular.length < 60_000, `960 px pesa ${celular.length} bytes`)

    const imagen = await readFile(join(dir, 'salida', 'paginas', '1-1280.webp'))
    const info = await sharp(imagen).metadata()
    assert.equal(info.format, 'webp')
    assert.equal(info.width, 1280)
    // La vista normal debe ser ligera para cargar rápido en 4G.
    const bytes = imagen.length
    assert.ok(bytes < 150_000, `1280 px pesa ${bytes} bytes`)

    const texto = JSON.parse(await readFile(join(dir, 'salida', 'texto.json'), 'utf8'))
    assert.match(texto.paginas[1], /Seguridad 2/)
  })
})

test('DEF-42: sin presupuesto para la pasada densa, el documento sale con los anchos de siempre', async () => {
  await conCarpeta(async (dir) => {
    const archivo = join(dir, 'original.pdf')
    await writeFile(archivo, await pdf([[960, 540]]))
    const m = await renderizar(archivo, 'pdf', join(dir, 'salida'), { presupuestoDenso: 0 })
    // Sin la pasada densa: el visor amplía con la de 2560, como antes de DEF-42.
    assert.deepEqual(m.anchos, [480, 960, 1280, 2560])
    assert.equal(m.hojas[0].densa, false)
    assert.deepEqual([m.hojas[0].ancho, m.hojas[0].alto], [2560, 1440])
    const archivos = await readdir(join(dir, 'salida', 'paginas'))
    assert.ok(!archivos.some((n) => n.endsWith('-5120.webp')))
  })
})

test('DEF-42: el corte es por página, no por documento: las primeras traen la de 5120 px', async () => {
  await conCarpeta(async (dir) => {
    const archivo = join(dir, 'original.pdf')
    await writeFile(
      archivo,
      await pdf([
        [960, 540],
        [960, 540],
        [960, 540],
      ]),
    )
    // Presupuesto mínimo: la primera página entra (el gasto arranca en 0) y las
    // demás ya no. Antes del arreglo, pasado el corte ninguna página la tenía.
    const m = await renderizar(archivo, 'pdf', join(dir, 'salida'), { presupuestoDenso: 1 })
    assert.deepEqual(
      m.hojas.map((h) => h.densa),
      [true, false, false],
    )
    // La unión de anchos avisa que la densa existe; `densa` dice en qué páginas.
    assert.deepEqual(m.anchos, [480, 960, 1280, 2560, 5120])
    assert.deepEqual([m.hojas[0].ancho, m.hojas[0].alto], [5120, 2880])
    assert.deepEqual([m.hojas[1].ancho, m.hojas[1].alto], [2560, 1440])
    const archivos = (await readdir(join(dir, 'salida', 'paginas'))).filter((n) =>
      n.endsWith('-5120.webp'),
    )
    assert.deepEqual(archivos, ['1-5120.webp'])
    // Las páginas sin la densa conservan los anchos de siempre, completos.
    for (const n of [2, 3])
      for (const a of [480, 960, 1280, 2560])
        assert.ok((await readFile(join(dir, 'salida', 'paginas', `${n}-${a}.webp`))).length > 0)
  })
})

test('rechaza un PDF dañado con un mensaje claro', async () => {
  await conCarpeta(async (dir) => {
    const archivo = join(dir, 'original.pdf')
    await writeFile(archivo, Buffer.from('%PDF-1.7 esto no es un pdf'))
    await assert.rejects(renderizar(archivo, 'pdf', join(dir, 'salida')), /dañado o protegido/)
  })
})

test('informa si falta LibreOffice para convertir presentaciones', async () => {
  await conCarpeta(async (dir) => {
    const archivo = join(dir, 'original.pptx')
    await writeFile(archivo, Buffer.from('PK'))
    const anterior = process.env.SOFFICE_PATH
    process.env.SOFFICE_PATH = join(dir, 'no-existe-soffice')
    try {
      await assert.rejects(
        renderizar(archivo, 'pptx', join(dir, 'salida')),
        /LibreOffice\) no está instalado/,
      )
    } finally {
      if (anterior === undefined) delete process.env.SOFFICE_PATH
      else process.env.SOFFICE_PATH = anterior
    }
  })
})
