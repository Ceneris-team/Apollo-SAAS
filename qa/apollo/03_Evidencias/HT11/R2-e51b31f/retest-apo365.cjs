const assert = require('node:assert/strict')
const { createHash, randomUUID } = require('node:crypto')
const { createRequire } = require('node:module')
const { readFile, writeFile } = require('node:fs/promises')
const { setTimeout: sleep } = require('node:timers/promises')

const dep = createRequire('/repo/apps/api/package.json')
const { PrismaService } = dep('./dist/prisma/prisma.service')
const { claveImagen } = dep('./dist/materiales/render')
const {
  S3Client, CreateBucketCommand, PutObjectCommand, GetObjectCommand, ListObjectsV2Command,
} = dep('@aws-sdk/client-s3')
const { SQSClient, CreateQueueCommand } = dep('@aws-sdk/client-sqs')
const sharp = dep('sharp')
const s3 = new S3Client({ requestChecksumCalculation: 'WHEN_REQUIRED' })
const Bucket = process.env.S3_MATERIALES_BUCKET
const sqs = new SQSClient({})
const log = (record) => console.log(JSON.stringify(record))

async function run() {
  if (process.argv[2] === 'init') {
    const result = await s3.send(new CreateBucketCommand({ Bucket })).catch((error) => {
      if (error.name !== 'BucketAlreadyOwnedByYou') throw error
      return error
    })
    const { S3Almacen } = dep('./dist/materiales/s3.almacen')
    const probe = 'qa-diagnostico/prueba-sse.ppt'
    await new S3Almacen().subir(probe, '/qa/qa-50-diapositivas.ppt',
      'application/octet-stream', 'private')
    const stored = await s3.send(new GetObjectCommand({ Bucket, Key: probe }))
    const bytes = Buffer.from(await stored.Body.transformToByteArray())
    assert.deepEqual(bytes, await readFile('/qa/qa-50-diapositivas.ppt'))
    log({ comprobacion: 'Escritura SSE-S3 y lectura con S3Almacen', resultado: 'PASA' })
    const queue = await sqs.send(new CreateQueueCommand({ QueueName: 'apo365-r2' }))
    log({ bucket: Bucket, s3: result.$metadata.httpStatusCode, bucketExistente: result.name === 'BucketAlreadyOwnedByYou', cola: queue.QueueUrl })
    return
  }

  const db = new PrismaService()
  try {
    const fixture = await readFile('/qa/qa-50-diapositivas.ppt')
    const checksum = createHash('sha256').update(fixture).digest('base64')
    const { tenant, user, course } = await db.withTenantContext(null, true, async () => {
      const suffix = Date.now().toString().slice(-10)
      const tenant = await db.empresa.create({ data: {
        razonSocial: 'QA APO-365 R2', ruc: '9' + suffix, subdominio: 'qa-apo365-' + suffix,
      } })
      const user = await db.usuario.create({ data: {
        empresaId: tenant.id, nombres: 'Prueba', apellidos: 'APO365',
        usuario: 'qaapo365', rol: 'ADMINISTRADOR_EMPRESA', passwordHash: 'cuenta-de-prueba-sin-acceso',
        debeCambiarPassword: true,
      } })
      const course = await db.capacitacion.create({ data: {
        empresaId: tenant.id, creadoPorId: user.id, titulo: 'Prueba APO-365 R2',
        descripcion: 'Datos ficticios', categoria: 'QA', duracionMinutos: 5, intentos: 1,
      } })
      return { tenant, user, course }
    })
    const id = randomUUID()
    const key = 'empresas/' + tenant.id + '/capacitaciones/' + course.id + '/' + id + '.ppt'
    const started = performance.now()
    const put = await s3.send(new PutObjectCommand({ Bucket, Key: key, Body: fixture }))
    assert.equal(put.$metadata.httpStatusCode, 200)
    await db.withTenantContext(null, true, () => db.materialCapacitacion.create({ data: {
      id, empresaId: tenant.id, capacitacionId: course.id, creadoPorId: user.id, clienteId: randomUUID(),
      nombre: 'qa-50-diapositivas.ppt', bytes: fixture.length, extension: 'ppt',
      metadatos: { formato: 'PPT', estructuraValidada: true },
      claveS3: key, hashes: [checksum], estado: 'LISTO', renderEstado: 'PENDIENTE',
    } }))
    log({ evento: 'carga_registrada', id, bucket: Bucket, sha256: Buffer.from(checksum, 'base64').toString('hex') })

    let current
    let previous
    do {
      current = await db.withTenantContext(null, true,
        () => db.materialCapacitacion.findUniqueOrThrow({ where: { id } }))
      if (current.renderEstado !== previous) {
        previous = current.renderEstado
        log({ evento: 'estado', estado: current.renderEstado, motivo: current.renderMotivo,
          segundos: +((performance.now() - started) / 1000).toFixed(3), intentos: current.renderIntentos })
      }
      if (['LISTO', 'ERROR'].includes(current.renderEstado)) break
      await sleep(300)
    } while (performance.now() - started < 225_000)

    const elapsed = +((performance.now() - started) / 1000).toFixed(3)
    assert.equal(current.renderEstado, 'LISTO', current.renderMotivo || 'El render no terminó')
    assert.equal(current.render.paginas, 50)
    assert.deepEqual(current.render.anchos, [480, 1280, 2560])
    const prefix = current.render.prefijo
    const objects = await s3.send(new ListObjectsV2Command({ Bucket, Prefix: prefix }))
    const expectedImages = []
    for (let n = 1; n <= 50; n++) {
      for (const width of [480, 1280, 2560]) expectedImages.push(claveImagen(prefix, n, width))
    }
    assert.deepEqual(objects.Contents.map((o) => o.Key).sort(), [...expectedImages, prefix + 'texto.json'].sort())
    assert.ok(objects.Contents.every((o) => o.Size > 0))

    async function getObject(Key) {
      const { Body } = await s3.send(new GetObjectCommand({ Bucket, Key }))
      return Buffer.from(await Body.transformToByteArray())
    }
    const text = await getObject(prefix + 'texto.json')
    assert.deepEqual(JSON.parse(text).paginas,
      Array.from({ length: 50 }, (_, i) => 'QA APO-365 pagina ' + (i + 1)))
    await writeFile('/qa/texto.json', text)
    for (const Key of expectedImages) {
      const image = await getObject(Key)
      const { format, width } = await sharp(image).metadata()
      const [page, expectedWidth] = Key.slice(prefix.length).split(/[.-]/).map(Number)
      assert.equal(format, 'webp')
      assert.equal(width, expectedWidth)
      if ([1, 50].includes(page) && expectedWidth === 1280) {
        await sharp(image).png().toFile('/qa/diapositiva-' + page + '.png')
      }
    }
    log({ resultado: elapsed < 180 ? 'PASA' : 'FALLA', segundos: elapsed, limite: 180,
      paginas: current.render.paginas, textos_validados: 50, webp_validados: expectedImages.length,
      intentos: current.renderIntentos, bucket: Bucket, id })
    assert.ok(elapsed < 180, 'Excedió los 180 segundos')
  } finally {
    await db.$disconnect()
  }
}

run().catch((error) => {
  console.error(error)
  process.exitCode = 1
}).finally(() => {
  s3.destroy()
  sqs.destroy()
})


