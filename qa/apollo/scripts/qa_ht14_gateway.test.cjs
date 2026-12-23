// QA HT-14 (APO-379) · CP-637 a CP-648 y CP-989 a CP-991. API, PostgreSQL con RLS y SDK de AWS reales; Bedrock simulado con el contrato de tokens de AWS.
// Las pruebas afirman lo ESPERADO: una en rojo es un defecto (DEF-nn en su nombre) o un fallo por revisar.
const { sec, API, CTRL_API, CTRL_IA, WEB, RAIZ, id, PRECIOS } = require('./qa_ht14_env.cjs'), { randomUUID } = require('crypto')
const { Pool } = require('module').createRequire(RAIZ + '/apps/api/package.json')('pg')
const pool = new Pool({ connectionString: sec.admin, max: 2 }), sql = async (q, p) => (await pool.query(q, p)).rows
const post = async (u, b, h) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json', origin: WEB, ...h }, body: JSON.stringify(b ?? {}) }), t = await r.text(); let j; try { j = JSON.parse(t) } catch { j = t } return { s: r.status, j, h: r.headers } }
const ctl = async (r, b) => (await post(CTRL_API + r, b)).j, config = (b = {}) => ctl('/env', b), guion = (...g) => post(CTRL_IA + '/__guion', g), llamadas = async () => (await fetch(CTRL_IA + '/__llamadas')).json()
const gateway = (r = {}, e = 1) => ctl('/gateway', { contexto: id(1, e), r: { empresaId: id(1, e), usuarioId: id(2, e), ...r } })
const filas = () => sql('select *, costo_usd::text costo from usos_ia_modelo order by creado_en, id')
const esperado = u => (u.inputTokens * PRECIOS.in + u.outputTokens * PRECIOS.out + (u.cacheReadInputTokens ?? 0) * PRECIOS.leer + (u.cacheWriteInputTokens ?? 0) * PRECIOS.escribir) / 1e6
let cookie
const pide = (ruta, b) => post(`${API}/api/capacitaciones/${ruta}`, b, { cookie })
const segs = (dur, texto) => { const s = []; for (let a = 0; a < dur; a += 5) s.push({ inicioSeg: a, finSeg: a + 5, texto: texto ?? 'Antes de subir revisa el arnés, la línea de vida y los puntos de anclaje.' }); return s }
async function curso(dur = 480) {
  const c = randomUUID(), m = randomUUID()
  await sql(`insert into capacitaciones(id,empresa_id,creado_por_id,titulo,descripcion,categoria,duracion_minutos,nota_minima,intentos,estado) values($1,$2,$3,'Trabajo en altura','QA HT-14','Seguridad',20,14,3,'DRAFT')`, [c, id(1, 1), id(2, 1)])
  await sql(`insert into materiales_capacitacion(id,empresa_id,capacitacion_id,creado_por_id,cliente_id,nombre,extension,bytes,hashes,clave_s3,estado,actualizado_en,metadatos,transcripcion,transcripcion_disponible,transcripcion_estado) values($1,$2,$3,$4,gen_random_uuid(),'altura.mp4','mp4',1000,'["x"]',$5,'LISTO',now(),$6,$7,true,'LISTO')`, [m, id(1, 1), c, id(2, 1), 'qa-ht14/' + m, JSON.stringify({ duracionSegundos: dur }), JSON.stringify(segs(dur))])
  return { c, m }
}
const generarCapsulas = x => pide(`${x.c}/capsulas/generar-desde-transcripcion`, { materialId: x.m, version: 0 })
async function generarPaquete(x) { const g = randomUUID(); await sql(`insert into generaciones_paquete_ia(id,empresa_id,capacitacion_id,usuario_id,actualizado_en) values($1,$2,$3,$4,now())`, [g, id(1, 1), x.c, id(2, 1)]); await ctl('/trabajo', { tipo: 'GENERAR_PAQUETE_CAPACITACION', payload: { generacionId: g, empresaId: id(1, 1), capacitacionId: x.c, usuarioId: id(2, 1) } }); return (await sql('select estado,motivo from generaciones_paquete_ia where id=$1', [g]))[0] }
async function validarPropuesta(idPrevia) { await pide('propuestas-ia', { vistaPreviaId: idPrevia }); for (let i = 0; i < 40; i++) { const r = await (await fetch(`${API}/api/capacitaciones/propuestas-ia/${idPrevia}`, { headers: { cookie } })).json(); if (['COMPLETO', 'FALLIDO'].includes(r.paso)) return r; await new Promise(s => setTimeout(s, 500)) } throw Error('la propuesta no terminó') }

beforeAll(async () => { const r = await post(API + '/api/auth/login', { usuario: 'admin.a', password: sec.usuario, subdominio: 'qa-ht14-a' }); if (r.s >= 300) throw Error('login ' + r.s); cookie = r.h.getSetCookie().map(c => c.split(';')[0]).join('; ') })
beforeEach(async () => { await config(); await guion(); await sql('delete from usos_ia_modelo') })
afterAll(async () => { await config(); await pool.end() })

describe('CP-637 · CA1 · cambio de modelo por configuración', () => {
  test('la nueva llamada usa el modelo nuevo y el registro lo guarda, sin recompilar', async () => {
    await gateway(); await config({ AI_GATEWAY_MODEL_ID: 'qa.modelo-2' }); await gateway()
    expect((await llamadas()).map(l => l.modelo)).toEqual(['qa.modelo-1', 'qa.modelo-2']); expect((await filas()).map(f => f.modelo)).toEqual(['qa.modelo-1', 'qa.modelo-2'])
  })
  test('un flujo real (sugerir ficha) también toma el modelo nuevo', async () => { await config({ AI_GATEWAY_MODEL_ID: 'qa.modelo-3' }); expect((await pide('sugerir-con-ia', { tema: 'altura' })).s).toBe(200); expect((await llamadas())[0].modelo).toBe('qa.modelo-3') })
  test('las tarifas nuevas se aplican a la llamada siguiente', async () => { await guion({ usage: { inputTokens: 1000, outputTokens: 200, totalTokens: 1200 } }); await config({ AI_GATEWAY_INPUT_USD_PER_MILLION: '1', AI_GATEWAY_OUTPUT_USD_PER_MILLION: '5' }); await gateway(); expect(Number((await filas())[0].costo)).toBeCloseTo(0.002, 12) })
})
describe('CP-638 · Objetivo · cambio de proveedor', () => {
  test('con un segundo adaptador registrado, el mismo flujo usa el otro proveedor', async () => { await ctl('/segundo'); await config({ AI_GATEWAY_PROVIDER: ' QA-Segundo ' }); expect((await gateway()).valor).toBe('respuesta de qa.modelo-1'); expect((await filas())[0].proveedor).toBe('qa-segundo'); expect(await llamadas()).toEqual([]) })
  test('un proveedor no registrado se rechaza con un mensaje claro', async () => { await config({ AI_GATEWAY_PROVIDER: 'anthropic' }); expect(await gateway()).toMatchObject({ http: 503, error: 'El proveedor de IA "anthropic" no está configurado.' }) })
})
describe('CP-639 · configuración ausente o inválida', () => {
  test.each([['sin modelo', { AI_GATEWAY_MODEL_ID: null }], ['modelo en blanco', { AI_GATEWAY_MODEL_ID: '  ' }], ['sin precio de entrada', { AI_GATEWAY_INPUT_USD_PER_MILLION: null }], ['sin precio de salida', { AI_GATEWAY_OUTPUT_USD_PER_MILLION: '' }], ['sin precio de lectura de caché', { AI_GATEWAY_CACHE_READ_USD_PER_MILLION: null }], ['sin precio de escritura de caché', { AI_GATEWAY_CACHE_WRITE_USD_PER_MILLION: null }], ['precio negativo', { AI_GATEWAY_INPUT_USD_PER_MILLION: '-3' }], ['precio con coma', { AI_GATEWAY_INPUT_USD_PER_MILLION: '3,5' }], ['precio de texto', { AI_GATEWAY_INPUT_USD_PER_MILLION: 'abc' }], ['caché con valor raro', { AI_GATEWAY_PROMPT_CACHING: 'si' }]])('%s: 503, sin llamar al modelo ni registrar', async (_, c) => { await config(c); expect((await gateway()).http).toBe(503); expect(await llamadas()).toEqual([]); expect(await filas()).toEqual([]) })
  test('sin proveedor usa bedrock por defecto', async () => { await config({ AI_GATEWAY_PROVIDER: null }); await gateway(); expect((await filas())[0].proveedor).toBe('bedrock') })
})
describe('CP-640 · CA1 y CA2 · todos los flujos de IA pasan por el gateway', () => {
  test('DEF-120 · con CAPACITACION_IA_URL configurada, la propuesta usa el modelo del gateway y registra el consumo', async () => {
    await config({ CAPACITACION_IA_URL: CTRL_IA + '/directo', CAPACITACION_IA_MODELO: 'otro-modelo' }); const r = await pide('propuestas-ia/vista-previa', { tema: 'altura' }); expect(r.s).toBe(200)
    expect({ llamada: (await llamadas()).map(l => `${l.via}:${l.modelo}`), registros: (await filas()).length }).toEqual({ llamada: ['bedrock:qa.modelo-1'], registros: 1 })
  })
})
describe('CP-641 · CA2 · registro en la base', () => {
  test('guarda tokens, costo, empresa, capacitación, usuario, operación e id de la llamada', async () => {
    const x = await curso(); await guion({ usage: { inputTokens: 1200, outputTokens: 800, totalTokens: 2000 } }); await gateway({ capacitacionId: x.c, operacion: 'QA_REGISTRO' }); const f = await filas()
    expect(f).toHaveLength(1); expect(f[0]).toMatchObject({ empresa_id: id(1, 1), capacitacion_id: x.c, usuario_id: id(2, 1), proveedor: 'bedrock', modelo: 'qa.modelo-1', operacion: 'QA_REGISTRO', tokens_entrada: 1200, tokens_salida: 800, tokens_cache_lectura: 0, tokens_cache_escritura: 0, costo: '0.015600000000', request_id: 'req-1' }); expect(Math.abs(Date.now() - f[0].creado_en)).toBeLessThan(60000)
  })
})
describe('CP-642 · CA2 · costo sin caché', () => {
  test.each([[0, 0, '0.000000000000'], [1, 0, '0.000003000000'], [0, 1, '0.000015000000'], [1200, 800, '0.015600000000'], [1000000, 64000, '3.960000000000']])('%i de entrada y %i de salida = %s USD', async (a, b, c) => { await guion({ usage: { inputTokens: a, outputTokens: b, totalTokens: a + b } }); await gateway(); expect((await filas())[0].costo).toBe(c) })
})
describe('CP-643 · CA2 · costo con caché según el contrato de AWS', () => {
  const casos = [['lectura menor que la entrada', { inputTokens: 1000, outputTokens: 200, cacheReadInputTokens: 300, cacheWriteInputTokens: 100 }], ['escritura mayor que la entrada (primera llamada)', { inputTokens: 4, outputTokens: 800, cacheReadInputTokens: 0, cacheWriteInputTokens: 3000 }], ['lectura mayor que la entrada (reintento)', { inputTokens: 60, outputTokens: 800, cacheReadInputTokens: 3000, cacheWriteInputTokens: 0 }]]
  test.each(casos)('DEF-119 · %s', async (_, u) => { await guion({ usage: { ...u, totalTokens: Object.values(u).reduce((a, b) => a + b) } }); const r = await gateway(), f = await filas(); expect({ error: r.error ?? null, costo: f[0] ? Number(f[0].costo) : null }).toEqual({ error: null, costo: esperado(u) }) })
  test('DEF-119 · flujo real: generar cápsulas con la caché activa (valor por defecto)', async () => { const r = await generarCapsulas(await curso()); const usoAws = (await llamadas())[0].usage; expect({ http: r.s, mensaje: r.j.message, usoAws, registros: (await filas()).length }).toEqual({ http: 201, mensaje: undefined, usoAws, registros: 1 }) })
  test('DEF-119 · flujo real: generar el paquete con la caché activa (valor por defecto)', async () => { const r = await generarPaquete(await curso()); const usoAws = (await llamadas())[0].usage; expect({ ...r, usoAws, registros: (await filas()).length }).toEqual({ estado: 'COMPLETADO', motivo: null, usoAws, registros: 1 }) })
})
describe('CP-644 · CA2 · cada flujo registra su capacitación', () => {
  beforeEach(() => config({ AI_GATEWAY_PROMPT_CACHING: 'false' }))
  test('cápsulas', async () => { const x = await curso(); const r = await generarCapsulas(x); expect([r.s, r.j.message]).toEqual([201, undefined]); expect(await filas()).toMatchObject([{ capacitacion_id: x.c, operacion: 'GENERAR_CAPSULAS', empresa_id: id(1, 1) }]) })
  test('paquete', async () => { const x = await curso(); expect(await generarPaquete(x)).toEqual({ estado: 'COMPLETADO', motivo: null }); expect(await filas()).toMatchObject([{ capacitacion_id: x.c, operacion: 'GENERAR_PAQUETE_CAPACITACION' }]) })
  test('regenerar pregunta', async () => {
    const x = await curso(); await generarCapsulas(x); await sql('delete from usos_ia_modelo'); const [p] = await sql('select id from preguntas where capacitacion_id=$1 order by orden limit 1', [x.c]), [c] = await sql('select version_preguntas v from capacitaciones where id=$1', [x.c])
    const r = await pide(`${x.c}/preguntas/${p.id}/regenerar`, { version: c.v }); expect([r.s, r.j.message]).toEqual([201, undefined]); expect(await filas()).toMatchObject([{ capacitacion_id: x.c, operacion: 'REGENERAR_PREGUNTA' }])
  })
  test('DEF-121 · propuesta: tras crear la capacitación, su consumo queda vinculado a ella', async () => { const v = await pide('propuestas-ia/vista-previa', { tema: 'altura' }); expect(v.s).toBe(200); const r = await validarPropuesta(v.j.id); expect(r.paso).toBe('COMPLETO'); expect((await filas()).map(f => f.capacitacion_id)).toEqual([r.cursoId]) })
  test('sugerir ficha: registra empresa y usuario (aún no existe capacitación)', async () => { expect((await pide('sugerir-con-ia', { tema: 'altura' })).s).toBe(200); expect(await filas()).toMatchObject([{ empresa_id: id(1, 1), usuario_id: id(2, 1), capacitacion_id: null }]) })
})
describe('CP-645 · llamadas que fallan', () => {
  test('límite del proveedor: error y ningún registro', async () => { await guion({ error: 'ThrottlingException', codigo: 429 }); expect((await gateway()).error).toBeTruthy(); expect(await filas()).toEqual([]) })
  test('espera agotada: corta a tiempo y no registra', async () => { await guion({ esperaMs: 2500 }); const t = Date.now(), r = await gateway({ timeoutMs: 300 }); expect(r.tipo).toMatch(/Abort|Timeout/); expect(Date.now() - t).toBeLessThan(2000); expect(await filas()).toEqual([]); /* Esperar la respuesta tardía del simulador antes de reiniciar los contadores. */ await new Promise(resolve => setTimeout(resolve, 2500)) })
  test.each([['ausente', null], ['negativo', { inputTokens: -1, outputTokens: 5, totalTokens: 4 }], ['decimal', { inputTokens: 1.5, outputTokens: 5, totalTokens: 6 }]])('uso de tokens %s: 502 y no entrega contenido', async (_, usage) => { await guion({ usage }); const r = await gateway(); expect([r.http, r.valor]).toEqual([502, undefined]); expect(await filas()).toEqual([]) })
  test('si no se puede guardar el consumo, no entrega la respuesta', async () => { const r = await gateway({ capacitacionId: randomUUID() }); expect(r).toEqual({ error: 'No se pudo registrar el consumo de IA; la respuesta no se entregó.', http: 503, tipo: 'ServiceUnavailableException' }) })
})
describe('CP-646 · CA2 · reintentos por respuesta inválida', () => {
  beforeEach(() => config({ AI_GATEWAY_PROMPT_CACHING: 'false' }))
  test('cápsulas: dos llamadas, dos registros', async () => { const x = await curso(); await guion({ texto: '{"capsulas":[]}' }); const r = await generarCapsulas(x); expect([r.s, r.j.message]).toEqual([201, undefined]); expect(await llamadas()).toHaveLength(2); expect((await filas()).map(f => f.capacitacion_id)).toEqual([x.c, x.c]) })
  test('DEF-122 · propuesta inválida: la corrección registra su consumo y termina', async () => {
    await guion({ texto: '{"ficha":{}}' }); const v = await pide('propuestas-ia/vista-previa', { tema: 'altura' }); expect(v.s).toBe(200); const r = await validarPropuesta(v.j.id)
    expect({ paso: r.paso, mensaje: r.mensaje, llamadas: (await llamadas()).length, registros: (await filas()).length }).toEqual({ paso: 'COMPLETO', mensaje: undefined, llamadas: 2, registros: 2 })
  })
})
describe('CP-647 · APO-382 · prompt caching', () => {
  const r = { messages: [{ role: 'system', content: 'S' }, { role: 'user', content: 'fuente '.repeat(900) }, { role: 'user', content: 'corrige' }], cacheAfterMessageIndex: 0 }
  test.each([[undefined, true], ['true', true], ['', true], ['false', false]])('AI_GATEWAY_PROMPT_CACHING=%s envía punto de caché: %s', async (v, hay) => { await config(v === undefined ? {} : { AI_GATEWAY_PROMPT_CACHING: v }); await gateway(r); expect((await llamadas())[0].cachePoint).toBe(hay) })
  test('el segundo envío del mismo prefijo lee de la caché', async () => { await gateway(r); await gateway(r); const [a, b] = (await llamadas()).map(l => l.usage); expect(a.cacheWriteInputTokens).toBeGreaterThan(1024); expect(b.cacheReadInputTokens).toBe(a.cacheWriteInputTokens) })
  test.each([5, -1, 0.5])('punto de caché inválido (%s): 502 sin llamar al modelo', async n => { expect((await gateway({ ...r, cacheAfterMessageIndex: n })).http).toBe(502); expect(await llamadas()).toEqual([]) })
})
describe('CP-648 · aislamiento entre empresas', () => {
  test('cada empresa ve solo su consumo y sin contexto no se ve nada', async () => { await gateway({}, 1); await gateway({}, 2); for (const e of [1, 2]) expect((await ctl('/visibles', { contexto: id(1, e) })).valor).toEqual([{ empresaId: id(1, e) }]); expect((await ctl('/visibles', { contexto: null })).valor).toEqual([]) })
  test('no se puede registrar consumo a nombre de otra empresa', async () => { const r = await ctl('/gateway', { contexto: id(1, 1), r: { empresaId: id(1, 2) } }); expect(r.http).toBe(503); expect(await filas()).toEqual([]) })
})
describe('CP-989 · CA2 · DEF-121 · las correcciones de la propuesta quedan con la capacitación creada', () => {
  const completo = (f, curso) => ({ empresa_id: id(1, 1), usuario_id: id(2, 1), capacitacion_id: curso, proveedor: 'bedrock', modelo: 'qa.modelo-1', operacion: 'GENERAR_CAPACITACION', propuesta_id: f.propuesta_id })
  test('corrección automática: las dos llamadas quedan vinculadas, con tokens, costo, modelo y empresa', async () => {
    await guion({ texto: '{"ficha":{}}' }); const v = await pide('propuestas-ia/vista-previa', { tema: 'altura' }), r = await validarPropuesta(v.j.id); expect(r.paso).toBe('COMPLETO')
    const f = await filas(); expect(f).toHaveLength(2); expect(f[0].propuesta_id).toBeTruthy(); expect(f[1].propuesta_id).toBe(f[0].propuesta_id)
    for (const x of f) { expect(x).toMatchObject(completo(f[0], r.cursoId)); expect(x.tokens_entrada).toBeGreaterThan(0); expect(x.tokens_salida).toBe(800); expect(Number(x.costo)).toBeCloseTo((x.tokens_entrada * 3 + 800 * 15) / 1e6, 12) }
  })
  test('corrección manual tras fallar: las tres llamadas quedan vinculadas al curso', async () => {
    await guion({ texto: '{"ficha":{}}' }, { texto: '{"ficha":{}}' }); const v = await pide('propuestas-ia/vista-previa', { tema: 'altura' }), a = await validarPropuesta(v.j.id); expect(a.paso).toBe('FALLIDO')
    expect((await filas()).map(f => f.capacitacion_id)).toEqual([null, null])
    const c = await pide(`propuestas-ia/${v.j.id}/corregir`, { instrucciones: 'Completa la ficha' }); expect(c.s).toBe(200); expect(c.j.id).not.toBe(v.j.id); const r = await validarPropuesta(c.j.id); expect(r.paso).toBe('COMPLETO')
    const f = await filas(); expect(f.map(x => x.capacitacion_id)).toEqual([r.cursoId, r.cursoId, r.cursoId]); expect(new Set(f.map(x => x.propuesta_id)).size).toBe(1)
  })
  test('la propuesta de ejemplo crea el curso sin llamar a la IA ni registrar consumo', async () => { const v = await pide('propuestas-ia/vista-previa', { ejemplo: true }); expect((await validarPropuesta(v.j.id)).paso).toBe('COMPLETO'); expect(await llamadas()).toEqual([]); expect(await filas()).toEqual([]) })
})
describe('CP-990 · CA2 · solo se vincula el consumo de la propuesta creada', () => {
  test('con dos vistas previas, crear una deja la otra sin capacitación; luego cada una tiene la suya', async () => {
    const a = await pide('propuestas-ia/vista-previa', { tema: 'altura' }), b = await pide('propuestas-ia/vista-previa', { tema: 'izaje' }), ra = await validarPropuesta(a.j.id)
    expect((await filas()).map(f => f.capacitacion_id)).toEqual([ra.cursoId, null]); const rb = await validarPropuesta(b.j.id); expect(rb.cursoId).not.toBe(ra.cursoId); expect((await filas()).map(f => f.capacitacion_id)).toEqual([ra.cursoId, rb.cursoId])
  })
  test('el consumo de otra empresa o de otro usuario con el mismo propuestaId no se toca', async () => {
    const v = await pide('propuestas-ia/vista-previa', { tema: 'altura' }), [{ propuesta_id: p }] = await filas()
    await gateway({ propuestaId: p, operacion: 'QA_OTRA_EMPRESA' }, 2); await gateway({ propuestaId: p, usuarioId: null, operacion: 'QA_OTRO_USUARIO' })
    const r = await validarPropuesta(v.j.id); expect(Object.fromEntries((await filas()).map(f => [f.operacion, f.capacitacion_id]))).toEqual({ GENERAR_CAPACITACION: r.cursoId, QA_OTRA_EMPRESA: null, QA_OTRO_USUARIO: null })
  })
  test('el administrador de otra empresa no puede validar ni corregir la propuesta', async () => {
    const v = await pide('propuestas-ia/vista-previa', { tema: 'altura' }), l = await post(API + '/api/auth/login', { usuario: 'admin.b', password: sec.usuario, subdominio: 'qa-ht14-b' }), otra = l.h.getSetCookie().map(c => c.split(';')[0]).join('; ')
    expect((await post(API + '/api/capacitaciones/propuestas-ia', { vistaPreviaId: v.j.id }, { cookie: otra })).s).toBe(404); expect((await post(`${API}/api/capacitaciones/propuestas-ia/${v.j.id}/corregir`, {}, { cookie: otra })).s).toBe(404); expect(await filas()).toHaveLength(1)
  })
})
describe('CP-991 · CA2 · generar escenario (HU-27)', () => {
  test('usa el gateway y registra su capacitación', async () => {
    const x = await curso(), k = randomUUID(); await sql(`insert into capsulas(id,empresa_id,capacitacion_id,creado_por_id,orden,tipo,titulo,contenido,actualizado_en) values($1,$2,$3,$4,1,'JUEGO','Decisión','{}',now())`, [k, id(1, 1), x.c, id(2, 1)])
    const r = await pide(`${x.c}/capsulas/${k}/juego/generar-escenario`, { tema: 'arnés dañado' }); expect([r.s, r.j.message]).toEqual([201, undefined]); expect((await llamadas()).map(l => l.via)).toEqual(['bedrock']); expect(await filas()).toMatchObject([{ capacitacion_id: x.c, empresa_id: id(1, 1), usuario_id: id(2, 1), operacion: 'GENERAR_ESCENARIO', modelo: 'qa.modelo-1' }])
  })
})
