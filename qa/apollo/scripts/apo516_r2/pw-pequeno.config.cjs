// QA APO-516 R2: laptop (Edge), Android emulado (Edge) e iPhone emulado (WebKit).
const {defineConfig,devices}=require('../../../../apps/api/node_modules/playwright/test'),S=process.env.QA_SALIDA
module.exports=defineConfig({testDir:__dirname,testMatch:'pequeno.spec.cjs',workers:1,fullyParallel:false,timeout:60000,expect:{timeout:12000},outputDir:process.env.QA_TMP+'/pw',reporter:[['list'],['html',{outputFolder:S,open:'never'}]],use:{baseURL:process.env.QA_WEB,locale:'es-PE',actionTimeout:12000},
 projects:[{name:'laptop',use:{channel:'msedge',viewport:{width:1440,height:900}}},{name:'android',use:{...devices['Pixel 7'],channel:'msedge'}},{name:'iphone',use:{...devices['iPhone 15'],...(process.env.QA_WEBKIT?{launchOptions:{executablePath:process.env.QA_WEBKIT}}:{})}}]})
