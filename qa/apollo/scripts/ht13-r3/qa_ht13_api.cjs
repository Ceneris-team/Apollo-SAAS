// API compilada para QA HT-13.
const {env,L}=require('./qa_ht13_env.cjs'),fs=require('fs');Object.assign(process.env,env);fs.mkdirSync(L+'/run'+(process.env.HT13_K||''),{recursive:true});process.chdir(L+'/run'+(process.env.HT13_K||''));require('C:/Proyectos/APOLO/Apollo-SAAS/apps/api/dist/main.js')
