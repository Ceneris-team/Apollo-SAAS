// QA HU-16 · CP-425b: el certificado de una aprobada del puesto anterior sigue disponible tras el cambio.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const S = process.env.QA_DIR, BASE = 'http://127.0.0.1:3160/api';
const sql = (q) => spawnSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apollo_hu16', '-tAc', q], { encoding: 'utf8' }).stdout.trim();
spawnSync('docker', ['exec', '-i', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apollo_hu16', '-q'], { input: readFileSync(`${S}/preparar_hu16_fixture.sql`) });
const login = async (u) => (await fetch(`${BASE}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ usuario: u, password: 'QaHu16!2026', subdominio: 'qa-hu16-a' }) })).headers.getSetCookie().map((c) => c.split(';')[0]).filter((c) => !c.endsWith('=')).join('; ');
const U103 = '16160000-0000-4000-8000-000000000103', C204 = '16160000-0000-4000-8000-000000000204';
sql(`update avances_capacitacion set certificado_codigo='16160000-0000-4000-8000-0000000000c1', certificado_datos='{"nombre":"Rosa QA HU16","curso":"HU16 Solo Operario aprobada","fecha":"2026-12-04T00:00:00.000Z","nota":17}'::jsonb, completado_en=now() where usuario_id='${U103}' and capacitacion_id='${C204}'`);
const adm = await login('hu16.admin.a'), rosa = await login('hu16.rosa');
const r = await fetch(`${BASE}/usuarios/${U103}/puesto`, { method: 'PATCH', headers: { 'content-type': 'application/json', cookie: adm }, body: JSON.stringify({ sedeId: '16160000-0000-4000-8000-000000000031', areaId: '16160000-0000-4000-8000-000000000012', puestoId: '16160000-0000-4000-8000-000000000022' }) });
const lista = await (await fetch(`${BASE}/mis-capacitaciones`, { headers: { cookie: rosa } })).json();
const c = lista.capacitaciones.find((x) => x.titulo === 'HU16 Solo Operario aprobada');
const doc = await fetch(`${BASE}/certificados/16160000-0000-4000-8000-0000000000c1/documento`, { headers: { cookie: rosa } });
const pub = await fetch(`${BASE}/certificados/16160000-0000-4000-8000-0000000000c1`);
const out = [
  { cp: 'CP-425', caso: 'Tras el cambio, la aprobada del puesto anterior conserva su certificado en el listado', esperado: 'APROBADA con certificadoCodigo 16160000-0000-4000-8000-0000000000c1', observado: `${c?.estado} ${c?.certificadoCodigo}`, ok: c?.estado === 'APROBADA' && c?.certificadoCodigo === '16160000-0000-4000-8000-0000000000c1' },
  { cp: 'CP-425', caso: 'El trabajador descarga el documento del certificado después del cambio de puesto', esperado: '200', observado: String(doc.status), ok: doc.status === 200 },
  { cp: 'CP-425', caso: 'La verificación pública del certificado sigue válida', esperado: '200', observado: String(pub.status), ok: pub.status === 200 },
];
out.forEach((o) => console.log(o.ok ? 'PASA ' : 'FALLA', o.caso, '→', o.observado, `(cambio ${r.status})`));
writeFileSync(`${S}/resultados_api3.json`, JSON.stringify(out, null, 2));
