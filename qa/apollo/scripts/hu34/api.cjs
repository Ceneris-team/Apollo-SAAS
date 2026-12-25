// QA HU-34: API compilada de dev 1dd323ef, rol sin BYPASSRLS, IA y cola simuladas (nube.cjs de HU-31)
const path=require('path'),R=path.resolve(__dirname,'../../../..'),sec=require(process.env.QA_TMP+'/hu34.json')
Object.assign(process.env,{DATABASE_URL:sec.run,JWT_ACCESS_SECRET:require('crypto').randomBytes(32).toString('hex'),PORT:'3134',LOG_LEVEL:'warn',PUBLIC_APP_URL:'http://localhost:5334',SQS_WORKER_ENABLED:'true',SQS_QUEUE_URL:'http://127.0.0.1:4641/000000000000/qa',AWS_ENDPOINT_URL_SQS:'http://127.0.0.1:4641',MATERIALES_WORKER:'false',RENDER_WORKER:'false',VIDEO_HLS_WORKER:'false',TRANSCRIBE_WORKER:'false',CERTIFICADOS_WORKER:'false',S3_IDENTIDAD_BUCKET:'',AWS_REGION:'us-east-1',AWS_ACCESS_KEY_ID:'qa-falso',AWS_SECRET_ACCESS_KEY:'qa-falso',AWS_ENDPOINT_URL_BEDROCK_RUNTIME:'http://127.0.0.1:4640',CAPACITACION_IA_URL:'',AI_GATEWAY_PROVIDER:'bedrock',AI_GATEWAY_MODEL_ID:'qa.modelo-simulado',AI_GATEWAY_INPUT_USD_PER_MILLION:'1',AI_GATEWAY_OUTPUT_USD_PER_MILLION:'5',AI_GATEWAY_CACHE_READ_USD_PER_MILLION:'0.1',AI_GATEWAY_CACHE_WRITE_USD_PER_MILLION:'1.25'})
process.chdir(R+'/apps/api')
// Entorno: en este equipo no está el Chromium de Playwright (solo lo usa la generación de PDF, ajena a HU-34); se usa Edge.
const {chromium}=require('module').createRequire(R+'/apps/api/package.json')('playwright'),lanzar=chromium.launch.bind(chromium);chromium.launch=o=>lanzar({...o,channel:'msedge'})
if(process.env.QA_ENSAYO)require('./ensayo.cjs').api()
require(path.resolve('dist/main.js'))
