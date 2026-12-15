// HU-60 en perfil de celular, sin APK: iPhone con WebKit (motor de Safari) y Android con Chromium. Mismas pruebas que qa_hu60_ui.
// PW_TEST y HU60_SALIDA como en qa_hu60_ui.config.cjs; HU60_WEBKIT = ejecutable de WebKit ya instalado (opcional).
const { defineConfig, devices } = require(process.env.PW_TEST)
const salida = process.env.HU60_SALIDA
const comun = { baseURL: process.env.HU60_WEB ?? 'http://localhost:5261', locale: 'es-PE', timezoneId: 'America/Lima' }
module.exports = defineConfig({
  testDir: __dirname, testMatch: 'qa_hu60_ui.spec.cjs', workers: 1, timeout: 60000, expect: { timeout: 10000 },
  outputDir: __dirname + '/../_local/hu60/playwright-movil',
  reporter: [['list'], ['html', { outputFolder: `${salida}/playwright-html`, open: 'never' }], ['json', { outputFile: `${salida}/playwright-resultados.json` }]],
  projects: [
    { name: 'iPhone 15 · WebKit', use: { ...devices['iPhone 15'], ...comun, launchOptions: process.env.HU60_WEBKIT ? { executablePath: process.env.HU60_WEBKIT } : {} } },
    { name: 'Pixel 7 · Chromium', use: { ...devices['Pixel 7'], ...comun, channel: 'msedge', launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } } },
  ],
})
