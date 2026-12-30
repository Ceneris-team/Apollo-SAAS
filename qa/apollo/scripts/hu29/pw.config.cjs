// QA HU-29: QA_K = lap | and | iph, cada una con su base, API y web.
const{defineConfig,devices}=require('../../../../apps/api/node_modules/playwright/test'),L=require('./lib.cjs')
const D={lap:{channel:'msedge',viewport:{width:1366,height:768}},and:{...devices['Pixel 7'],channel:'msedge'},iph:{...devices['iPhone 15']}}[L.K==='reg'?'lap':L.K]
module.exports=defineConfig({testDir:__dirname,testMatch:process.env.QA_SPEC||'ui.spec.cjs',workers:1,timeout:60000,expect:{timeout:8000},use:{baseURL:'http://localhost:'+L.P.web,locale:'es-PE',timezoneId:'America/Lima',...D},projects:[{name:{lap:'laptop',and:'pixel7',iph:'iphone15',reg:'regresion'}[L.K]}],
 outputDir:`${__dirname}/pw-${L.K}`,reporter:[['list'],['html',{outputFolder:`${L.EV}/playwright-${L.K}${process.env.QA_SUF||''}`,open:'never'}],['json',{outputFile:`${__dirname}/pw-${L.K}.json`}]]})
