// CP-378: pruebas táctiles de HT-18 en el motor de Safari (WebKit). CP-377 y CP-377b (arrastre y
// desplazamiento táctiles) usan CDP, solo de Chromium, y WebKit no deja crear Touch: iPhone físico.
const salida = process.env.HT18_SALIDA;
const { defineConfig, devices } = require(process.env.PW_TEST);
module.exports = defineConfig({
  testDir: __dirname,
  testMatch: 'qa_ht18.spec.cjs',
  workers: 1,
  timeout: 60000,
  expect: { timeout: 30000 },
  outputDir: `${salida}/webkit-result`,
  reporter: [['list'], ['html', { outputFolder: `${salida}/webkit-html`, open: 'never' }]],
  projects: [{ name: 'iphone-webkit', grep: /@tactil/, grepInvert: /CP-377/, use: { ...devices['iPhone 14'], locale: 'es-PE' } }],
});
