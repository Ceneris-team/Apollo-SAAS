// Playwright de HU-60 (web :5260, API :3160). PW_TEST = ruta de playwright/test; HU60_SALIDA = carpeta de evidencias.
const salida = process.env.HU60_SALIDA
const { defineConfig } = require(process.env.PW_TEST)
module.exports = defineConfig({
  testDir: __dirname, testMatch: 'qa_hu60_ui.spec.cjs', workers: 1, timeout: 60000, expect: { timeout: 10000 },
  outputDir: __dirname + '/../_local/hu60/playwright-result',
  reporter: [['list'], ['html', { outputFolder: `${salida}/playwright-html`, open: 'never' }], ['json', { outputFile: `${salida}/playwright-resultados.json` }]],
  use: { baseURL: process.env.HU60_WEB ?? 'http://localhost:5261', channel: 'msedge', locale: 'es-PE', timezoneId: 'America/Lima', viewport: { width: 1366, height: 900 },
    launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } },
})
