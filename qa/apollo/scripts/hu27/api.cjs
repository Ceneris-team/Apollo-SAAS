// API local QA HU-27 (puerto 3127) contra apollo_hu27_qa y Bedrock simulado (4599).
// SIN_IA=1 arranca sin modelo; SIN_ESCENARIO=1 sin AI_GATEWAY_SCENARIO_MODEL_ID (cae al modelo base).
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const api = path.resolve(__dirname, '../../../../apps/api');
const url = new URL(fs.readFileSync(api + '/.env', 'utf8').match(/^DATABASE_URL="?([^"\r\n]+)/m)[1]); url.pathname = '/apollo_hu27_qa';
Object.assign(process.env, {
  DATABASE_URL: url.href, JWT_ACCESS_SECRET: crypto.randomBytes(48).toString('hex'), PORT: process.env.PORT || '3127',
  SQS_WORKER_ENABLED: 'false', MATERIALES_WORKER: 'false', RENDER_WORKER: 'false',
  AWS_REGION: 'us-east-1', AWS_ACCESS_KEY_ID: 'qa-falso', AWS_SECRET_ACCESS_KEY: 'qa-falso',
  AWS_ENDPOINT_URL_BEDROCK_RUNTIME: 'http://127.0.0.1:4599',
});
if (!process.env.SIN_IA) Object.assign(process.env, {
  AI_GATEWAY_PROVIDER: 'bedrock', AI_GATEWAY_MODEL_ID: 'qa.modelo-base-haiku', AI_GATEWAY_PROMPT_CACHING: 'true',
  AI_GATEWAY_INPUT_USD_PER_MILLION: '1', AI_GATEWAY_OUTPUT_USD_PER_MILLION: '5',
  AI_GATEWAY_CACHE_READ_USD_PER_MILLION: '0.1', AI_GATEWAY_CACHE_WRITE_USD_PER_MILLION: '1.25',
});
if (!process.env.SIN_IA && !process.env.SIN_ESCENARIO) Object.assign(process.env, {
  AI_GATEWAY_SCENARIO_MODEL_ID: 'qa.modelo-escenario-sonnet',
  AI_GATEWAY_SCENARIO_INPUT_USD_PER_MILLION: '3', AI_GATEWAY_SCENARIO_OUTPUT_USD_PER_MILLION: '15',
  AI_GATEWAY_SCENARIO_CACHE_READ_USD_PER_MILLION: '0.3', AI_GATEWAY_SCENARIO_CACHE_WRITE_USD_PER_MILLION: '3.75',
});
process.chdir(api); require(path.join(api, 'dist/main.js'));
