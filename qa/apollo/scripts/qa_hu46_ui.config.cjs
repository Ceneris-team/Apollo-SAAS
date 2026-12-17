const path = require('node:path')
const { defineConfig } = require('../../../apps/api/node_modules/playwright/test')
const ev = path.resolve(__dirname, process.env.HU46_SALIDA || '../_local/hu46/capturas')

module.exports = defineConfig({
  testDir: __dirname,
  testMatch: 'qa_hu46_*.spec.cjs',
  workers: 1,
  timeout: 100000,
  expect: { timeout: 12000 },
  outputDir: path.join(ev, 'playwright-work'),
  use: { baseURL: 'http://127.0.0.1:5141', channel: 'msedge', locale: 'es-PE', trace: 'off' },
  reporter: [
    ['list'],
    ['html', { outputFolder: path.join(ev, 'playwright-html'), open: 'never' }],
    ['json', { outputFile: path.join(ev, 'playwright-resultados.json') }]
  ],
})

