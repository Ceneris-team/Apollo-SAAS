// QA APO-515 · regresión de HU-06 (inicio de sesión) sobre la API compilada de dev. El setup solo cambia el Chromium que falta por Edge.
const R=require('path').resolve(__dirname,'../../../..')
module.exports={rootDir:R+'/apps/api',testMatch:['<rootDir>/test/qa-hu06-r2-api.cjs'],testEnvironment:'node',transform:{},setupFiles:[__dirname+'/usar_edge.cjs'],testTimeout:30000}
