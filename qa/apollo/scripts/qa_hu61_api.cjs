// Arranca la API compilada en :3161 con el rol sin BYPASSRLS de la base apollo_hu61.
const path=require('path'),sec=require('../_local/hu61/secretos.json')
Object.assign(process.env,{DATABASE_URL:sec.run,JWT_ACCESS_SECRET:require('crypto').randomBytes(48).toString('hex'),SQS_WORKER_ENABLED:'false',MATERIALES_WORKER:'false',RENDER_WORKER:'false',VIDEO_HLS_WORKER:'false',PORT:'3161',LOG_LEVEL:'warn'})
process.chdir(path.resolve(__dirname,'../../../apps/api')); require(path.resolve('dist/main.js'))
