// API compilada en :3120 con el rol sin BYPASSRLS de apollo_ht20. Sin S3: el PDF del certificado no es parte de HT-20.
const path=require('path'),sec=require('../_local/ht20/secretos.json')
Object.assign(process.env,{DATABASE_URL:sec.run,JWT_ACCESS_SECRET:sec.jwt,SQS_WORKER_ENABLED:'false',MATERIALES_WORKER:'false',RENDER_WORKER:'false',VIDEO_HLS_WORKER:'false',TRANSCRIBE_WORKER:'false',PORT:'3120',LOG_LEVEL:'warn',
 AWS_REGION:'us-east-1',AWS_ACCESS_KEY_ID:'qa',AWS_SECRET_ACCESS_KEY:'qa-local',S3_MATERIALES_BUCKET:'ht20',AWS_ENDPOINT_URL_S3:'http://s3.localhost.localstack.cloud:4620',CERTIFICADOS_URL_BASE:'http://certificados.qa-ht20.test'})
const api=path.resolve(__dirname,'../../../apps/api'),{S3Client,CreateBucketCommand}=require('module').createRequire(api+'/package.json')('@aws-sdk/client-s3')
new S3Client({region:'us-east-1',endpoint:process.env.AWS_ENDPOINT_URL_S3}).send(new CreateBucketCommand({Bucket:'ht20'})).catch(e=>console.log('bucket:',e.name)).finally(()=>{process.chdir(api);require(path.resolve('dist/main.js'))})
