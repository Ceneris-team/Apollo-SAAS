// QA HU-32: API compilada de dev sobre la copia hu32_r1 (rol sin BYPASSRLS)
const path=require('path'),sec=require('../base/hu32_r1.json')
Object.assign(process.env,{DATABASE_URL:sec.run,JWT_ACCESS_SECRET:require('crypto').randomBytes(32).toString('hex'),PORT:'3132',LOG_LEVEL:'warn',PUBLIC_APP_URL:'http://localhost:5332',SQS_WORKER_ENABLED:'false',MATERIALES_WORKER:'false',RENDER_WORKER:'false',VIDEO_HLS_WORKER:'false',TRANSCRIBE_WORKER:'false',CERTIFICADOS_WORKER:'false',S3_IDENTIDAD_BUCKET:'',AWS_REGION:'us-east-1',AWS_ACCESS_KEY_ID:'qa-falso',AWS_SECRET_ACCESS_KEY:'qa-falso',AWS_ENDPOINT_URL_BEDROCK_RUNTIME:'http://127.0.0.1:4649'})
process.chdir('C:/Proyectos/APOLO/Apollo-SAAS/apps/api');require(path.resolve('dist/main.js'))
