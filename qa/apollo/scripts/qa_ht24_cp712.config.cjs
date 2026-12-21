const { defineConfig } = require(process.env.PW_TEST);
const s = process.env.HT24_SALIDA;
module.exports = defineConfig({ testDir: __dirname, testMatch: 'qa_ht24_cp712.spec.cjs', workers: 1, timeout: 60000, outputDir: __dirname + '/../_local/ht24/pw-cp712', reporter: [['list'], ['html', { outputFolder: `${s}/playwright-cp712`, open: 'never' }], ['json', { outputFile: `${s}/playwright-cp712.json` }]], use: { channel: 'msedge', viewport: { width: 1366, height: 900 } } });
