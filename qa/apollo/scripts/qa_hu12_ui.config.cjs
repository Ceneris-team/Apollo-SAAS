const path = require('node:path');
const { defineConfig } = require('C:/Users/Elliot/AppData/Local/qa-tools/playwright/node_modules/@playwright/test');
const ev = path.resolve(__dirname, '../03_Evidencias/HU12/R1-905ddca');
module.exports = defineConfig({
  testDir: __dirname,
  testMatch: 'qa_hu12_ui.spec.cjs',
  workers: 1,
  timeout: 60000,
  expect: { timeout: 10000 },
  use: { baseURL: 'http://localhost:5212', channel: 'msedge', viewport: { width: 1366, height: 860 } },
  outputDir: path.join(__dirname, 'pw-salida'),
  reporter: [['list'], ['html', { outputFolder: path.join(ev, 'playwright-report'), open: 'never' }]],
});
