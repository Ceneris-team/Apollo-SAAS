// QA HU-29: API compilada de dev contra la copia QA_K, con IA y cola simuladas. TZ=UTC, como el contenedor.
const path=require('path'),{b,P,R,PRECIO}=require('./lib.cjs')
Object.assign(process.env,{TZ:'UTC',DATABASE_URL:b.run,JWT_ACCESS_SECRET:require('crypto').createHash('sha256').update('hu29'+b.clave).digest('hex'),PORT:String(P.api),LOG_LEVEL:'warn',PUBLIC_APP_URL:'http://localhost:'+P.web,SENTRY_DSN:'',
 SQS_WORKER_ENABLED:'true',SQS_QUEUE_URL:`http://127.0.0.1:${P.sqs}/000000000000/qa`,AWS_ENDPOINT_URL_SQS:'http://127.0.0.1:'+P.sqs,MATERIALES_WORKER:'false',RENDER_WORKER:'false',VIDEO_HLS_WORKER:'false',TRANSCRIBE_WORKER:'false',CERTIFICADOS_WORKER:'false',RECERTIFICACION_WORKER:'false',S3_IDENTIDAD_BUCKET:'',CAPACITACION_IA_URL:'',
 AWS_REGION:'us-east-1',AWS_ACCESS_KEY_ID:'qa',AWS_SECRET_ACCESS_KEY:'qa-local',AWS_MAX_ATTEMPTS:'1',AWS_ENDPOINT_URL_BEDROCK_RUNTIME:'http://127.0.0.1:'+P.ia,AWS_ENDPOINT_URL_S3:'http://127.0.0.1:4566',S3_FORCE_PATH_STYLE:'true',S3_MATERIALES_BUCKET:'hu29-mat',
 AI_GATEWAY_PROVIDER:'bedrock',AI_GATEWAY_MODEL_ID:'qa.modelo-simulado',AI_GATEWAY_INPUT_USD_PER_MILLION:String(PRECIO.e),AI_GATEWAY_OUTPUT_USD_PER_MILLION:String(PRECIO.s),AI_GATEWAY_CACHE_READ_USD_PER_MILLION:String(PRECIO.l),AI_GATEWAY_CACHE_WRITE_USD_PER_MILLION:String(PRECIO.w)})
process.chdir(R+'/apps/api');require(path.resolve('dist/main.js'))
