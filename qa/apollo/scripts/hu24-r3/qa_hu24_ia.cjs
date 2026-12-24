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
// Paquete de HU-23: una cápsula de video por cada par de cortes del guion {paquete:[a,b,c]}.
const paquete = (e, t) => ({ resumen: 'Resumen del material.', capsulas: t.slice(1).map((f, i) => ({ materialId: e[0].materialId, titulo: `Paquete ${i + 1}`, resumen: `Resumen ${i + 1}.`, video: { inicioSeg: t[i], finSeg: f }, preguntas: [{ ...pregunta(i + 1, t[i] + 100), sourceReference: { videoTimestampStart: t[i], videoTimestampEnd: f } }] })), escenarios: [{ situacion: 'El arnés está roto.', opciones: [{ eleccion: 'Reportar', consecuencia: 'Se cambia.' }, { eleccion: 'Usarlo', consecuencia: 'Hay riesgo.' }] }], juegos: [{ titulo: 'Ordena los pasos', descripcion: 'Pasos.', espaciosImagen: [], pasos: ['Revisar', 'Anclar', 'Subir'].map(texto => ({ texto, explicacion: 'Según el material.' })) }] })
const VIDEO = __dirname + '/video.mp4'
const atender = async (q, r) => {
  const b = Buffer.concat(await q.toArray()).toString(), js = (c, o, t) => { r.writeHead(c, { 'content-type': 'application/json', ...(t ? { 'x-amzn-errortype': t } : {}) }); r.end(JSON.stringify(o)) }
  if (q.url === '/__guion') { guion = JSON.parse(b); llamadas = []; return js(200, {}) }
  if (q.url === '/__llamadas') return js(200, llamadas)
  if (q.method === 'GET' && /altura|hu24-mat|qa-hu24/.test(q.url)) { const n = require('fs').statSync(VIDEO).size, m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''), a = m ? +m[1] : 0, z = m && m[2] ? Math.min(+m[2], n - 1) : n - 1; r.writeHead(m ? 206 : 200, { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'content-length': z - a + 1, ...(m ? { 'content-range': `bytes ${a}-${z}/${n}` } : {}) }); return require('fs').createReadStream(VIDEO, { start: a, end: z }).on('error', () => r.destroy()).pipe(r) }
  if (!/\/converse$/.test(q.url)) { r.writeHead(404); return r.end() }
  const d = JSON.parse(b), textos = d.messages.flatMap(m => m.content.map(c => c.text).filter(Boolean)); llamadas.push({ sistema: d.system?.map(s => s.text).join(' '), textos })
  const g = guion.shift() ?? {}; if (g.esperaMs) await new Promise(s => setTimeout(s, g.esperaMs))
  if (g.error) return js(g.codigo ?? 400, { message: 'simulado' }, g.error)
  const texto = g.texto ?? JSON.stringify(g.paquete ? paquete(JSON.parse(textos[0]), g.paquete) : g.capsulas ? { capsulas: g.capsulas } : automatica(JSON.parse(textos[0])))
  js(200, { output: { message: { role: 'assistant', content: [{ text: texto }] } }, stopReason: 'end_turn', usage: { inputTokens: 1200, outputTokens: 800, totalTokens: 2000 }, metrics: { latencyMs: 5 } })
}
if (require.main === module) { const { PIA, PCTRL, PSQS } = require('./qa_hu24_env.cjs'), crypto = require('crypto'), cola = [], vuelo = new Map(), md5 = s => crypto.createHash('md5').update(s).digest('hex')
  http2.createServer(atender).listen(PIA, '127.0.0.1'); http.createServer(atender).listen(PCTRL, '127.0.0.1')
  http.createServer(async (q, r) => { const b = Buffer.concat(await q.toArray()).toString(), op = (q.headers['x-amz-target'] || '').split('.')[1], d = b ? JSON.parse(b) : {}, js = o => { r.writeHead(200, { 'content-type': 'application/x-amz-json-1.0' }); r.end(JSON.stringify(o)) }
    if (op === 'SendMessage') { const m = { MessageId: crypto.randomUUID(), Body: d.MessageBody, n: 0 }; cola.push(m); return js({ MessageId: m.MessageId, MD5OfMessageBody: md5(m.Body) }) }
    if (op === 'ReceiveMessage') { for (let i = 0; i < 10 && !cola.length; i++) await new Promise(s => setTimeout(s, 100)); const m = cola.shift(); if (!m) return js({}); const h = crypto.randomUUID(); m.n++; vuelo.set(h, m); return js({ Messages: [{ MessageId: m.MessageId, ReceiptHandle: h, Body: m.Body, MD5OfBody: md5(m.Body), Attributes: { ApproximateReceiveCount: String(m.n) } }] }) }
    if (op === 'DeleteMessage') vuelo.delete(d.ReceiptHandle); js({}) }).listen(PSQS, '127.0.0.1', () => console.log('IA, video y cola simulados')) }
