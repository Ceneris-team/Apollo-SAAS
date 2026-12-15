// Variables de la API y los workers para QA HT-13: las mismas que deja CDK, apuntando a la nube simulada.
const fs=require('fs'),crypto=require('crypto'),path=require('path'),L=path.join(__dirname,'../_local/ht13'),f=L+'/secretos.json'
const sec=fs.existsSync(f)?JSON.parse(fs.readFileSync(f)):{},N='http://127.0.0.1:4613'
const id=(g,n)=>`37500000-0000-4000-8${String(g).padStart(3,'0')}-`+String(n).padStart(12,'0')
module.exports={sec,L,N,id,API:'http://127.0.0.1:3613',WEB:'http://localhost:8613',env:{DATABASE_URL:sec.run,JWT_ACCESS_SECRET:crypto.createHash('sha256').update('ht13'+sec.rol).digest('hex'),SQS_WORKER_ENABLED:'false',MATERIALES_WORKER:'false',RENDER_WORKER:'false',VIDEO_HLS_WORKER:'false',TRANSCRIBE_WORKER:'false',PORT:'3613',LOG_LEVEL:'warn',
 AWS_REGION:'us-east-1',AWS_ACCESS_KEY_ID:'qa',AWS_SECRET_ACCESS_KEY:'qa-local',AWS_MAX_ATTEMPTS:'1',S3_MATERIALES_BUCKET:'ht13-mat',S3_VIDEO_OUTPUT_BUCKET:'ht13-video',MEDIACONVERT_ROLE_ARN:'arn:aws:iam::000000000000:role/qa',TRANSCRIBE_DATA_ACCESS_ROLE_ARN:'arn:aws:iam::000000000000:role/qa-t',
 AWS_ENDPOINT_URL_S3:'http://s3.localhost.localstack.cloud:4613',AWS_ENDPOINT_URL_MEDIACONVERT:N,AWS_ENDPOINT_URL_TRANSCRIBE:N,PUBLIC_APP_URL:'http://localhost:8613'}}
