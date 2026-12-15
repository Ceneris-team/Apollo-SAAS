// Playwright de HU-45. PW_TEST = ruta de @playwright/test; HU45_SALIDA = carpeta del reporte; QA_PASS = clave de los usuarios QA.
const { defineConfig, devices } = require(process.env.PW_TEST)
const salida = process.env.HU45_SALIDA
const comun = { locale: 'es-PE', timezoneId: 'America/Lima' }
const flags = ['--autoplay-policy=no-user-gesture-required']
module.exports = defineConfig({
  testDir: __dirname, testMatch: 'qa_hu45_ui.spec.cjs', workers: 1, timeout: 60000, expect: { timeout: 10000 },
  outputDir: process.env.HU45_TMP,
  reporter: [['list'], ['html', { outputFolder: `${salida}/playwright-html`, open: 'never' }], ['json', { outputFile: `${salida}/playwright-resultados.json` }]],
  projects: [
    { name: 'Escritorio · Edge', use: { ...comun, channel: 'msedge', viewport: { width: 1280, height: 860 }, launchOptions: { args: flags } } },
    { name: 'Pixel 7 · Edge', use: { ...devices['Pixel 7'], ...comun, channel: 'msedge', launchOptions: { args: flags } } },
    { name: 'iPhone 15 · WebKit', use: { ...devices['iPhone 15'], ...comun, launchOptions: process.env.HU45_WEBKIT ? { executablePath: process.env.HU45_WEBKIT } : {} } },
  ],
})
