// QA HT-10 (APO-360) · R2 (con SQS_DLQ_URL de DEF-57) · proceso worker real (WorkerProcessModule de apps/api/dist) contra ElasticMQ.
// Registra procesadores QA sin tocar código funcional. Lo lanza qa_ht10_e2e.cjs.
// Env: QA_ROL (W1, W2…), QA_SQS_URL. Escribe una línea «QA|…» por cada ejecución de un procesador.
const path = require('path');
const API = path.resolve(__dirname, '../../../apps/api');
process.chdir(API);
require(path.join(API, 'node_modules/dotenv')).config();
Object.assign(process.env, {
  SQS_WORKER_ENABLED: 'true',
  MATERIALES_WORKER: 'false',
  RENDER_WORKER: 'false',
  SQS_QUEUE_URL: process.env.QA_SQS_URL,
  SQS_DLQ_URL: process.env.QA_DLQ_URL || '',
  AWS_REGION: 'us-east-1',
  AWS_ACCESS_KEY_ID: 'qa-local',
  AWS_SECRET_ACCESS_KEY: 'qa-local',
  AWS_ENDPOINT_URL_SQS: 'http://localhost:9324',
  JWT_ACCESS_SECRET: require('crypto').randomBytes(48).toString('hex'),
  LOG_LEVEL: process.env.LOG_LEVEL || 'info',
});
const { NestFactory } = require(path.join(API, 'node_modules/@nestjs/core'));
const { WorkerProcessModule } = require(path.join(API, 'dist/worker.module.js'));
const { JobProcessorRegistry } = require(path.join(API, 'dist/jobs/job-processor.registry.js'));

const rol = process.env.QA_ROL || 'W';
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const marca = (tipo, ctx, extra = '') =>
  console.log(`QA|${new Date().toISOString()}|${rol}|${process.pid}|${tipo}|${ctx.jobId}|intento=${ctx.attempt}${extra ? '|' + extra : ''}`);

(async () => {
  const app = await NestFactory.createApplicationContext(WorkerProcessModule, { logger: ['error', 'warn', 'log'] });
  app.enableShutdownHooks();
  const reg = app.get(JobProcessorRegistry);
  reg.register('QA_OK', async (_p, ctx) => { marca('QA_OK', ctx, 'inicio'); await espera(1000); marca('QA_OK', ctx, 'fin'); });
  reg.register('QA_FALLA', async (_p, ctx) => { marca('QA_FALLA', ctx, 'lanza error'); throw new Error(`QA HT-10: fallo simulado intento ${ctx.attempt}`); });
  reg.register('QA_FALLA_DOS', async (_p, ctx) => {
    if (ctx.attempt <= 2) { marca('QA_FALLA_DOS', ctx, 'lanza error'); throw new Error(`QA HT-10: fallo transitorio intento ${ctx.attempt}`); }
    marca('QA_FALLA_DOS', ctx, 'exito');
  });
  reg.register('QA_LENTO', async (_p, ctx) => { marca('QA_LENTO', ctx, 'inicio (100 s)'); await espera(100_000); marca('QA_LENTO', ctx, 'fin'); });
  reg.register('QA_DUPLICADO', async (_p, ctx) => { marca('QA_DUPLICADO', ctx, 'inicio (75 s)'); await espera(75_000); marca('QA_DUPLICADO', ctx, 'fin'); });
  reg.register('QA_CAIDA', async (_p, ctx) => {
    if (ctx.attempt < 4) { marca('QA_CAIDA', ctx, 'lanza error'); throw new Error(`QA HT-10: fallo antes de caída intento ${ctx.attempt}`); }
    marca('QA_CAIDA', ctx, 'el proceso del worker termina abruptamente (simula tarea ECS detenida)');
    process.exit(137);
  });
  console.log(`QA|${new Date().toISOString()}|${rol}|${process.pid}|LISTO|worker escuchando ${process.env.SQS_QUEUE_URL}`);
  process.on('SIGTERM', async () => { await app.close(); process.exit(0); });
})().catch((e) => { console.error('QA|worker no arrancó', e); process.exit(1); });
