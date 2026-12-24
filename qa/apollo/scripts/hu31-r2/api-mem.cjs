const path=require('path'),sec=require('./secretos.json')
Object.assign(process.env,{DATABASE_URL:sec.run,JWT_ACCESS_SECRET:require('crypto').createHash('sha256').update('hu31'+sec.rol).digest('hex'),PORT:'3132',LOG_LEVEL:'warn',PUBLIC_APP_URL:'http://localhost:5331',
 SQS_WORKER_ENABLED:'false',SQS_QUEUE_URL:'http://127.0.0.1:4641/000000000000/qa',AWS_ENDPOINT_URL_SQS:'http://127.0.0.1:4641',MATERIALES_WORKER:'false',RENDER_WORKER:'false',VIDEO_HLS_WORKER:'false',TRANSCRIBE_WORKER:'false',CERTIFICADOS_WORKER:'false',S3_IDENTIDAD_BUCKET:'',
 AWS_REGION:'us-east-1',AWS_ACCESS_KEY_ID:'qa-falso',AWS_SECRET_ACCESS_KEY:'qa-falso',AWS_ENDPOINT_URL_BEDROCK_RUNTIME:'http://127.0.0.1:4640',CAPACITACION_IA_URL:'',
 AI_GATEWAY_PROVIDER:'bedrock',AI_GATEWAY_MODEL_ID:'qa.modelo-simulado',AI_GATEWAY_INPUT_USD_PER_MILLION:'1',AI_GATEWAY_OUTPUT_USD_PER_MILLION:'5',AI_GATEWAY_CACHE_READ_USD_PER_MILLION:'0.1',AI_GATEWAY_CACHE_WRITE_USD_PER_MILLION:'1.25'})
process.chdir('C:/Proyectos/APOLO/Apollo-SAAS/apps/api'); require(path.resolve('dist/main.js'))
