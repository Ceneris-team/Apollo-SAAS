// Playwright de HT-22 (web :5418): laptop con Edge, iPhone 15 (WebKit) y Pixel 7 (Edge), emulados
const {defineConfig,devices}=require(process.env.PW_TEST),salida=process.env.HT22_SALIDA,dns={args:['--host-resolver-rules=MAP apollo-ht22.test 127.0.0.1']}
const comun={baseURL:'http://localhost:5418',locale:'es-PE',timezoneId:'America/Lima',acceptDownloads:true}
module.exports=defineConfig({testDir:__dirname,testMatch:'qa_ht22_ui.spec.cjs',workers:1,timeout:60000,outputDir:__dirname+'/../_local/ht22/ui',reporter:[['list'],['html',{outputFolder:salida+'/playwright-html',open:'never'}]],
 projects:[{name:'Laptop',use:{...comun,channel:'msedge',viewport:{width:1366,height:768},launchOptions:dns}},{name:'iPhone 15',use:{...devices['iPhone 15'],...comun,launchOptions:{executablePath:process.env.HT22_WEBKIT}}},{name:'Pixel 7',use:{...devices['Pixel 7'],...comun,channel:'msedge',launchOptions:dns}}]})
