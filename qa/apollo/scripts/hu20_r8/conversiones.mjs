// QA HU-20 R8 · CP-218 (PPT y PPTX) y CP-998 (PDF de 320 y 500 páginas): vuelve a convertir por la API como Supervisor y mide cada conversión.
// Solo en la copia apo97_r8: 302 y 303 se marcan en ERROR para poder pedir la conversión de nuevo.
import { api, id, PASS, out, join } from './lib.mjs'; import { execFileSync } from 'node:child_process'; import { writeFileSync } from 'node:fs';
const sql = (q) => execFileSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apo97_r8', '-qAtc', q], { encoding: 'utf8' }).trim();
const T0 = Date.now(), F = [], di = (t) => { const x = `${((Date.now() - T0) / 1000).toFixed(0).padStart(5)} s · ${t}`; console.log(x); F.push(x); };
const M = { 302: 'PPTX 50', 303: 'PPT 50', 308: 'PDF 320', 390: 'PDF 500' };
sql(`update materiales_capacitacion set render_estado='ERROR' where id in ('${id(302)}','${id(303)}')`);
const r0 = await fetch(api + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'hu20.sup1.a', password: PASS, subdominio: 'qa-hu20-a' }) });
const ck = r0.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
for (const m of Object.keys(M)) { const r = await fetch(`${api}/capacitaciones/${id(201)}/materiales/${id(m)}/reintentar-render`, { method: 'POST', headers: { Cookie: ck } }); di(`${M[m]}: solicitud ${r.status}`); }
const ini = {}, fin = {};
while (Object.keys(fin).length < 4 && Date.now() - T0 < 50 * 60e3) {
  for (const m of Object.keys(M)) { if (fin[m]) continue; const [e, mot, pag, anc, den] = sql(`select render_estado, coalesce(render_motivo,''), render->>'paginas', render->>'anchos', (select count(*) from jsonb_array_elements(case when render ? 'hojas' then render->'hojas' else '[]' end) h where (h->>'densa')::bool) from materiales_capacitacion where id='${id(m)}'`).split('|');
    if (e === 'PROCESANDO' && !ini[m]) { ini[m] = Date.now(); di(`${M[m]}: empieza`); }
    if (['LISTO', 'ERROR'].includes(e)) { fin[m] = 1; di(`${M[m]}: ${e} en ${((Date.now() - (ini[m] ?? Date.now())) / 60000).toFixed(1)} min · ${pag} páginas · anchos ${anc} · ${den} con 5120 px ${mot}`); } }
  writeFileSync(join(out, 'conversiones.log'), F.join('\n') + '\n'); await new Promise((r) => setTimeout(r, 2000));
}
