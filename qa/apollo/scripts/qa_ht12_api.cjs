// API compilada para QA HT-12. HT12_ENV (JSON) para variantes.
const {env,L}=require('./qa_ht12_env.cjs'),fs=require('fs');Object.assign(process.env,env,JSON.parse(process.env.HT12_ENV||'{}'));fs.mkdirSync(L+'/run',{recursive:true});process.chdir(L+'/run');require('C:/Proyectos/APOLO/Apollo-SAAS/apps/api/dist/main.js')
