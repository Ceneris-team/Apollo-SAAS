// API compilada en :3156, rol sin BYPASSRLS de apollo_hu56 y almacén S3 local (SeaweedFS, :4656) para el PDF.
const path=require('path'),K=+(process.env.HU56_K??0),sec={...require('../../_local/hu56-r5/secretos.json')}; if(K) sec.run=sec.run.replace('/apollo_hu56_r5','/apollo_hu56_r5_k'+K)
Object.assign(process.env,{DATABASE_URL:sec.run,JWT_ACCESS_SECRET:sec.jwt,SQS_WORKER_ENABLED:'false',MATERIALES_WORKER:'false',RENDER_WORKER:'false',VIDEO_HLS_WORKER:'false',TRANSCRIBE_WORKER:'false',PUBLIC_APP_URL:'http://localhost:'+(5256+K),PORT:String(3156+K),LOG_LEVEL:'warn',
 AWS_REGION:'us-east-1',AWS_ACCESS_KEY_ID:'qa',AWS_SECRET_ACCESS_KEY:'qa-local',S3_MATERIALES_BUCKET:'hu56',AWS_ENDPOINT_URL_S3:'http://s3.localhost.localstack.cloud:4656',CERTIFICADOS_URL_BASE:'http://certificados.qa-hu56.test'})
const api=path.resolve(__dirname,'../../../../apps/api'),{S3Client,CreateBucketCommand}=require('module').createRequire(api+'/package.json')('@aws-sdk/client-s3')
new S3Client({region:'us-east-1',endpoint:process.env.AWS_ENDPOINT_URL_S3}).send(new CreateBucketCommand({Bucket:'hu56'})).catch(e=>console.log('bucket:',e.name)).finally(()=>{process.chdir(api);require(path.resolve('dist/main.js'))})



