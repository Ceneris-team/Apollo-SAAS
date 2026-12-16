// API compilada en :3162, rol sin BYPASSRLS de apollo_hu62 y almacén S3 local (SeaweedFS, :4562) para el PDF.
const path=require('path'),sec=require('../_local/hu62/secretos.json')
Object.assign(process.env,{DATABASE_URL:sec.run,JWT_ACCESS_SECRET:require('crypto').randomBytes(48).toString('hex'),SQS_WORKER_ENABLED:'false',MATERIALES_WORKER:'false',RENDER_WORKER:'false',VIDEO_HLS_WORKER:'false',TRANSCRIBE_WORKER:'false',PORT:'3162',LOG_LEVEL:'warn',
 AWS_REGION:'us-east-1',AWS_ACCESS_KEY_ID:'qa',AWS_SECRET_ACCESS_KEY:'qa-local',S3_MATERIALES_BUCKET:'hu62',AWS_ENDPOINT_URL_S3:'http://s3.localhost.localstack.cloud:4562',CERTIFICADOS_URL_BASE:'http://certificados.qa-hu62.test'})
const api=path.resolve(__dirname,'../../../apps/api'),{S3Client,CreateBucketCommand}=require('module').createRequire(api+'/package.json')('@aws-sdk/client-s3')
new S3Client({region:'us-east-1',endpoint:process.env.AWS_ENDPOINT_URL_S3}).send(new CreateBucketCommand({Bucket:'hu62'})).catch(e=>console.log('bucket:',e.name)).finally(()=>{process.chdir(api);require(path.resolve('dist/main.js'))})
