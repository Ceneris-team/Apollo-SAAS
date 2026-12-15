// API compilada para QA HT-13.
const {env,L}=require('./qa_ht13_env.cjs'),fs=require('fs');Object.assign(process.env,env);fs.mkdirSync(L+'/run',{recursive:true});process.chdir(L+'/run');require('C:/Proyectos/APOLO/Apollo-SAAS/apps/api/dist/main.js')
