// QA HU-04: API compilada de dev. HU04_BASE = copia de la base, HU04_PUERTO = puerto. TZ=UTC, como el contenedor node:24-bookworm-slim.
const path=require('path'),n=process.env.HU04_BASE||'hu29_hu04',b=require('../../base/'+n+'.json'),P=process.env.HU04_PUERTO||'3297'
Object.assign(process.env,{TZ:'UTC',DATABASE_URL:b.run,JWT_ACCESS_SECRET:require('crypto').createHash('sha256').update('hu04'+b.clave).digest('hex'),PORT:P,LOG_LEVEL:'warn',PUBLIC_APP_URL:'http://localhost:5304',
 SQS_WORKER_ENABLED:'false',SQS_QUEUE_URL:'',MATERIALES_WORKER:'false',RENDER_WORKER:'false',VIDEO_HLS_WORKER:'false',TRANSCRIBE_WORKER:'false',CERTIFICADOS_WORKER:'false',S3_IDENTIDAD_BUCKET:'',
 AWS_ENDPOINT_URL_S3:'http://127.0.0.1:4566',S3_ENDPOINT:'http://127.0.0.1:4566',S3_FORCE_PATH_STYLE:'true',S3_MATERIALES_BUCKET:'apollo-qa-hu03',
 AWS_REGION:'us-east-1',...(k=>({AWS_ACCESS_KEY_ID:k.accessKey,AWS_SECRET_ACCESS_KEY:k.secretKey}))(require('../../hu20-s3/s3.json').identities[0].credentials[0]),AWS_ENDPOINT_URL_BEDROCK_RUNTIME:'http://127.0.0.1:4604',CAPACITACION_IA_URL:'',
 AI_GATEWAY_PROVIDER:'bedrock',AI_GATEWAY_MODEL_ID:'qa.modelo-simulado',AI_GATEWAY_INPUT_USD_PER_MILLION:'1',AI_GATEWAY_OUTPUT_USD_PER_MILLION:'5',AI_GATEWAY_CACHE_READ_USD_PER_MILLION:'0.1',AI_GATEWAY_CACHE_WRITE_USD_PER_MILLION:'1.25'})
process.chdir('C:/Proyectos/APOLO/Apollo-SAAS/apps/api'); require(path.resolve('dist/main.js'))
