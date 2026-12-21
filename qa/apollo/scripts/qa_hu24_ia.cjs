// QA HU-24 · IA simulada: responde la API Converse de Bedrock con el SDK real de AWS al otro lado.
// /__guion pone en cola respuestas: {capsulas:[…]} | {texto:'…'} | {error:'ThrottlingException',codigo:429} | {esperaMs}. Sin guion, propone cortes válidos en los finales de segmento.
const http = require('http'), http2 = require('http2'); let guion = [], llamadas = []
const pregunta = (n, seg) => ({ id: `p${n}`, type: 'OPCION_UNICA', questionText: `¿Qué control corresponde a la parte ${n}?`, options: [{ id: 'a', text: 'Revisar el arnés antes de usarlo' }, { id: 'b', text: 'Empezar sin revisar' }, { id: 'c', text: 'Esperar al final del turno' }], correctOptionIds: ['a'], explanation: 'La transcripción indica revisar antes de empezar.', ...(seg === undefined ? {} : { videoSecond: seg }) })
const capsula = (n, a, b) => ({ title: `Parte ${n}: trabajo en altura`, sourceReference: { videoTimestampStart: a, videoTimestampEnd: b }, summaryText: `Resumen de la parte ${n} del video de trabajo en altura.`, questions: [{ ...pregunta(n, a + Math.floor((b - a) * 0.8)), sourceReference: { videoTimestampStart: a, videoTimestampEnd: b } }], scenarios: [] }) // R2: dev exige sourceReference por pregunta (HU-25)
module.exports = { pregunta, capsula }
function automatica(e) { // corta en finales de segmento, 3 a 5 min
  const D = e.duracionVideoSeg, n = e.cantidadMinima, fines = e.segmentos.map(s => s.finSeg), c = []; let a = 0
  for (let i = 1; i <= n; i++) { const ideal = D * i / n, b = i === n ? D : fines.reduce((m, x) => Math.abs(x - ideal) < Math.abs(m - ideal) ? x : m, fines[0]); c.push(capsula(i, a, b)); a = b }
  return { capsulas: c } }
const atender = async (q, r) => {
  const b = Buffer.concat(await q.toArray()).toString(), js = (c, o, t) => { r.writeHead(c, { 'content-type': 'application/json', ...(t ? { 'x-amzn-errortype': t } : {}) }); r.end(JSON.stringify(o)) }
  if (q.url === '/__guion') { guion = JSON.parse(b); llamadas = []; return js(200, {}) }
  if (q.url === '/__llamadas') return js(200, llamadas)
  if (!/\/converse$/.test(q.url)) { r.writeHead(404); return r.end() }
  const d = JSON.parse(b), textos = d.messages.flatMap(m => m.content.map(c => c.text).filter(Boolean)); llamadas.push({ sistema: d.system?.map(s => s.text).join(' '), textos })
  const g = guion.shift() ?? {}; if (g.esperaMs) await new Promise(s => setTimeout(s, g.esperaMs))
  if (g.error) return js(g.codigo ?? 400, { message: 'simulado' }, g.error)
  const texto = g.texto ?? JSON.stringify(g.capsulas ? { capsulas: g.capsulas } : automatica(JSON.parse(textos[0])))
  js(200, { output: { message: { role: 'assistant', content: [{ text: texto }] } }, stopReason: 'end_turn', usage: { inputTokens: 1200, outputTokens: 800, totalTokens: 2000 }, metrics: { latencyMs: 5 } })
}
if (require.main === module) { http2.createServer(atender).listen(4624, '127.0.0.1', () => console.log('IA simulada en 4624 (HTTP/2, como el SDK de Bedrock); control en 4625')); http.createServer(atender).listen(4625, '127.0.0.1') }
