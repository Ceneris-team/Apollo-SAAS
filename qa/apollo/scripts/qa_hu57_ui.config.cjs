// Playwright de HU-57 (web :5257, API :3157): laptop con Edge, iPhone 15 con WebKit y Pixel 7 con Edge (emulados, sin APK)
const {defineConfig,devices}=require(process.env.PW_TEST),salida=process.env.HU57_SALIDA
const comun={baseURL:'http://localhost:5257',locale:'es-PE',timezoneId:'America/Lima',acceptDownloads:true}
module.exports=defineConfig({testDir:__dirname,testMatch:'qa_hu57_ui.spec.cjs',workers:1,timeout:90000,expect:{timeout:10000},outputDir:__dirname+'/../_local/hu57/ui/resultados',
 reporter:[['list'],['html',{outputFolder:salida+'/playwright-html',open:'never'}],['json',{outputFile:salida+'/playwright-resultados.json'}]],
 projects:[{name:'Laptop',use:{...comun,channel:'msedge',viewport:{width:1366,height:768}}},
  {name:'iPhone 15',use:{...devices['iPhone 15'],...comun,launchOptions:{executablePath:process.env.HU57_WEBKIT}}},
  {name:'Pixel 7',use:{...devices['Pixel 7'],...comun,channel:'msedge'}}]})
