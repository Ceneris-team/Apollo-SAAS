// Playwright de HU-56 (web :5256, API :3156). PW_TEST, HU56_SALIDA y HU56_WEBKIT por variable de entorno.
const { defineConfig, devices } = require(process.env.PW_TEST), salida = process.env.HU56_SALIDA
const comun = { baseURL: 'http://localhost:5256', locale: 'es-PE', timezoneId: 'America/Lima' }
module.exports = defineConfig({ testDir: __dirname, testMatch: 'qa_hu56_ui.spec.cjs', workers: 1, timeout: 45000, expect: { timeout: 10000 }, outputDir: __dirname + '/../_local/hu56/pw',
  reporter: [['list'], ['html', { outputFolder: salida + '/playwright-html', open: 'never' }], ['json', { outputFile: salida + '/playwright-resultados.json' }]],
  projects: [{ name: 'Laptop', use: { ...comun, channel: 'msedge', viewport: { width: 1366, height: 768 } } },
    { name: 'iPhone 15', grep: /Celular/, use: { ...devices['iPhone 15'], ...comun, launchOptions: { executablePath: process.env.HU56_WEBKIT } } },
    { name: 'Pixel 7', grep: /Celular/, use: { ...devices['Pixel 7'], ...comun, channel: 'msedge' } }] })
