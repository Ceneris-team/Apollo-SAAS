// API compilada para QA HU-24.
const { env, L, RAIZ } = require('./qa_hu24_env.cjs'), fs = require('fs')
Object.assign(process.env, env); fs.mkdirSync(L + '/run', { recursive: true }); process.chdir(RAIZ + '/apps/api'); require(RAIZ + '/apps/api/dist/main.js')
