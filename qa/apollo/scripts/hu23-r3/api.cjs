// MODO: sin (cola sin configurar, 3123) · caida (la cola no responde, 3124) · ok (cola e IA simuladas, 3125)
const path=require('path'),sec=require('./secretos.json'),M=process.argv[2],P={sin:3123,caida:3124,ok:3125}[M]
Object.assign(process.env,{DATABASE_URL:sec.run,JWT_ACCESS_SECRET:require('crypto').createHash('sha256').update('hu23'+sec.rol).digest('hex'),PORT:String(P),LOG_LEVEL:'warn',PUBLIC_APP_URL:'http://localhost:'+(P+2200),
 SQS_WORKER_ENABLED:M==='ok'?'true':'false',MATERIALES_WORKER:'false',RENDER_WORKER:'false',VIDEO_HLS_WORKER:'false',TRANSCRIBE_WORKER:'false',CERTIFICADOS_WORKER:'false',S3_IDENTIDAD_BUCKET:'',
 AWS_REGION:'us-east-1',AWS_ACCESS_KEY_ID:'qa-falso',AWS_SECRET_ACCESS_KEY:'qa-falso',AWS_ENDPOINT_URL_BEDROCK_RUNTIME:'http://127.0.0.1:4650',CAPACITACION_IA_URL:'',
 AI_GATEWAY_PROVIDER:'bedrock',AI_GATEWAY_MODEL_ID:'qa.modelo-simulado',AI_GATEWAY_INPUT_USD_PER_MILLION:'1',AI_GATEWAY_OUTPUT_USD_PER_MILLION:'5',AI_GATEWAY_CACHE_READ_USD_PER_MILLION:'0.1',AI_GATEWAY_CACHE_WRITE_USD_PER_MILLION:'1.25'})
if(M==='sin') process.env.SQS_QUEUE_URL=''; else {const u='http://127.0.0.1:'+(M==='ok'?4651:4699);process.env.SQS_QUEUE_URL=u+'/000000000000/qa';process.env.AWS_ENDPOINT_URL_SQS=u}
process.chdir('C:/Proyectos/APOLO/Apollo-SAAS/apps/api');require(path.resolve('dist/main.js'))
