// Playwright de HT-24 (web :5224, API :3124, S3 por el proxy :4625). PW_TEST = playwright/test; HT24_SALIDA = evidencias.
const { defineConfig } = require(process.env.PW_TEST); const s = process.env.HT24_SALIDA
module.exports = defineConfig({ testDir: __dirname, testMatch: 'qa_ht24_ui.spec.cjs', workers: 1, timeout: 120000, expect: { timeout: 10000 }, outputDir: __dirname + '/../_local/ht24/pw',
  reporter: [['list'], ['html', { outputFolder: `${s}/playwright-html`, open: 'never' }], ['json', { outputFile: `${s}/playwright-resultados.json` }]],
  use: { baseURL: 'http://localhost:5224', locale: 'es-PE', timezoneId: 'America/Lima', channel: 'msedge', viewport: { width: 1366, height: 900 } } })
