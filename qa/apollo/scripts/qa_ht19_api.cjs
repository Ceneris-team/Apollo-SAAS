// API compilada en :3119 con el rol sin BYPASSRLS de apollo_ht19. Sin S3: el PDF del certificado no es parte de HT-19.
const path=require('path'),sec=require('../_local/ht19/secretos.json')
Object.assign(process.env,{DATABASE_URL:sec.run,JWT_ACCESS_SECRET:sec.jwt,SQS_WORKER_ENABLED:'false',MATERIALES_WORKER:'false',RENDER_WORKER:'false',VIDEO_HLS_WORKER:'false',TRANSCRIBE_WORKER:'false',PORT:'3119',LOG_LEVEL:'warn',
 AWS_REGION:'us-east-1',AWS_ACCESS_KEY_ID:'qa',AWS_SECRET_ACCESS_KEY:'qa-local',S3_MATERIALES_BUCKET:'ht19',AWS_ENDPOINT_URL_S3:'http://s3.localhost.localstack.cloud:4619',CERTIFICADOS_URL_BASE:'http://certificados.qa-ht19.test'})
const api=path.resolve(__dirname,'../../../apps/api'),{S3Client,CreateBucketCommand}=require('module').createRequire(api+'/package.json')('@aws-sdk/client-s3')
new S3Client({region:'us-east-1',endpoint:process.env.AWS_ENDPOINT_URL_S3}).send(new CreateBucketCommand({Bucket:'ht19'})).catch(e=>console.log('bucket:',e.name)).finally(()=>{process.chdir(api);require(path.resolve('dist/main.js'))})
