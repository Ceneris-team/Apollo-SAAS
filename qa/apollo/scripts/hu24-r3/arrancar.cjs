// Arranca IA/cola/video simulados, API y web de cada HU24_K.
const { spawn } = require('child_process'), fs = require('fs'), R = 'C:/Proyectos/APOLO/Apollo-SAAS', pids = {}
const go = (n, a, cwd, env) => { const f = fs.openSync(`${__dirname}/${n}.log`, 'w'), p = spawn(process.execPath, a, { cwd, env: { ...process.env, ...env }, detached: true, windowsHide: true, stdio: ['ignore', f, f] }); p.unref(); pids[n] = p.pid }
for (const K of ['0', '1', '2', '3']) { go('nube' + K, ['qa_hu24_ia.cjs'], __dirname, { HU24_K: K }); go('api' + K, ['qa_hu24_api.cjs'], __dirname, { HU24_K: K }); go('web' + K, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(8640 + +K), '--strictPort'], R + '/apps/client', { APOLLO_API_URL: 'http://127.0.0.1:' + (3640 + +K) }) }
fs.writeFileSync(__dirname + '/pids.json', JSON.stringify(pids))
