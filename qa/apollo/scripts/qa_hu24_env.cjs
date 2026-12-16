// QA HU-24 (APO-116): variables de la API con Amazon Bedrock apuntando a la IA simulada. Todo lo demás es real (API compilada, PostgreSQL, cliente).
const fs = require('fs'), crypto = require('crypto'), path = require('path')
const L = path.join(__dirname, '../_local/hu24'), f = L + '/secretos.json', RAIZ = path.join(__dirname, '../../..')
const sec = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : {}
const IA = 'http://127.0.0.1:4624', API = 'http://127.0.0.1:3624', WEB = 'http://localhost:8624'
const id = (g, n) => `11600000-0000-4000-8${String(g).padStart(3, '0')}-` + String(n).padStart(12, '0')
module.exports = { sec, L, RAIZ, IA, API, WEB, id, env: {
  DATABASE_URL: sec.run, JWT_ACCESS_SECRET: crypto.createHash('sha256').update('hu24' + sec.rol).digest('hex'), PORT: '3624', LOG_LEVEL: 'warn', PUBLIC_APP_URL: WEB,
  SQS_WORKER_ENABLED: 'false', MATERIALES_WORKER: 'false', RENDER_WORKER: 'false', VIDEO_HLS_WORKER: 'false', TRANSCRIBE_WORKER: 'false', CERTIFICADOS_WORKER: 'false',
  AWS_REGION: 'us-east-1', AWS_ACCESS_KEY_ID: 'qa', AWS_SECRET_ACCESS_KEY: 'qa-local', AWS_MAX_ATTEMPTS: '1', AWS_ENDPOINT_URL_BEDROCK_RUNTIME: IA, AWS_ENDPOINT_URL_S3: IA, S3_MATERIALES_BUCKET: 'hu24-mat',
  AI_GATEWAY_PROVIDER: 'bedrock', AI_GATEWAY_MODEL_ID: 'qa.modelo-simulado', AI_GATEWAY_INPUT_USD_PER_MILLION: '3', AI_GATEWAY_OUTPUT_USD_PER_MILLION: '15', AI_GATEWAY_CACHE_READ_USD_PER_MILLION: '0.3', AI_GATEWAY_CACHE_WRITE_USD_PER_MILLION: '3.75' } }
