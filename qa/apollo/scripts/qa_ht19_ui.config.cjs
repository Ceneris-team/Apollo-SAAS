// Playwright de HT-19 (web :5219, API :3119). PW_TEST, HT19_SALIDA y HT19_WEBKIT por variable de entorno.
const { defineConfig, devices } = require(process.env.PW_TEST), salida = process.env.HT19_SALIDA
const comun = { baseURL: 'http://localhost:5219', locale: 'es-PE', timezoneId: 'America/Lima' }
module.exports = defineConfig({ testDir: __dirname, testMatch: 'qa_ht19_ui.spec.cjs', workers: 1, timeout: 45000, expect: { timeout: 10000 }, outputDir: __dirname + '/../_local/ht19/pw',
  reporter: [['list'], ['html', { outputFolder: salida + '/playwright-html', open: 'never' }], ['json', { outputFile: salida + '/playwright-resultados.json' }]],
  projects: [{ name: 'Laptop', use: { ...comun, channel: 'msedge', viewport: { width: 1366, height: 768 } } },
    { name: 'iPhone 15', grep: /Celular/, use: { ...devices['iPhone 15'], ...comun, launchOptions: { executablePath: process.env.HT19_WEBKIT } } },
    { name: 'Pixel 7', grep: /Celular/, use: { ...devices['Pixel 7'], ...comun, channel: 'msedge' } }] })
