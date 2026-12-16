// QA HT-14 · La misma API compilada (AppModule) más un puerto de control, solo de QA, para cambiar la configuración y llamar al gateway real.
const { env, L, RAIZ } = require('./qa_ht14_env.cjs'), http = require('http'), { createRequire } = require('module')
Object.assign(process.env, env); process.chdir(L + '/run')
const D = RAIZ + '/apps/api/dist', req = createRequire(RAIZ + '/apps/api/package.json')
require(D + '/bigint-json'); const { NestFactory } = req('@nestjs/core'), { AppModule } = require(D + '/app.module'), { crearValidationPipe } = require(D + '/validacion'), { AiGatewayService } = require(D + '/ai-gateway/ai-gateway.service'), { PrismaService } = require(D + '/prisma/prisma.service'), { JobProcessorRegistry } = require(D + '/jobs/job-processor.registry')
;(async () => {
  const app = await NestFactory.create(AppModule, { logger: ['error'] }); app.setGlobalPrefix('api'); app.useGlobalPipes(crearValidationPipe()); await app.listen(3679, '127.0.0.1')
  const gw = app.get(AiGatewayService, { strict: false }), db = app.get(PrismaService, { strict: false }), reg = app.get(JobProcessorRegistry, { strict: false })
  const segundo = { name: 'qa-segundo', complete: async r => ({ content: 'respuesta de ' + r.modelId, usage: { inputTokens: 10, outputTokens: 5, cacheReadInputTokens: 0, cacheWriteInputTokens: 0 }, requestId: 'seg-1' }) }
  const rutas = {
    '/env': async b => { for (const k of Object.keys(process.env)) if (/^(AI_GATEWAY_|CAPACITACION_IA_)/.test(k)) delete process.env[k]; for (const [k, v] of Object.entries({ ...Object.fromEntries(Object.entries(env).filter(([k]) => k.startsWith('AI_GATEWAY_'))), ...b })) if (v !== null) process.env[k] = v; else delete process.env[k] },
    '/gateway': b => db.withTenantContext(b.contexto, false, () => gw.completar({ operacion: 'QA', messages: [{ role: 'user', content: 'hola' }], maxTokens: 100, timeoutMs: 3000, ...b.r })),
    '/segundo': async () => { if (!gw.providers.some(p => p.name === segundo.name)) gw.providers.push(segundo) },
    '/trabajo': b => reg.process({ type: b.tipo, payload: b.payload, jobId: b.payload.generacionId }, 1),
    '/visibles': b => db.withTenantContext(b.contexto, false, () => db.usoIaModelo.findMany({ select: { empresaId: true } })),
  }
  http.createServer(async (q, r) => { let o, s = 200; try { o = { valor: await rutas[q.url](JSON.parse(Buffer.concat(await q.toArray()).toString() || '{}')) } } catch (e) { s = 500; o = { error: e.message, http: e.status ?? null, tipo: e.name } } r.writeHead(s, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)) }).listen(3680, '127.0.0.1', () => console.log('API 3679 · control 3680'))
})().catch(e => { console.error(e); process.exit(1) })
