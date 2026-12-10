// Playwright de HT-18. Salida en HT18_SALIDA. Requiere el cliente en desarrollo (:5173).
const salida = process.env.HT18_SALIDA;
const { defineConfig, devices } = require(process.env.PW_TEST);
// Sin WebKit instalado: el iPhone se emula (pantalla, toque y agente) sobre Edge/Chromium.
const movil = (nombre) => {
  const { defaultBrowserType, ...d } = devices[nombre];
  return { ...d, channel: 'msedge', locale: 'es-PE' };
};
module.exports = defineConfig({
  testDir: __dirname,
  testMatch: 'qa_ht18.spec.cjs',
  workers: 1,
  timeout: 60000,
  expect: { timeout: 4000 },
  outputDir: `${salida}/playwright-result`,
  reporter: [['list'], ['html', { outputFolder: `${salida}/playwright-html`, open: 'never' }], ['json', { outputFile: `${salida}/playwright-resultados.json` }]],
  projects: [
    { name: 'android', grep: /@tactil/, use: movil('Pixel 7') },
    { name: 'iphone-emulado', grep: /@tactil/, use: movil('iPhone 14') },
    { name: 'pc', grepInvert: /@tactil/, use: { channel: 'msedge', locale: 'es-PE', viewport: { width: 1280, height: 900 } } },
  ],
});
