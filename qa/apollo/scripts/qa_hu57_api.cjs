// API HU-57: rol sin BYPASSRLS, S3 local (SeaweedFS en 4577). HU57_PUERTO / HU57_ENV (JSON) para variantes.
const path=require('path'),sec=require('../_local/hu57/secretos.json')
const dist='C:/Proyectos/APOLO/Apollo-SAAS/apps/api/dist/main.js'
Object.assign(process.env,{DATABASE_URL:sec.run,JWT_ACCESS_SECRET:require('crypto').createHash('sha256').update('hu57'+sec.rol).digest('hex'),SQS_WORKER_ENABLED:'false',MATERIALES_WORKER:'false',RENDER_WORKER:'false',VIDEO_HLS_WORKER:'false',TRANSCRIBE_WORKER:'false',PORT:process.env.HU57_PUERTO||'3157',LOG_LEVEL:'info',
 AWS_REGION:'us-east-1',AWS_ACCESS_KEY_ID:'qa',AWS_SECRET_ACCESS_KEY:'qa-local',S3_MATERIALES_BUCKET:'hu57',AWS_ENDPOINT_URL_S3:'http://s3.localhost.localstack.cloud:4577',CERTIFICADOS_URL_BASE:'http://localhost:5257',...JSON.parse(process.env.HU57_ENV||'{}')})
process.chdir(path.join(__dirname,'../_local/hu57/run')); require(dist)
