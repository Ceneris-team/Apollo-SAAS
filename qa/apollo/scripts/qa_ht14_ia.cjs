// QA HT-14 · Bedrock Converse simulado (HTTP/2, como el SDK) y proveedor directo tipo chat/completions.
// El uso de tokens sigue el contrato de AWS: inputTokens NO incluye los tokens leídos o escritos en caché.
// https://docs.aws.amazon.com/bedrock/latest/userguide/prompt-caching.html · total = inputTokens + cacheRead + cacheWrite
const http = require('http'), http2 = require('http2'), MINIMO = 1024
let guion = [], llamadas = [], cache = new Set()
const tok = s => Math.ceil(s.length / 4)
const pregunta = (n, seg) => ({ id: `p${n}`, type: 'OPCION_UNICA', questionText: `¿Qué control corresponde a la parte ${n}?`, options: [{ id: 'a', text: 'Revisar el arnés antes de usarlo' }, { id: 'b', text: 'Empezar sin revisar' }], correctOptionIds: ['a'], explanation: 'La fuente indica revisar antes de empezar.', ...(seg === undefined ? {} : { videoSecond: seg }) })
function capsulas(e) { const D = e.duracionVideoSeg, n = e.cantidadMinima, c = []; for (let i = 0; i < n; i++) { const a = D * i / n, b = D * (i + 1) / n; c.push({ title: `Parte ${i + 1}`, sourceReference: { videoTimestampStart: a, videoTimestampEnd: b }, summaryText: `Resumen ${i + 1}`, questions: [{ ...pregunta(i + 1, a + 30), sourceReference: { videoTimestampStart: a + 10, videoTimestampEnd: a + 40 } }], scenarios: [] }) } return { capsulas: c } }
const paquete = e => ({ resumen: 'Resumen del paquete', capsulas: [{ materialId: e[0].materialId, titulo: 'Arnés', resumen: 'Uso del arnés', video: { inicioSeg: 0, finSeg: 240 }, preguntas: [{ ...pregunta(1, 30), sourceReference: { videoTimestampStart: 10, videoTimestampEnd: 40 } }] }], escenarios: [], juegos: [] })
function automatica(sistema, textos) {
  if (/editor pedagógico de videos/.test(sistema)) return JSON.stringify(capsulas(JSON.parse(textos[0])))
  if (/diseñador pedagógico/.test(sistema)) return JSON.stringify(paquete(JSON.parse(textos[0])))
  if (/evaluador pedagógico/.test(sistema)) return JSON.stringify(pregunta(9))
  if (/juego de decisión/.test(sistema)) return JSON.stringify({ templateId: 'decision_scenario', version: '1.1', espaciosImagen: [], config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true }, data: { opciones: [{ id: 'a', texto: 'Detener', consecuencia: 'Se evita la caída.' }, { id: 'b', texto: 'Continuar', consecuencia: 'Aumenta el riesgo.' }], items: [{ id: 'i', texto: 'El arnés está dañado.', opcionesIds: ['a', 'b'], correctaId: 'a', explanation: 'Un arnés dañado no protege.' }] } })
  if (/ficha editable/.test(sistema)) return JSON.stringify({ titulo: 'Trabajo en altura', descripcion: 'Uso del arnés', categoria: 'SST', duracionMinutos: 15 })
  return (/Respeta esta estructura y adapta todo el contenido al tema: ([\s\S]*)\. Usa 1 a 3/.exec(sistema) ?? [, '{"ok":true}'])[1]
}
const atender = async (q, r) => {
  const b = Buffer.concat(await q.toArray()).toString(), js = (c, o, h) => { r.writeHead(c, { 'content-type': 'application/json', ...h }); r.end(JSON.stringify(o)) }
  if (q.url === '/__guion') { guion = JSON.parse(b); llamadas = []; cache = new Set(); return js(200, {}) }
  if (q.url === '/__llamadas') return js(200, llamadas)
  if (q.url === '/directo') { const d = JSON.parse(b), s = d.messages.filter(m => m.role === 'system').map(m => m.content).join(' '); llamadas.push({ via: 'directo', modelo: d.model }); return js(200, { choices: [{ message: { content: automatica(s, d.messages.filter(m => m.role !== 'system').map(m => m.content)) } }], usage: { prompt_tokens: 900, completion_tokens: 400 } }) }
  const m = /^\/model\/(.+)\/converse$/.exec(q.url); if (!m) { r.writeHead(404); return r.end() }
  const d = JSON.parse(b), sistema = (d.system ?? []).map(s => s.text).join(' '), bloques = [sistema, ...d.messages.flatMap(x => x.content)]
  const punto = bloques.findIndex(x => x?.cachePoint), texto = x => typeof x === 'string' ? x : x.text ?? '', textos = d.messages.flatMap(x => x.content.map(c => c.text).filter(Boolean))
  const g = guion.shift() ?? {}; if (g.esperaMs) await new Promise(s => setTimeout(s, g.esperaMs))
  const prefijo = punto < 0 ? '' : bloques.slice(0, punto).map(texto).join(''), resto = bloques.slice(punto + 1).map(texto).join('')
  const u = { inputTokens: tok(resto) + 4, outputTokens: 800, cacheReadInputTokens: 0, cacheWriteInputTokens: 0 }
  if (punto >= 0) { if (tok(prefijo) < MINIMO) u.inputTokens += tok(prefijo); else if (cache.has(prefijo)) u.cacheReadInputTokens = tok(prefijo); else { u.cacheWriteInputTokens = tok(prefijo); cache.add(prefijo) } }
  const usage = g.usage === null ? undefined : g.usage ?? { ...u, totalTokens: u.inputTokens + u.outputTokens + u.cacheReadInputTokens + u.cacheWriteInputTokens }
  llamadas.push({ via: 'bedrock', modelo: decodeURIComponent(m[1]), cachePoint: punto >= 0, maxTokens: d.inferenceConfig?.maxTokens, textos, usage: g.error ? null : usage })
  if (g.error) return js(g.codigo ?? 400, { message: 'simulado' }, { 'x-amzn-errortype': g.error })
  js(200, { output: { message: { role: 'assistant', content: [{ text: g.texto ?? automatica(sistema, textos) }] } }, stopReason: 'end_turn', ...(usage && { usage }), metrics: { latencyMs: 5 } }, { 'x-amzn-requestid': 'req-' + llamadas.length })
}
if (require.main === module) { http2.createServer(atender).listen(4679, '127.0.0.1'); http.createServer(atender).listen(4680, '127.0.0.1', () => console.log('Bedrock simulado en 4679; control y proveedor directo en 4680')) }
