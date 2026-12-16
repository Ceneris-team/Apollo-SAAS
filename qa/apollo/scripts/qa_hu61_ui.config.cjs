// Playwright de HU-61 (web :5271, API :3161). PW_TEST = ruta de playwright/test; HU61_SALIDA = carpeta de evidencias; HU61_MOVIL=1 usa iPhone (WebKit) y Pixel emulados.
const { defineConfig, devices } = require(process.env.PW_TEST); const salida = process.env.HU61_SALIDA
const comun = { baseURL: 'http://localhost:5271', locale: 'es-PE', timezoneId: 'America/Lima' }
module.exports = defineConfig({ testDir: __dirname, testMatch: process.env.HU61_MOVIL ? 'qa_hu61_movil.spec.cjs' : 'qa_hu61_ui.spec.cjs', workers: 1, timeout: 60000, expect: { timeout: 8000 },
  outputDir: __dirname + '/../_local/hu61/pw-' + (process.env.HU61_MOVIL ? 'movil' : 'ui'),
  reporter: [['list'], ['html', { outputFolder: `${salida}/playwright-html`, open: 'never' }], ['json', { outputFile: `${salida}/playwright-resultados.json` }]],
  ...(process.env.HU61_MOVIL ? { projects: [
    { name: 'iPhone 15 · WebKit', use: { ...devices['iPhone 15'], ...comun, launchOptions: { executablePath: process.env.HU61_WEBKIT } } },
    { name: 'Pixel 7 · Chromium', use: { ...devices['Pixel 7'], ...comun, channel: 'msedge' } }] }
  : { use: { ...comun, channel: 'msedge', viewport: { width: 1366, height: 900 } } }) })
