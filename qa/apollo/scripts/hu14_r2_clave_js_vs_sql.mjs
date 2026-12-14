// QA HU-14 (APO-68) R2 · CP-406: claveCatalogo() (API) frente a clave_catalogo() (SQL, índice único).
// Uso: node hu14_r2_clave_js_vs_sql.mjs <ruta clave-catalogo.js compilado> <base>
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const [ruta, bd = 'apo68_hu14_r2'] = process.argv.slice(2);
const { claveCatalogo } = createRequire(import.meta.url)(ruta);
const casos = [
  ['tilde', 'Planta Lurín'], ['mayúsculas', 'PLANTA LURIN'], ['ñ', 'Ñaña'], ['NFD (i + U+0301)', 'Planta Lurín'],
  ['espacios dobles y bordes', '  Planta   Lurin  '], ['tabulación', 'Planta\tLurin'], ['salto de línea', 'Planta\nLurin'],
  ['espacio duro U+00A0', 'Planta Lurin'], ['espacio ideográfico U+3000', 'Planta　Lurin'],
  ['espacio estrecho U+202F', 'Planta Lurin'], ['ancho cero U+200B', 'Planta​Lurin'],
  ['comodín %', 'Sede 100%'], ['comodín _', 'Sede_1'], ['ü', 'Güemes'], ['ç', 'Façade'], ['ß', 'Straße'],
];
let fallos = 0;
console.log('caso | entrada (JSON) | JS | SQL | ¿iguales?');
for (const [n, t] of casos) {
  const js = claveCatalogo(t);
  const lit = "'" + t.replace(/'/g, "''") + "'";
  const sql = execFileSync('docker', ['exec', '-i', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', bd, '-At'],
    { input: `SELECT to_json(clave_catalogo(${lit}))::text;`, encoding: 'utf8' }).trim();
  const ok = JSON.stringify(js) === sql;
  if (!ok) fallos++;
  console.log(`${n} | ${JSON.stringify(t)} | ${JSON.stringify(js)} | ${sql} | ${ok ? 'sí' : 'NO'}`);
}
console.log(`\n${casos.length - fallos}/${casos.length} iguales · ${fallos} distintos`);
