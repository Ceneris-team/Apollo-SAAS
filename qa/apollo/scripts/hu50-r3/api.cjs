// API local QA HU-50 (puerto 3150) contra apollo_hu50_r3. Clave JWT aleatoria por arranque.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const api = path.resolve(__dirname, '../../../../apps/api');
const url = new URL(fs.readFileSync(api + '/.env', 'utf8').match(/^DATABASE_URL="?([^"\r\n]+)/m)[1]); url.pathname = '/apollo_hu50_r3';
Object.assign(process.env, {
  TZ: 'UTC',
  DATABASE_URL: url.href, JWT_ACCESS_SECRET: crypto.randomBytes(48).toString('hex'), PORT: process.env.PORT || '3150',
  PUBLIC_APP_URL: 'http://localhost:5350', SQS_WORKER_ENABLED: 'false', MATERIALES_WORKER: 'false', RENDER_WORKER: 'false',
  AWS_REGION: 'us-east-1', AWS_ACCESS_KEY_ID: 'qa-falso', AWS_SECRET_ACCESS_KEY: 'qa-falso',
});
process.chdir(api); require(path.join(api, 'dist/main.js'));
