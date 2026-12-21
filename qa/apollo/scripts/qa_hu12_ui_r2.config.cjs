const path = require('node:path');
const { defineConfig } = require(process.env.QA_PW ?? 'C:/Users/Elliot/AppData/Local/qa-tools/playwright/node_modules/@playwright/test');
const ev = process.env.QA_EVIDENCIAS ?? path.resolve(__dirname, '../03_Evidencias/HU12/R2-3bc98ea');
module.exports = defineConfig({
  testDir: __dirname,
  testMatch: process.env.QA_FOLLOWUP === '1' ? 'qa_hu12_ui_followup_r2.spec.cjs' : 'qa_hu12_ui_r2.spec.cjs',
  workers: 1,
  timeout: 60000,
  expect: { timeout: 10000 },
  use: { baseURL: process.env.QA_WEB ?? 'http://localhost:5212', channel: 'msedge', viewport: { width: 1366, height: 860 } },
  outputDir: path.join(ev, 'pw-r2-salida'),
  reporter: [['list'], ['html', { outputFolder: path.join(ev, 'playwright-r2-report'), open: 'never' }]],
});
