// Precondición de CP-283: empresa C (100 MB) con el almacenamiento lleno, subiendo 25 MB por la API.
import { readFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
const PASS = readFileSync('../../.env.qa.ui', 'utf8').match(/QA_UI_PASSWORD=(.*)/)[1].replace(/"/g, '').trim();
const base = 'http://127.0.0.1:3122';
const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'hu03.admin.c', password: PASS, subdominio: 'qa-hu03-c' }) });
const cookie = r.headers.getSetCookie().map((c) => c.split(';')[0]).filter((c) => c.startsWith('apollo_')).join('; ');
const bytes = 25_000_000;
const hashes = Array.from({ length: Math.ceil(bytes / (16 * 1024 * 1024)) }, (_, i) => createHash('sha256').update('parte' + i + bytes).digest('base64'));
const m = await fetch(base + '/api/capacitaciones/03030000-0000-4000-8000-000000000201/materiales', { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ clienteId: randomUUID(), nombre: 'relleno-qa.mp4', bytes, hashes }) });
console.log('relleno 25 MB →', m.status);
