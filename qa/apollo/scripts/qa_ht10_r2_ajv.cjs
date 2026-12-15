// QA HT-10 R2 · DEF-55: valida con Ajv (draft 2020-12) el JSON Schema publicado contra el esquema Zod que usan la API y el worker.
const path = require('path');
const S = path.resolve(__dirname, '../../../packages/schemas');
const Ajv2020 = require(path.join(S, 'node_modules/ajv/dist/2020')).default;
const addFormats = (() => { try { return require(path.join(S, 'node_modules/ajv-formats')); } catch { return null; } })();
const schema = require(path.join(S, 'job-message.schema.json'));
const { jobMessageSchema, jobMessageJsonSchema } = require(path.join(S, 'dist/index.js'));
const ajv = new Ajv2020({ strict: false, allErrors: true }); if (addFormats) addFormats.default ? addFormats.default(ajv) : addFormats(ajv);
const v = ajv.compile(schema);
const id = '36000000-0000-4000-8000-000000000001', ts = '2026-12-15T10:00:00.000Z';
const base = { schemaVersion: 1, jobId: id, type: 'GENERAR_REPORTE', payload: { a: 1 }, createdAt: ts };
const casos = [
  ['válido mínimo', base], ['válido con correlationId', { ...base, correlationId: 'abc' }],
  ['schemaVersion 2', { ...base, schemaVersion: 2 }], ['jobId no UUID', { ...base, jobId: 'x' }],
  ['type en minúsculas', { ...base, type: 'generar' }], ['type vacío', { ...base, type: '' }], ['type de 101', { ...base, type: 'A'.repeat(101) }],
  ['sin payload', { schemaVersion: 1, jobId: id, type: 'A', createdAt: ts }], ['payload array', { ...base, payload: [] }],
  ['createdAt sin Z', { ...base, createdAt: '2026-12-15T10:00:00' }], ['campo extra', { ...base, extra: 1 }],
  ['correlationId vacío', { ...base, correlationId: '' }], ['correlationId de 129', { ...base, correlationId: 'x'.repeat(129) }],
  ['no es objeto', 'texto'], ['null', null], ['sin jobId', { schemaVersion: 1, type: 'A', payload: {}, createdAt: ts }],
];
let dif = 0;
console.log('draft: ' + schema.$schema + ' · constante exportada idéntica al archivo: ' + (JSON.stringify(jobMessageJsonSchema) === JSON.stringify(schema)));
for (const [n, m] of casos) { const a = v(m), z = jobMessageSchema.safeParse(m).success; if (a !== z) dif++; console.log(`${(a === z ? 'COINCIDEN' : 'DIFIEREN ')} · ${n} · Ajv=${a ? 'acepta' : 'rechaza'} · Zod=${z ? 'acepta' : 'rechaza'}`); }
console.log(`Resultado: ${casos.length} casos · ${dif} diferencias`);
process.exit(dif ? 1 : 0);
