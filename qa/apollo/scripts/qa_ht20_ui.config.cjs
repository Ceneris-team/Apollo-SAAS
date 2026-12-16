// Playwright de HT-20 (web :5220, API :3120). PW_TEST, HT20_SALIDA y HT20_WEBKIT por variable de entorno.
const { defineConfig, devices } = require(process.env.PW_TEST), salida = process.env.HT20_SALIDA
const comun = { baseURL: 'http://localhost:5220', locale: 'es-PE', timezoneId: 'America/Lima' }
module.exports = defineConfig({ testDir: __dirname, testMatch: 'qa_ht20_ui.spec.cjs', workers: 1, timeout: 45000, expect: { timeout: 10000 }, outputDir: __dirname + '/../_local/ht20/pw',
  reporter: [['list'], ['html', { outputFolder: salida + '/playwright-html', open: 'never' }], ['json', { outputFile: salida + '/playwright-resultados.json' }]],
  projects: [{ name: 'Laptop', use: { ...comun, channel: 'msedge', viewport: { width: 1366, height: 768 } } },
    { name: 'iPhone 15', grep: /Celular/, use: { ...devices['iPhone 15'], ...comun, launchOptions: { executablePath: process.env.HT20_WEBKIT } } },
    { name: 'Pixel 7', grep: /Celular/, use: { ...devices['Pixel 7'], ...comun, channel: 'msedge' } }] })
