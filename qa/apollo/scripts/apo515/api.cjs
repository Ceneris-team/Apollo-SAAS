// QA APO-515: API compilada de dev 1dd323ef con el rol restringido (sin BYPASSRLS) y sin servicios externos.
const path=require('path'),R=path.resolve(__dirname,'../../../..'),sec=require(process.env.QA_TMP+'/apo515.json')
Object.assign(process.env,{DATABASE_URL:sec.run,JWT_ACCESS_SECRET:sec.jwt,PORT:'3134',LOG_LEVEL:'warn',PUBLIC_APP_URL:'http://localhost:5334',SQS_WORKER_ENABLED:'false',MATERIALES_WORKER:'false',RENDER_WORKER:'false',VIDEO_HLS_WORKER:'false',TRANSCRIBE_WORKER:'false',CERTIFICADOS_WORKER:'false',S3_IDENTIDAD_BUCKET:'',SENTRY_DSN:'',AWS_REGION:'us-east-1',AWS_ACCESS_KEY_ID:'qa-falso',AWS_SECRET_ACCESS_KEY:'qa-falso',CAPACITACION_IA_URL:''})
process.chdir(R+'/apps/api')
// Entorno: este equipo no tiene el Chromium de Playwright (solo lo usa la generación de PDF, ajena al ticket); se usa Edge.
const {chromium}=require('module').createRequire(R+'/apps/api/package.json')('playwright'),lanzar=chromium.launch.bind(chromium);chromium.launch=o=>lanzar({...o,channel:'msedge'})
require(path.resolve('dist/main.js'))
