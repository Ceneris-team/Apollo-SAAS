// CP-189 · Mismo dato, dos contratos: @apollo/schemas (zod) frente a la API (Ajv / class-validator).
// Uso: node divergencia-contratos.mjs <repo>   (después de pnpm build)
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const repo = path.resolve(process.argv[2])
const schemas = await import(pathToFileURL(path.join(repo, 'packages/schemas/dist/index.js')).href)
const apiReq = createRequire(path.join(repo, 'apps/api/package.json'))
const jobApi = apiReq(path.join(repo, 'apps/api/dist/jobs/job-message.schema.js'))
const { plainToInstance } = apiReq('class-transformer')
const { validateSync } = apiReq('class-validator')
const { CrearCapacitacionDto } = apiReq(path.join(repo, 'apps/api/dist/capacitaciones/crear-capacitacion.dto.js'))

const base = {
  schemaVersion: 1,
  jobId: '3f2504e0-4f89-11d3-9a0c-0305e82c3301',
  type: 'RENDER_PPT',
  payload: {},
  createdAt: '2026-12-01T10:00:00.000Z',
}
const casosJob = [
  ['Mensaje válido', base],
  ['jobId con versión 0 (no RFC)', { ...base, jobId: '3f2504e0-4f89-01d3-9a0c-0305e82c3301' }],
  ['createdAt sin hora ISO', { ...base, createdAt: 'Tue, 01 Dec 2026 10:00:00 GMT' }],
  ['createdAt fecha corta', { ...base, createdAt: '2026-12-01' }],
]
const filas = []
for (const [nombre, msg] of casosJob) {
  const zod = schemas.jobMessageSchema.safeParse(msg).success
  const api = jobApi.validarMensajeTrabajo(msg)
  filas.push({ contrato: 'JobMessage', caso: nombre, schemas_zod: zod, api: api, coincide: zod === api })
}
const capBase = { titulo: 'Inducción', descripcion: 'Curso', categoria: 'SST', duracionMinutos: 30, intentos: 2 }
const casosCap = [
  ['Capacitación válida', capBase],
  ['notaMinima con 3 decimales', { ...capBase, notaMinima: 12.345 }],
  ['duracionMinutos como texto "30"', { ...capBase, duracionMinutos: '30' }],
]
for (const [nombre, dto] of casosCap) {
  const zod = schemas.crearCapacitacionSchema.safeParse(dto).success
  const api = validateSync(plainToInstance(CrearCapacitacionDto, dto), { whitelist: true, forbidNonWhitelisted: true }).length === 0
  filas.push({ contrato: 'CrearCapacitacion', caso: nombre, schemas_zod: zod, api: api, coincide: zod === api })
}
console.table(filas)
const difs = filas.filter((f) => !f.coincide).length
console.log(`${difs} de ${filas.length} entradas reciben un resultado distinto según el contrato que se use.`)
