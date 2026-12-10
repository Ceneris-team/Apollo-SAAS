// Configuración Playwright de la ronda 2 de HU-13. La carpeta de salida llega en HU13_SALIDA.
const salida = process.env.HU13_SALIDA;
module.exports = {
  testDir: __dirname,
  testMatch: 'qa_hu13_r2.spec.cjs',
  workers: 1,
  timeout: 60000,
  outputDir: `${salida}/playwright-result`,
  reporter: [['list'], ['html', { outputFolder: `${salida}/playwright-html`, open: 'never' }], ['json', { outputFile: `${salida}/playwright-resultados.json` }]],
  use: { channel: 'msedge', locale: 'es-PE', timezoneId: 'America/Lima', viewport: { width: 1440, height: 900 }, screenshot: 'only-on-failure' },
};
