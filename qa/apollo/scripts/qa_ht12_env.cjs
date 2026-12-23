// Variables de la API y el worker para QA HT-12: las mismas que deja CDK, apuntando a la nube simulada.
const fs=require('fs'),crypto=require('crypto'),path=require('path'),L=path.join(__dirname,'../_local/ht12'),f=L+'/secretos.json'
const sec=JSON.parse(fs.readFileSync(f)),N='http://127.0.0.1:4612'
module.exports={sec,L,env:{DATABASE_URL:sec.run,JWT_ACCESS_SECRET:crypto.createHash('sha256').update('ht12'+sec.rol).digest('hex'),SQS_WORKER_ENABLED:'false',MATERIALES_WORKER:'false',RENDER_WORKER:'false',VIDEO_HLS_WORKER:'false',TRANSCRIBE_WORKER:'false',PORT:(process.env.HT12_API||'3612'),LOG_LEVEL:'warn',
 AWS_REGION:'us-east-1',AWS_ACCESS_KEY_ID:'qa',AWS_SECRET_ACCESS_KEY:'qa-local',S3_MATERIALES_BUCKET:'ht12-mat',S3_VIDEO_OUTPUT_BUCKET:'ht12-video',MEDIACONVERT_ROLE_ARN:'arn:aws:iam::000000000000:role/qa',TRANSCRIBE_DATA_ACCESS_ROLE_ARN:'arn:aws:iam::000000000000:role/qa-t',
 AWS_ENDPOINT_URL_S3:'http://s3.localhost.localstack.cloud:4612',AWS_ENDPOINT_URL_MEDIACONVERT:N,AWS_ENDPOINT_URL_TRANSCRIBE:N,
 CLOUDFRONT_DOMAIN:('localhost:'+(process.env.HT12_BORDE||8612)),CLOUDFRONT_MEDIA_KEY_PAIR_ID:'KQAHT12',CLOUDFRONT_MEDIA_PRIVATE_KEY:sec.privada,PUBLIC_APP_URL:('https://localhost:'+(process.env.HT12_BORDE||8612))}}
