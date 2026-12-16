// Playwright de HU-62 (web :5272, API :3162). PW_TEST, HU62_SALIDA y HU62_WEBKIT por variable de entorno.
const { defineConfig, devices } = require(process.env.PW_TEST), salida = process.env.HU62_SALIDA
const comun = { baseURL: 'http://localhost:5272', locale: 'es-PE', timezoneId: 'America/Lima' }
module.exports = defineConfig({ testDir: __dirname, testMatch: 'qa_hu62_ui.spec.cjs', workers: 1, timeout: 90000, expect: { timeout: 10000 }, outputDir: __dirname + '/../_local/hu62/pw',
  reporter: [['list'], ['html', { outputFolder: salida + '/playwright-html', open: 'never' }], ['json', { outputFile: salida + '/playwright-resultados.json' }]],
  projects: [{ name: 'Laptop', use: { ...comun, channel: 'msedge', viewport: { width: 1366, height: 768 } } },
    { name: 'iPhone 15', grep: /Celular/, use: { ...devices['iPhone 15'], ...comun, launchOptions: { executablePath: process.env.HU62_WEBKIT } } },
    { name: 'Pixel 7', grep: /Celular/, use: { ...devices['Pixel 7'], ...comun, channel: 'msedge' } }] })
