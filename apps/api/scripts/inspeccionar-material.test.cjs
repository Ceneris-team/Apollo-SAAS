const { test } = require('node:test')
const assert = require('node:assert/strict')
const { mkdtemp, writeFile, rm } = require('node:fs/promises')
const { tmpdir } = require('node:os')
const { join, resolve, sep } = require('node:path')
const { PDFDocument } = require('pdf-lib')
const { inspeccionar } = require('./inspeccionar-material.cjs')

async function archivo(bytes, extension, accion) {
  const dir = await mkdtemp(join(tmpdir(), 'apollo-parser-test-'))
  try {
    const ruta = join(dir, `original.${extension}`)
    await writeFile(ruta, bytes)
    await accion(ruta)
  } finally {
    if (!resolve(dir).startsWith(resolve(tmpdir()) + sep) || !dir.includes('apollo-parser-test-'))
      throw new Error('Ruta temporal inválida')
    await rm(dir, { recursive: true, force: true })
  }
}
test('extrae páginas de un PDF real', async () => {
  const doc = await PDFDocument.create()
  doc.addPage()
  doc.addPage()
  await archivo(await doc.save(), 'pdf', async (ruta) => {
    const resultado = await inspeccionar(ruta, 'pdf')
    assert.equal(resultado.paginas, 2)
  })
})
test('rechaza texto renombrado a PDF', async () => {
  await archivo('Esto no es un PDF', 'pdf', (ruta) => assert.rejects(inspeccionar(ruta, 'pdf')))
})
test('rechaza un PDF truncado aunque conserve su cabecera', async () => {
  await archivo('%PDF-1.7\nobj roto', 'pdf', (ruta) => assert.rejects(inspeccionar(ruta, 'pdf')))
})
test('rechaza texto renombrado a PPT', async () => {
  await archivo('Esto no es un PPT', 'ppt', (ruta) => assert.rejects(inspeccionar(ruta, 'ppt')))
})
test('rechaza un ZIP que no es una presentación PPTX', async () => {
  const JSZip = require('jszip')
  const zip = new JSZip()
  zip.file('texto.txt', 'archivo')
  await archivo(await zip.generateAsync({ type: 'nodebuffer' }), 'pptx', (ruta) =>
    assert.rejects(inspeccionar(ruta, 'pptx')),
  )
})
