// QA HT-10 (APO-360) · E2E real: JobsService.encolar() → ElasticMQ (espejo de DataStack) → JobsWorker → trabajos_async → DLQ.
// Uso: node qa/apollo/scripts/qa_ht10_e2e.cjs <carpeta_evidencias>
// Fases: A (CP-389/390/391/395/398) · B (CP-396) · C (CP-397) · D (CP-399/400).
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const API = path.resolve(__dirname, '../../../apps/api');
const SALIDA = path.resolve(process.argv[2] || '.');
const QURL = 'http://localhost:9324/000000000000/apollo-jobs';
const DLQURL = 'http://localhost:9324/000000000000/apollo-jobs-dlq';
process.chdir(API);
require(path.join(API, 'node_modules/dotenv')).config({ quiet: true });
Object.assign(process.env, {
  SQS_WORKER_ENABLED: 'false', MATERIALES_WORKER: 'false', RENDER_WORKER: 'false',
  SQS_QUEUE_URL: QURL, AWS_REGION: 'us-east-1', AWS_ACCESS_KEY_ID: 'qa-local', AWS_SECRET_ACCESS_KEY: 'qa-local',
  AWS_ENDPOINT_URL_SQS: 'http://localhost:9324', JWT_ACCESS_SECRET: require('crypto').randomBytes(48).toString('hex'),
});
const sqsLib = require(path.join(API, 'node_modules/@aws-sdk/client-sqs'));
const { NestFactory } = require(path.join(API, 'node_modules/@nestjs/core'));
const { WorkerProcessModule } = require(path.join(API, 'dist/worker.module.js'));
const { JobsService } = require(path.join(API, 'dist/jobs/jobs.service.js'));
const { PrismaService } = require(path.join(API, 'dist/prisma/prisma.service.js'));

const sqs = new sqsLib.SQSClient({ region: 'us-east-1', endpoint: 'http://localhost:9324', credentials: { accessKeyId: 'x', secretAccessKey: 'x' } });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const seg = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(6) + ' s';
const log = [];
const out = (s = '') => { console.log(s); log.push(s); };
const workers = [];

function lanzarWorker(rol) {
  const f = fs.createWriteStream(path.join(SALIDA, `e2e-worker-${rol}.log`));
  const p = spawn(process.execPath, [path.join(__dirname, 'qa_ht10_worker.cjs')], { env: { ...process.env, QA_ROL: rol, QA_SQS_URL: QURL, FORCE_COLOR: '0', NO_COLOR: '1' } });
  const lineas = [];
  const recibir = (d) => {
    const txt = d.toString().replace(/\x1b\[[0-9;]*m/g, '');
    f.write(txt);
    for (const l of txt.split(/\r?\n/)) if (l.startsWith('QA|') || /ERROR|failed|Job /.test(l)) lineas.push(l);
  };
  p.stdout.on('data', recibir); p.stderr.on('data', recibir);
  const w = { rol, p, lineas, salio: new Promise((r) => p.on('exit', (c) => { f.end(); r(c); })) };
  workers.push(w);
  return new Promise((res, rej) => {
    const t = setInterval(() => { if (lineas.some((l) => l.includes('|LISTO|'))) { clearInterval(t); res(w); } }, 200);
    setTimeout(() => { clearInterval(t); rej(new Error(`worker ${rol} no arrancó`)); }, 30000);
  });
}
async function pararWorker(w) { if (w.p.exitCode === null) { w.p.kill(); await w.salio; } }

async function atributos(url) {
  const r = await sqs.send(new sqsLib.GetQueueAttributesCommand({ QueueUrl: url, AttributeNames: ['All'] }));
  const a = r.Attributes || {};
  return `visibles=${a.ApproximateNumberOfMessages} en_vuelo=${a.ApproximateNumberOfMessagesNotVisible} diferidos=${a.ApproximateNumberOfMessagesDelayed}` + (a.RedrivePolicy ? ` redrive=${a.RedrivePolicy}` : '');
}
async function leerDlq() {
  const msgs = [];
  for (let i = 0; i < 10; i++) {
    const r = await sqs.send(new sqsLib.ReceiveMessageCommand({ QueueUrl: DLQURL, MaxNumberOfMessages: 10, VisibilityTimeout: 2, WaitTimeSeconds: 0, MessageSystemAttributeNames: ['All'] }));
    for (const m of r.Messages || []) if (!msgs.find((x) => x.MessageId === m.MessageId)) msgs.push(m);
    if (!(r.Messages || []).length) break;
  }
  return msgs;
}
async function purgar(url) { try { await sqs.send(new sqsLib.PurgeQueueCommand({ QueueUrl: url })); } catch (e) { out(`purga ${url}: ${e.message}`); } }

(async () => {
  fs.mkdirSync(SALIDA, { recursive: true });
  const ctx = await NestFactory.createApplicationContext(WorkerProcessModule, { logger: ['error', 'warn'] });
  const jobs = ctx.get(JobsService);
  const prisma = ctx.get(PrismaService);
  const QA = { qa: 'HT10' };
  const fila = (id) => prisma.trabajoAsync.findUnique({ where: { id }, select: { id: true, tipo: true, estado: true, intentos: true, ultimoError: true, sqsMessageId: true, iniciadoEn: true, finalizadoEn: true } });
  const borrados = await prisma.trabajoAsync.deleteMany({ where: { payload: { path: ['qa'], equals: 'HT10' } } });
  await purgar(QURL); await purgar(DLQURL); await espera(1500);
  out(`# QA HT-10 · E2E worker real contra ElasticMQ · ${new Date().toISOString()}`);
  out(`Cola principal: ${QURL} · ${await atributos(QURL)}`);
  out(`DLQ: ${DLQURL} · ${await atributos(DLQURL)}`);
  out(`Limpieza previa: ${borrados.count} filas QA borradas de trabajos_async; colas purgadas.`);

  // Seguimiento de estados en BD (cada 300 ms) para la línea de tiempo de CA2.
  const seguidos = new Map();
  const historia = [];
  let vigilando = true;
  const vigilar = (async () => {
    while (vigilando) {
      for (const [id, s] of seguidos) {
        const f = await fila(id);
        const clave = f ? `${f.estado}/${f.intentos}` : 'SIN_FILA';
        if (clave !== s.ultimo) { s.ultimo = clave; historia.push({ t: seg(), etiqueta: s.etiqueta, id, estado: f?.estado ?? 'SIN_FILA', intentos: f?.intentos ?? '-', error: f?.ultimoError ?? '' }); }
      }
      await espera(300);
    }
  })();
  const seguir = (etiqueta, id) => seguidos.set(id, { etiqueta, ultimo: '' });
  const esperarEstados = async (ids, finales, maxMs) => {
    const fin = Date.now() + maxMs;
    while (Date.now() < fin) {
      const fs_ = await Promise.all(ids.map(fila));
      if (fs_.every((f) => f && finales.includes(f.estado))) return true;
      await espera(1000);
    }
    return false;
  };

  // ---------- Fase A · un worker (W1) ----------
  out('\n## Fase A · un worker (W1): éxito, fallo permanente, fallo transitorio, trabajo lento y mensajes venenosos');
  const w1 = await lanzarWorker('W1');
  const ok = await jobs.encolar('QA_OK', { ...QA, cp: 'CP-389' }, 'qa-ht10-cp389');
  seguir('CP-389 QA_OK', ok.id);
  const lento = await jobs.encolar('QA_LENTO', { ...QA, cp: 'CP-395' }); seguir('CP-395 QA_LENTO', lento.id);
  const falla = await jobs.encolar('QA_FALLA', { ...QA, cp: 'CP-390' }); seguir('CP-390 QA_FALLA', falla.id);
  const fallaDos = await jobs.encolar('QA_FALLA_DOS', { ...QA, cp: 'CP-391' }); seguir('CP-391 QA_FALLA_DOS', fallaDos.id);
  out(`${seg()} encolar() devolvió: ${JSON.stringify(ok)}`);
  // CP-398 · mensajes venenosos enviados directo a SQS (sin fila en BD)
  const venenos = [
    ['JSON malformado', '{"schemaVersion":1,"jobId":'],
    ['fuera del esquema (type en minúsculas)', JSON.stringify({ schemaVersion: 1, jobId: '36000000-0000-4000-8000-000000000398', type: 'qa_minusculas', payload: QA, createdAt: new Date().toISOString() })],
    ['jobId sin fila en BD', JSON.stringify({ schemaVersion: 1, jobId: '36000000-0000-4000-8000-000000000399', type: 'QA_OK', payload: QA, createdAt: new Date().toISOString() })],
  ];
  for (const [n, body] of venenos) { const r = await sqs.send(new sqsLib.SendMessageCommand({ QueueUrl: QURL, MessageBody: body })); out(`${seg()} CP-398 venenoso «${n}» enviado · MessageId ${r.MessageId}`); }
  const okA = await esperarEstados([ok.id, lento.id, fallaDos.id], ['COMPLETADO'], 6 * 60_000);
  const okF = await esperarEstados([falla.id], ['COLA_ERRORES'], 8 * 60_000);
  out(`${seg()} Estados finales alcanzados: completados=${okA} cola_errores=${okF}`);
  out(`${seg()} Espero la 5.ª recepción para que SQS mueva a la DLQ los mensajes agotados (hasta 150 s)…`);
  let dlqA = [];
  for (let i = 0; i < 15; i++) { await espera(10_000); dlqA = await leerDlq(); if (dlqA.length >= 4) break; }
  out(`${seg()} Cola principal: ${await atributos(QURL)}`);
  out(`${seg()} DLQ: ${await atributos(DLQURL)} · mensajes leídos=${dlqA.length}`);
  for (const m of dlqA) out(`   DLQ · recepciones=${m.Attributes?.ApproximateReceiveCount} · cuerpo=${(m.Body || '').slice(0, 160)}`);
  await pararWorker(w1);
  out('\n### Ejecuciones de procesadores en W1');
  w1.lineas.filter((l) => l.startsWith('QA|') && !l.includes('LISTO')).forEach((l) => out('   ' + l));
  out('\n### Errores registrados por el worker W1');
  w1.lineas.filter((l) => !l.startsWith('QA|')).forEach((l) => out('   ' + l.slice(0, 260)));

  // ---------- Fase B · entrega duplicada con dos workers ----------
  out('\n## Fase B · CP-396 · entrega duplicada (SQS estándar es «al menos una vez») con dos workers (W2, W3)');
  const dup = await jobs.encolar('QA_DUPLICADO', { ...QA, cp: 'CP-396' }); seguir('CP-396 QA_DUPLICADO', dup.id);
  const filaDup = await prisma.trabajoAsync.findUnique({ where: { id: dup.id } });
  const cuerpoDup = JSON.stringify({ schemaVersion: 1, jobId: dup.id, type: 'QA_DUPLICADO', payload: filaDup.payload, createdAt: dup.creadoEn });
  await sqs.send(new sqsLib.SendMessageCommand({ QueueUrl: QURL, MessageBody: cuerpoDup }));
  out(`${seg()} Mismo trabajo ${dup.id} entregado dos veces a la cola (copia del mensaje).`);
  const [w2, w3] = await Promise.all([lanzarWorker('W2'), lanzarWorker('W3')]);
  await esperarEstados([dup.id], ['COMPLETADO'], 4 * 60_000);
  await espera(90_000);
  await pararWorker(w2); await pararWorker(w3);
  const ejecDup = [...w2.lineas, ...w3.lineas].filter((l) => l.includes('|QA_DUPLICADO|') && l.includes('inicio'));
  out(`${seg()} Ejecuciones del procesador para un solo trabajo: ${ejecDup.length} (esperado 1)`);
  [...w2.lineas, ...w3.lineas].filter((l) => l.includes('|QA_DUPLICADO|')).forEach((l) => out('   ' + l));
  out(`${seg()} Cola principal: ${await atributos(QURL)}`);

  // ---------- Fase C · caída del worker en el 4.º intento ----------
  out('\n## Fase C · CP-397 · el worker muere durante el 4.º intento; ECS lo reinicia');
  await purgar(DLQURL); await espera(1500);
  const caida = await jobs.encolar('QA_CAIDA', { ...QA, cp: 'CP-397' }); seguir('CP-397 QA_CAIDA', caida.id);
  let w4 = await lanzarWorker('W4');
  const salida4 = await Promise.race([w4.salio, espera(6 * 60_000).then(() => 'timeout')]);
  out(`${seg()} W4 terminó con código ${salida4}`);
  w4.lineas.filter((l) => l.includes('|QA_CAIDA|')).forEach((l) => out('   ' + l));
  const w5 = await lanzarWorker('W5');
  out(`${seg()} W5 (reinicio) escuchando; espero 100 s a que el mensaje vuelva a ser visible y SQS lo redirija…`);
  await espera(100_000);
  await pararWorker(w5);
  const dlqC = await leerDlq();
  const fC = await fila(caida.id);
  out(`${seg()} DLQ: ${dlqC.length} mensaje(s) · contiene el trabajo: ${dlqC.some((m) => (m.Body || '').includes(caida.id))}`);
  out(`${seg()} Estado en BD del trabajo: ${fC.estado} · intentos=${fC.intentos} · finalizadoEn=${fC.finalizadoEn ? fC.finalizadoEn.toISOString() : 'null'}`);
  const visibles = await jobs.listarErrores(100);
  out(`${seg()} listarErrores() (lo que ve GET /api/trabajos/errores) incluye el trabajo caído: ${visibles.some((v) => v.id === caida.id)}`);
  out(`${seg()} listarErrores() incluye algún mensaje venenoso de CP-398 (jobId 3600…0398/0399): ${visibles.some((v) => v.id.startsWith('36000000'))}`);

  // ---------- Fase D · errores al encolar y validación del esquema ----------
  out('\n## Fase D · CP-399 y CP-400 · SQS caído y validación del mensaje al encolar');
  const cerrado = new JobsService(prisma, new sqsLib.SQSClient({ region: 'us-east-1', endpoint: 'http://localhost:9399', credentials: { accessKeyId: 'x', secretAccessKey: 'x' }, maxAttempts: 1 }), 'http://localhost:9399/000000000000/apollo-jobs');
  const antes = await prisma.trabajoAsync.count({ where: { payload: { path: ['qa'], equals: 'HT10' } } });
  try { await cerrado.encolar('QA_OK', { ...QA, cp: 'CP-399' }); out('CP-399 · encolar con SQS caído NO lanzó error (inesperado)'); } catch (e) { out(`CP-399 · encolar con SQS caído → ${e.constructor.name} ${e.getStatus?.()} «${e.message}»`); }
  const errEnvio = await prisma.trabajoAsync.findFirst({ where: { payload: { path: ['cp'], equals: 'CP-399' } }, select: { id: true, estado: true, ultimoError: true, finalizadoEn: true } });
  out(`CP-399 · fila creada: ${JSON.stringify(errEnvio)}`);
  out(`CP-399 · listarErrores() la incluye: ${(await jobs.listarErrores(100)).some((v) => v.id === errEnvio?.id)}`);
  const sinUrl = new JobsService(prisma, sqs, '');
  try { await sinUrl.encolar('QA_OK', QA); } catch (e) { out(`CP-399 · SQS_QUEUE_URL vacío → ${e.constructor.name} ${e.getStatus?.()} «${e.message}»`); }
  const casos = [
    ['type en minúsculas', 'qa_ok', QA],
    ['type vacío', '', QA],
    ['type de 101 caracteres', 'Q'.repeat(101), QA],
    ['payload de más de 1 MiB', 'QA_OK', { ...QA, relleno: 'x'.repeat(1_048_600) }],
  ];
  for (const [n, tipo, payload] of casos) {
    try { const r = await jobs.encolar(tipo, payload); out(`CP-400 · ${n} → aceptado (${r.id})`); seguir(`CP-400 ${n}`, r.id); }
    catch (e) { out(`CP-400 · ${n} → ${e.constructor.name} ${e.getStatus?.()} «${e.message}»`); }
  }
  try { const r = await jobs.encolar('QA_OK', { ...QA, cp: 'CP-400' }, 'x'.repeat(129)); out(`CP-400 · correlationId de 129 caracteres → aceptado (${r.id})`); } catch (e) { out(`CP-400 · correlationId de 129 caracteres → ${e.constructor.name} ${e.getStatus?.()} «${e.message}»`); }
  const despues = await prisma.trabajoAsync.count({ where: { payload: { path: ['qa'], equals: 'HT10' } } });
  out(`CP-400 · filas QA nuevas tras los rechazos (sin contar CP-399): ${despues - antes - 1}`);

  vigilando = false; await vigilar;
  out('\n## Línea de tiempo de estados en trabajos_async (muestreo cada 300 ms)');
  out('| t | Caso | Estado | intentos | ultimoError |');
  out('|---|---|---|---|---|');
  historia.forEach((h) => out(`| ${h.t} | ${h.etiqueta} | ${h.estado} | ${h.intentos} | ${(h.error || '').slice(0, 70)} |`));
  out('\n## Estado final por trabajo');
  for (const [id, s] of seguidos) { const f = await fila(id); out(`${s.etiqueta} · ${id} · ${f?.estado} · intentos=${f?.intentos} · sqsMessageId=${f?.sqsMessageId ? 'sí' : 'no'}`); }
  out(`\nCola principal al final: ${await atributos(QURL)}`);
  out(`DLQ al final: ${await atributos(DLQURL)}`);
  fs.writeFileSync(path.join(SALIDA, 'e2e-ht10.log'), log.join('\n') + '\n');
  await ctx.close();
  process.exit(0);
})().catch(async (e) => { out('FALLO DEL ARNÉS: ' + (e.stack || e)); fs.writeFileSync(path.join(SALIDA, 'e2e-ht10.log'), log.join('\n') + '\n'); for (const w of workers) w.p.kill(); process.exit(1); });
