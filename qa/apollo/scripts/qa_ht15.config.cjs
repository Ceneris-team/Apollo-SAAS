// Playwright de HT-15. La carpeta de salida llega en HT15_SALIDA.
const salida = process.env.HT15_SALIDA;
const { defineConfig } = require(process.env.PW_TEST);
module.exports = defineConfig({
  testDir: __dirname,
  testMatch: 'qa_ht15.spec.cjs',
  workers: 1,
  timeout: 60000,
  outputDir: `${salida}/playwright-result`,
  reporter: [['list'], ['html', { outputFolder: `${salida}/playwright-html`, open: 'never' }], ['json', { outputFile: `${salida}/playwright-resultados.json` }]],
  use: { channel: 'msedge', locale: 'es-PE', viewport: { width: 1280, height: 900 } },
});
