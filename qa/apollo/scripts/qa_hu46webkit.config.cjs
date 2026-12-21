const path = require('node:path')
const { defineConfig } = require('../../../apps/api/node_modules/playwright/test')
const ev = path.resolve(__dirname, process.env.HU46_SALIDA || '../_local/hu46/capturas')
module.exports = defineConfig({
  testDir: __dirname, testMatch: 'qa_hu46webkit.spec.cjs', workers: 1, timeout: 60000, expect: { timeout: 12000 },
  outputDir: path.join(ev, 'playwright-work'),
  use: { browserName: 'webkit', locale: 'es-PE', trace: 'off', launchOptions: process.env.WK ? { executablePath: process.env.WK } : {} },
  reporter: [['list'], ['html', { outputFolder: path.join(ev, 'playwright-html'), open: 'never' }]],
})
