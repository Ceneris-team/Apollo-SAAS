// QA HU-03 (APO-12) · CP-273: billetera de créditos de IA a nivel servicio (aún no hay funciones de IA que la usen).
// Levanta el contexto Nest compilado (dist/) contra la BD QA y consume créditos de la empresa D (límite 150).
// Uso (desde apps/api, con las variables de la API): node ../../qa/apollo/scripts/verificar_hu03_creditos.mjs <salida.json>
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(resolve('package.json'));
require('dotenv/config');
require(resolve('dist/bigint-json.js'));
const { NestFactory } = require('@nestjs/core');
const { AppModule } = require(resolve('dist/app.module.js'));
const { CreditosIaService } = require(resolve('dist/limites/creditos-ia.service.js'));
const salida = process.argv[2] ?? 'hu03-creditos.json';
const D = '03030000-0000-4000-8000-000000000004';
const sql = (q) => execFileSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apollo', '-At', '-c', q], { encoding: 'utf8' }).trim();
// Solo el ciclo vigente (límite 150): CP-268 deja la empresa D un momento con 0 créditos, que es otro ciclo con su propio aviso.
const notifs = (tipo) => sql(`SELECT string_agg(u.usuario, ', ' ORDER BY 1) FROM notificaciones n JOIN usuarios u ON u.id=n.usuario_id JOIN avisos_limite a ON a.id=n.aviso_id WHERE n.empresa_id='${D}' AND n.tipo='${tipo}' AND a.ciclo LIKE '%:150'`);

const resultados = [];
function check(cp, nombre, esperado, obtenido, ok) {
  resultados.push({ cp, nombre, esperado, obtenido: String(obtenido), resultado: ok ? 'Aprobado' : 'Fallido' });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}

const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
const ia = app.get(CreditosIaService);
const intentar = async (f) => { try { return { ok: await f() }; } catch (e) { return { error: e.getResponse?.() ?? e.message, status: e.getStatus?.() }; } };

const s0 = await ia.saldo(D);
const c1 = await ia.consumir(D, 'GENERAR_CAPACITACION', { referencia: 'qa-hu03-1' });
const c2 = await ia.consumir(D, 'GENERAR_PREGUNTAS');
const sinAviso = notifs('LIMITE_CERCANO');
const c3 = await ia.consumir(D, 'GENERAR_IMAGEN', { cantidad: 2 });
const s1 = await ia.saldo(D);
check('CP-273', 'Consumos 100 + 10 + 2×5 = 120 de 150; el aviso del 80 % llega al cruzarlo, no antes', 'saldo 150 → 30 · sin aviso a 110 · aviso a 120 para admin y sup', `${s0.disponibles} → ${s1.disponibles} (periodo ${s1.periodo}) · a 110: ${sinAviso || 'sin aviso'} · a 120: ${notifs('LIMITE_CERCANO')}`, s0.disponibles === 150 && s1.disponibles === 30 && !sinAviso && notifs('LIMITE_CERCANO') === 'hu03.admin.d, hu03.sup.d' && c1 && c2 && c3);
const bloqueo = await intentar(() => ia.consumir(D, 'GENERAR_CAPACITACION'));
const movs = sql(`SELECT count(*) FROM movimientos_creditos_ia WHERE empresa_id='${D}'`);
check('CP-273', 'Generar una capacitación (100) con 30 disponibles se bloquea y avisa', '409 LIMITE_ALCANZADO · sin movimiento nuevo · aviso «alcanzó» admin y sup', `${bloqueo.status} ${bloqueo.error?.codigo} «${bloqueo.error?.message}» · movimientos=${movs} · ${notifs('LIMITE_ALCANZADO')}`, bloqueo.status === 409 && bloqueo.error?.codigo === 'LIMITE_ALCANZADO' && movs === '3' && notifs('LIMITE_ALCANZADO') === 'hu03.admin.d, hu03.sup.d');
const dev = await ia.devolver(c1.id);
const dev2 = await intentar(() => ia.devolver(c1.id));
const s2 = await ia.saldo(D);
check('CP-273', 'Devolver un consumo fallido repone los créditos una sola vez', 'saldo 130 · segunda devolución 409', `devuelto ${dev.creditos} · saldo ${s2.disponibles} · segunda: ${dev2.status} «${dev2.error?.message}»`, dev.creditos === -100 && s2.disponibles === 130 && dev2.status === 409);

await app.close();
writeFileSync(salida, JSON.stringify({ fecha: new Date().toISOString(), resultados }, null, 2));
console.log(`\n${resultados.length} verificaciones · ${resultados.filter(r => r.resultado === 'Fallido').length} fallidas → ${salida}`);
