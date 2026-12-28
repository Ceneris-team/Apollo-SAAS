// QA APO-515 R4: API compilada de dev fe3d0d06, rol sin BYPASSRLS, sin servicios externos. QA_TMP = carpeta del entorno, QA_API = puerto.
const path=require('path'),R=path.resolve(__dirname,'../../../..'),sec=require(path.resolve(process.env.QA_TMP)+'/apo515.json')
Object.assign(process.env,{DATABASE_URL:sec.run,JWT_ACCESS_SECRET:sec.jwt,PORT:process.env.QA_API,LOG_LEVEL:'warn',PUBLIC_APP_URL:process.env.QA_WEB,SQS_WORKER_ENABLED:'false',MATERIALES_WORKER:'false',RENDER_WORKER:'false',VIDEO_HLS_WORKER:'false',TRANSCRIBE_WORKER:'false',CERTIFICADOS_WORKER:'false',S3_IDENTIDAD_BUCKET:'',SENTRY_DSN:'',AWS_REGION:'us-east-1',AWS_ACCESS_KEY_ID:'qa-falso',AWS_SECRET_ACCESS_KEY:'qa-falso',CAPACITACION_IA_URL:''})
process.chdir(R+'/apps/api');require(path.resolve('dist/main.js'))
