// API local para QA de HU-16 en :3160. Requiere DATABASE_URL (base aislada apollo_hu16); la clave JWT es aleatoria por arranque.
const path = require('path');
process.env.JWT_ACCESS_SECRET = require('crypto').randomBytes(48).toString('hex');
Object.assign(process.env, { SQS_WORKER_ENABLED: 'false', MATERIALES_WORKER: 'false', RENDER_WORKER: 'false', PORT: '3160', LOG_LEVEL: 'warn' });
process.chdir(path.resolve(__dirname, '../../../apps/api'));
require(path.resolve('dist/main.js'));
