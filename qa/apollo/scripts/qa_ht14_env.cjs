// QA HT-14 (APO-379): API real con el SDK real de AWS apuntando a un Bedrock simulado. No se llama a ningún modelo ni se generan cargos.
const fs = require('fs'), path = require('path'), crypto = require('crypto')
const L = path.join(__dirname, '../_local/ht14'), RAIZ = path.join(__dirname, '../../..'), f = L + '/secretos.json'
const sec = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : {}
const IA = 'http://127.0.0.1:4679', CTRL_IA = 'http://127.0.0.1:4680', API = 'http://127.0.0.1:3679', CTRL_API = 'http://127.0.0.1:3680', WEB = 'http://localhost:8679'
const id = (g, n) => `37900000-0000-4000-8${String(g).padStart(3, '0')}-` + String(n).padStart(12, '0')
const PRECIOS = { in: 3, out: 15, leer: 0.3, escribir: 3.75 }
module.exports = { sec, L, RAIZ, IA, CTRL_IA, API, CTRL_API, WEB, id, PRECIOS, env: {
  DATABASE_URL: sec.run, JWT_ACCESS_SECRET: crypto.createHash('sha256').update('ht14' + sec.rol).digest('hex'), PORT: '3679', LOG_LEVEL: 'warn', PUBLIC_APP_URL: WEB,
  SQS_WORKER_ENABLED: 'false', MATERIALES_WORKER: 'false', RENDER_WORKER: 'false', VIDEO_HLS_WORKER: 'false', TRANSCRIBE_WORKER: 'false', CERTIFICADOS_WORKER: 'false',
  AWS_REGION: 'us-east-1', AWS_ACCESS_KEY_ID: 'qa', AWS_SECRET_ACCESS_KEY: 'qa-local', AWS_MAX_ATTEMPTS: '1', AWS_ENDPOINT_URL_BEDROCK_RUNTIME: IA, AWS_ENDPOINT_URL_S3: IA, S3_MATERIALES_BUCKET: 'ht14-mat',
  AI_GATEWAY_PROVIDER: 'bedrock', AI_GATEWAY_MODEL_ID: 'qa.modelo-1', AI_GATEWAY_INPUT_USD_PER_MILLION: '3', AI_GATEWAY_OUTPUT_USD_PER_MILLION: '15', AI_GATEWAY_CACHE_READ_USD_PER_MILLION: '0.3', AI_GATEWAY_CACHE_WRITE_USD_PER_MILLION: '3.75' } }
