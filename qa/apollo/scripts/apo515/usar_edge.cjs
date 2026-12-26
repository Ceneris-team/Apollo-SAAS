// Entorno de QA para la regresión de HU-06: Edge en lugar del Chromium que falta y el mismo ajuste de BigInt que hace main.ts (este spec antiguo no pasa por main.ts).
const R=require('path').resolve(__dirname,'../../../..'),{chromium}=require(R+'/apps/api/node_modules/playwright'),lanzar=chromium.launch.bind(chromium)
chromium.launch=o=>lanzar({...o,channel:'msedge'})
BigInt.prototype.toJSON??=function(){return Number(this)}
