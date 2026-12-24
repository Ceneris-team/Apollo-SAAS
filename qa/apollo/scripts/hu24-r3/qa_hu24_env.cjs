// QA HU-24 (APO-116): variables de la API con Amazon Bedrock apuntando a la IA simulada. Todo lo demás es real (API compilada, PostgreSQL, cliente).
const fs = require('fs'), crypto = require('crypto'), path = require('path')
// R3: HU24_K = 0 (API), 1 laptop, 2 Pixel 7, 3 iPhone 15: base, IA simulada, API y web propias. Las bases salen de apollo_qa_base (base.cjs copiar hu24_r3).
const RAIZ = 'C:/Proyectos/APOLO/Apollo-SAAS', L = RAIZ + '/qa/apollo/_local/hu24-r3', K = Number(process.env.HU24_K || 0)
const b = JSON.parse(fs.readFileSync(RAIZ + '/qa/apollo/_local/base/hu24_r3.json')), con = u => u.replace(b.db, b.db + '_k' + K)
const sec = { run: con(b.run), admin: con(b.admin), usuario: b.clave, rol: b.clave }, PIA = 4640 + K * 3, PCTRL = PIA + 1, PSQS = PIA + 2, PAPI = 3640 + K, PWEB = 8640 + K
const IA = 'http://127.0.0.1:' + PIA, API = 'http://127.0.0.1:' + PAPI, WEB = 'http://localhost:' + PWEB
const id = (g, n) => `11600000-0000-4000-8${String(g).padStart(3, '0')}-` + String(n).padStart(12, '0')
module.exports = { sec, b, K, L, RAIZ, PIA, PCTRL, PSQS, PAPI, PWEB, IA, API, WEB, id, env: {
  DATABASE_URL: sec.run, JWT_ACCESS_SECRET: crypto.createHash('sha256').update('hu24' + sec.rol).digest('hex'), PORT: String(PAPI), LOG_LEVEL: 'warn', PUBLIC_APP_URL: WEB,
  SQS_WORKER_ENABLED: 'true', SQS_QUEUE_URL: `http://127.0.0.1:${PSQS}/000000000000/qa`, AWS_ENDPOINT_URL_SQS: `http://127.0.0.1:${PSQS}`, S3_IDENTIDAD_BUCKET: '', CAPACITACION_IA_URL: '', MATERIALES_WORKER: 'false', RENDER_WORKER: 'false', VIDEO_HLS_WORKER: 'false', TRANSCRIBE_WORKER: 'false', CERTIFICADOS_WORKER: 'false',
  AWS_REGION: 'us-east-1', AWS_ACCESS_KEY_ID: 'qa', AWS_SECRET_ACCESS_KEY: 'qa-local', AWS_MAX_ATTEMPTS: '1', AWS_ENDPOINT_URL_BEDROCK_RUNTIME: IA, AWS_ENDPOINT_URL_S3: 'http://127.0.0.1:' + PCTRL, S3_MATERIALES_BUCKET: 'hu24-mat',
  AI_GATEWAY_PROVIDER: 'bedrock', AI_GATEWAY_MODEL_ID: 'qa.modelo-simulado', AI_GATEWAY_INPUT_USD_PER_MILLION: '3', AI_GATEWAY_OUTPUT_USD_PER_MILLION: '15', AI_GATEWAY_CACHE_READ_USD_PER_MILLION: '0.3', AI_GATEWAY_CACHE_WRITE_USD_PER_MILLION: '3.75' } }
