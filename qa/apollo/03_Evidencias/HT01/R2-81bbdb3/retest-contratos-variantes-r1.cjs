const assert = require('node:assert/strict');
const path = require('node:path');
const { createRequire } = require('node:module');

const apiRequire = createRequire(path.resolve('apps/api/package.json'));
const { Logger, BadRequestException } = apiRequire('@nestjs/common');
const { jobMessageSchema, crearCapacitacionSchema } = apiRequire('@apollo/schemas');
const { JobsWorker } = apiRequire('./dist/jobs/jobs.worker.js');
const { CrearCapacitacionPipe } = apiRequire('./dist/capacitaciones/crear-capacitacion.pipe.js');
Logger.overrideLogger(false);

const job = {
  schemaVersion: 1,
  jobId: '69af8e4b-ed35-4f44-8711-7723767a0e95',
  type: 'GENERAR_REPORTE',
  payload: { reporteId: 'reporte-01' },
  createdAt: '2026-12-01T15:00:00.000Z',
};
const capacitacion = {
  titulo: ' Inducción ',
  descripcion: 'Seguridad en planta',
  categoria: 'SST',
  duracionMinutos: 30,
  intentos: 3,
};

async function main() {
  const resultados = [];
  for (const [caso, input, esperado] of [
    ['Mensaje válido', job, true],
    ['jobId con versión 0', { ...job, jobId: '69af8e4b-ed35-0f44-8711-7723767a0e95' }, true],
    ['createdAt sin hora ISO', { ...job, createdAt: 'Tue, 01 Dec 2026 15:00:00 GMT' }, false],
    ['createdAt fecha corta', { ...job, createdAt: '01/12/2026' }, false],
  ]) {
    const consultas = [];
    const procesados = [];
    const prisma = {
      trabajoAsync: {
        findUnique: async ({ where }) => {
          consultas.push(where.id);
          return { id: where.id, tipo: job.type, estado: 'PENDIENTE' };
        },
        updateMany: async () => ({ count: 1 }),
        update: async () => ({}),
      },
    };
    const worker = new JobsWorker(
      prisma,
      { process: async (message) => { procesados.push(message); } },
      { send: async () => ({}) },
      'https://example.invalid/jobs',
    );
    await worker.processMessage({ Body: JSON.stringify(input), ReceiptHandle: 'qa' });
    const schemas = jobMessageSchema.safeParse(input);
    assert.equal(schemas.success, esperado, caso);
    assert.deepEqual(consultas, esperado ? [input.jobId] : [], caso);
    assert.deepEqual(procesados, esperado ? [schemas.data] : [], caso);
    resultados.push({ contrato: 'JobMessage', caso, schemas: schemas.success, API: procesados.length === 1 });
  }

  const pipe = new CrearCapacitacionPipe();
  for (const [caso, input, esperado] of [
    ['Capacitación válida', capacitacion, true],
    ['notaMinima con 3 decimales', { ...capacitacion, notaMinima: 12.345 }, false],
    ['duracionMinutos como texto', { ...capacitacion, duracionMinutos: '30' }, false],
  ]) {
    const schemas = crearCapacitacionSchema.safeParse(input);
    assert.equal(schemas.success, esperado, caso);
    if (esperado) assert.deepEqual(pipe.transform(input), schemas.data, caso);
    else assert.throws(() => pipe.transform(input), BadRequestException, caso);
    resultados.push({ contrato: 'CrearCapacitacion', caso, schemas: schemas.success, API: esperado });
  }
  console.table(resultados);
  console.log('7/7 decisiones de validación coinciden. Postgres y SQS sustituidos por dobles de prueba.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

