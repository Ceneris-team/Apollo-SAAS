// QA HU-16 · pruebas de pantalla con Playwright (Edge) contra el cliente local :5160.
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const require = createRequire('C:/Users/Elliot/AppData/Local/qa-tools/playwright/node_modules/');
const { chromium } = require('playwright-core');
const S = process.env.QA_DIR;
const EV = `${S}/ev`;
const WEB = 'http://127.0.0.1:5160';
const res = [];
const reg = (cp, caso, esperado, observado, ok) => { res.push({ cp, caso, esperado, observado, ok }); console.log(`${ok ? 'PASA ' : 'FALLA'} ${cp} · ${caso}\n      esperado: ${esperado}\n      observado: ${observado}`); };
const psql = (sql) => spawnSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apollo_hu16', '-tAc', sql], { encoding: 'utf8' }).stdout.trim();
spawnSync('docker', ['exec', '-i', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apollo_hu16', '-q'], { input: readFileSync(`${S}/preparar_hu16_fixture.sql`) });

const b = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
async function sesion(usuario, sub, ancho = 1366, alto = 800) {
  const ctx = await b.newContext({ viewport: { width: ancho, height: alto } });
  const p = await ctx.newPage();
  const consola = [];
  p.on('console', (m) => m.type() === 'error' && consola.push(m.text()));
  p.on('pageerror', (e) => consola.push('pageerror ' + e.message));
  await p.goto(`${WEB}/login`);
  await p.fill('input[name=subdominio]', sub);
  await p.fill('input[name=username]', usuario);
  await p.fill('input[name=password]', 'QaHu16!2026');
  await p.getByRole('button', { name: 'Ingresar' }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 10000 });
  await p.waitForTimeout(800);
  return { ctx, p, consola };
}
const buscar = async (p, texto) => {
  await p.goto(`${WEB}/admin/usuarios`);
  await p.getByLabel('Buscar por nombre, usuario o DNI').fill(texto);
  await p.getByRole('button', { name: 'Buscar', exact: true }).click();
  await p.waitForTimeout(1200);
};
const abrirMenu = async (p, nombre, opcion) => {
  await p.getByRole('button', { name: `Acciones para ${nombre}` }).click();
  await p.getByRole('menuitem', { name: opcion }).click();
  await p.waitForTimeout(500);
};
const llenar = async (p, sede, area, puesto) => {
  await p.selectOption('#cambio-sede', { label: sede });
  await p.selectOption('#cambio-area', { label: area });
  await p.selectOption('#cambio-puesto', { label: puesto });
  await p.waitForTimeout(1200);
};
const dialogo = (p) => p.getByRole('dialog');

// ================== ADMIN ==================
const adm = await sesion('hu16.admin.a', 'qa-hu16-a');
let p = adm.p;
await buscar(p, 'Rosa');
await p.screenshot({ path: `${EV}/ui01_lista_rosa.png` });
const filas = await p.locator('tbody tr').count();
await abrirMenu(p, 'Rosa QA HU16', 'Cambiar puesto');
await p.screenshot({ path: `${EV}/ui02_modal_vacio.png` });
let txt = await dialogo(p).innerText();
const vals = await p.evaluate(() => ['cambio-sede', 'cambio-area', 'cambio-puesto'].map((id) => { const s = document.getElementById(id); return s.options[s.selectedIndex].text; }));
reg('CP-418', 'El modal «Cambiar puesto» muestra la ubicación actual y los 3 selectores precargados', 'Actual: Operario de planta · Operaciones · Sede Lima; selectores con esos valores', `${txt.replace(/\n+/g, ' ').slice(0, 90)} | selectores: ${vals.join(' / ')}`, /Operario de planta · Operaciones · Sede Lima/.test(txt) && vals.join('/') === 'Sede Lima/Operaciones/Operario de planta');
// guardar sin cambios (precargado igual)
await p.getByRole('button', { name: 'Guardar cambio' }).click();
await p.waitForTimeout(1200);
txt = await dialogo(p).innerText().catch(() => '');
const cuerpo0 = await p.locator('body').innerText();
reg('CP-423', 'Guardar sin cambiar nada: avisa que ya está en esa ubicación y no registra historial', 'mensaje claro (U1) y 0 filas de historial', `${/ya está en esa sede, área y puesto/i.test(cuerpo0) ? 'mensaje «ya está en esa sede, área y puesto»' : 'sin mensaje visible'}; historial=${psql(`select count(*) from historial_puestos where usuario_id='16160000-0000-4000-8000-000000000103'`)}`, /ya está en esa sede, área y puesto|Ya está en ese puesto/i.test(cuerpo0) && psql(`select count(*) from historial_puestos where usuario_id='16160000-0000-4000-8000-000000000103'`) === '0');
await p.screenshot({ path: `${EV}/ui02b_guardar_sin_cambios.png` });
// vaciar el área: puesto se deshabilita con ayuda y guardar marca errores junto al campo
await p.selectOption('#cambio-area', { value: '' });
await p.waitForTimeout(500);
txt = await dialogo(p).innerText();
reg('CP-437', 'Sin área, el puesto queda deshabilitado con la ayuda «Primero elige el área» (U7)', 'puesto deshabilitado + ayuda', `deshabilitado=${await p.locator('#cambio-puesto').isDisabled()}; ayuda=${/Primero elige el área/.test(txt)}`, (await p.locator('#cambio-puesto').isDisabled()) && /Primero elige el área/.test(txt));
await p.getByRole('button', { name: 'Guardar cambio' }).click();
await p.waitForTimeout(500);
txt = await dialogo(p).innerText();
await p.screenshot({ path: `${EV}/ui02c_errores_campo.png` });
reg('CP-437', 'Guardar sin área ni puesto muestra el error junto a cada campo (U7)', 'Selecciona un área / un puesto', txt.match(/Selecciona (una|un) [a-zé]+/g)?.join(', ') ?? 'sin errores visibles', /Selecciona un área/.test(txt));
await llenar(p, 'Sede Lima', 'Mantenimiento', 'Electricista');
await p.screenshot({ path: `${EV}/ui03_modal_vista_previa.png` });
txt = await dialogo(p).innerText();
const bannerObsoleto = /ya está en esa sede, área y puesto/.test(txt);
reg('CP-437', 'Al corregir los campos desaparece el mensaje de error anterior (U1)', 'sin el aviso «ya está en esa sede, área y puesto» mientras se elige otro destino', bannerObsoleto ? 'el aviso rojo «El usuario ya está en esa sede, área y puesto» sigue visible con el nuevo destino elegido' : 'sin aviso obsoleto', !bannerObsoleto);
const prev = txt.replace(/\n+/g, ' | ');
reg('CP-418', 'La vista previa muestra el efecto antes de guardar', '3 nuevas · 1 siguen igual · 2 solo consulta · 3 aprobadas se conservan', prev.slice(prev.indexOf('Efecto'), prev.indexOf('Efecto') + 330),
  /3\s*\|?\s*capacitaciones nuevas/.test(txt) && /1\s*\|?\s*siguen igual/.test(txt) && /2\s*\|?\s*en curso quedan solo para consulta/.test(txt) && /3\s*\|?\s*aprobadas se conservan/.test(txt));
reg('CP-420', 'El modal advierte que si la fecha límite ya pasó aparecerá vencida', 'texto de advertencia + aviso en Apollo', String(/aparecerá\s+vencida/.test(txt) && /aviso en Apollo/.test(txt)), /aparecerá\s+vencida/.test(txt));
// doble clic en guardar (U4)
await p.getByRole('button', { name: 'Guardar cambio' }).dblclick();
await p.waitForTimeout(2000);
await p.screenshot({ path: `${EV}/ui04_tras_guardar.png` });
const hist1 = psql(`select count(*) from historial_puestos where usuario_id='16160000-0000-4000-8000-000000000103'`);
const pst = psql(`select p.nombre from usuarios u join puestos p on p.id=u.puesto_id where u.id='16160000-0000-4000-8000-000000000103'`);
reg('CP-417', 'Guardar con doble clic: un solo cambio y un solo registro de historial (U4)', 'puesto Electricista, 1 fila de historial', `${pst}; historial=${hist1}`, pst === 'Electricista' && hist1 === '1');
const cuerpo = await p.locator('body').innerText();
reg('CP-437', 'Aviso visible al guardar (U2) y el modal se cierra', 'toast de confirmación y sin modal', `modal abierto=${await dialogo(p).count() > 0}; toast=${/cambi|actualiz|guard/i.test(cuerpo)}`, (await dialogo(p).count()) === 0);
// historial
await buscar(p, 'Rosa');
await abrirMenu(p, 'Rosa QA HU16', 'Historial de puestos');
await p.screenshot({ path: `${EV}/ui05_historial.png` });
txt = await dialogo(p).innerText();
reg('CP-432', 'Modal «Historial de puestos» del usuario', 'Operario de planta → Electricista, quién y cuándo', txt.replace(/\n+/g, ' | ').slice(0, 220), /Operario de planta/.test(txt) && /Electricista/.test(txt) && /Admin A/.test(txt));
await p.keyboard.press('Escape');
await p.waitForTimeout(400);
reg('CP-437', 'Esc cierra el modal del historial (U9)', 'sin modal', String((await dialogo(p).count()) === 0), (await dialogo(p).count()) === 0);
await buscar(p, 'Pedro');
await abrirMenu(p, 'Pedro QA HU16', 'Historial de puestos');
txt = await dialogo(p).innerText();
await p.screenshot({ path: `${EV}/ui06_historial_vacio.png` });
reg('CP-432', 'Historial vacío con texto (U5)', 'mensaje de estado vacío, no una tabla en blanco', txt.replace(/\n+/g, ' | ').slice(0, 160), /(sin cambios|no tiene|todavía|aún|no hay)/i.test(txt));
await p.keyboard.press('Escape');

// masivo
await buscar(p, 'Masivo00');
const checks = p.getByRole('checkbox', { name: /Seleccionar a Masivo/ });
const nChecks = await checks.count();
await checks.nth(0).check(); await checks.nth(1).check(); await checks.nth(2).check();
await p.screenshot({ path: `${EV}/ui07_seleccion_masiva.png` });
await p.getByRole('button', { name: /Cambiar puesto \(3\)/ }).click();
await p.waitForTimeout(500);
await llenar(p, 'Sede Cusco', 'Mantenimiento', 'Electricista');
await p.screenshot({ path: `${EV}/ui08_masivo_vista_previa.png` });
txt = await dialogo(p).innerText();
reg('CP-421', 'Cambio masivo: título con la cantidad y vista previa agregada', '«Cambiar puesto de 3 usuarios» · 15 nuevas', txt.replace(/\n+/g, ' | ').slice(0, 250), /Cambiar puesto de 3 usuarios/.test(txt) && /15\s*\|?\s*capacitaciones nuevas/.test(txt));
await p.getByRole('button', { name: 'Cambiar 3 usuarios' }).click();
await p.waitForTimeout(2000);
const mv = psql(`select count(*) from usuarios where usuario in ('hu16.masivo001','hu16.masivo002','hu16.masivo003') and puesto_id='16160000-0000-4000-8000-000000000022' and sede_id='16160000-0000-4000-8000-000000000032'`);
const lote = psql(`select count(distinct lote_id) from historial_puestos where usuario_id::text like '16160000-0000-4000-8000-000000000_%' and lote_id is not null`);
reg('CP-421', 'Cambio masivo desde la pantalla (3 usuarios, otra sede)', '3 en Electricista/Sede Cusco; 1 lote', `movidos=${mv}; lotes=${lote}`, mv === '3' && lote === '1');
await p.screenshot({ path: `${EV}/ui09_tras_masivo.png` });
const errAdmin = adm.consola.filter((e) => !/favicon|DevTools|409/.test(e));
reg('CP-437', 'Sin errores en consola del navegador (admin)', '0 errores', errAdmin.length ? errAdmin.slice(0, 3).join(' || ') : '0', errAdmin.length === 0);

// móvil: modal a 375 px
const mov = await sesion('hu16.admin.a', 'qa-hu16-a', 375, 812);
await buscar(mov.p, 'Luis');
const hayMenu = await mov.p.getByRole('button', { name: 'Acciones para Luis QA HU16' }).count();
if (hayMenu) {
  await abrirMenu(mov.p, 'Luis QA HU16', 'Cambiar puesto');
  await llenar(mov.p, 'Sede Lima', 'Mantenimiento', 'Electricista');
  await mov.p.screenshot({ path: `${EV}/ui10_movil_modal.png` });
  const caja = await dialogo(mov.p).boundingBox();
  const desborde = await mov.p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  reg('CP-437', 'Modal a 375 px: cabe en pantalla, sin desborde horizontal (U8)', 'ancho del modal ≤ 375 y sin scroll horizontal', `modal ${Math.round(caja.width)}px; desborde=${desborde}`, caja.width <= 375 && !desborde);
  await mov.p.keyboard.press('Escape');
} else {
  reg('CP-437', 'Pantalla de usuarios a 375 px: acciones accesibles', 'menú de acciones visible', 'no se encontró el menú de acciones', false);
}
await mov.p.screenshot({ path: `${EV}/ui11_movil_lista.png` });
await mov.ctx.close();

// ================== TRABAJADOR (Rosa, ya movida) ==================
const tr = await sesion('hu16.rosa', 'qa-hu16-a');
p = tr.p;
await p.screenshot({ path: `${EV}/ui12_trabajador_inicio.png` });
const url = p.url();
await p.goto(`${WEB}/trabajador/capacitaciones`).catch(() => {});
await p.waitForTimeout(2000);
await p.screenshot({ path: `${EV}/ui13_mis_capacitaciones.png`, fullPage: true });
for (const nombre of ['De tu puesto anterior', 'Aprobadas']) {
  const fila = p.locator('section, div').filter({ hasText: new RegExp('^' + nombre) }).getByRole('button', { name: /Ver/ }).first();
  if (await fila.count()) await fila.click().catch(() => {});
  await p.waitForTimeout(500);
}
await p.screenshot({ path: `${EV}/ui13b_mis_capacitaciones_expandido.png`, fullPage: true });
const t = await p.locator('body').innerText();
reg('CP-417', 'Mis capacitaciones: el trabajador ve las 3 capacitaciones nuevas del Electricista', 'las 3 «Nueva Electricista …» visibles', ['vencida', 'sin fecha', 'en 10 días'].map((x) => `${x}:${t.includes('Nueva Electricista ' + x)}`).join(' '), ['vencida', 'sin fecha', 'en 10 días'].every((x) => t.includes('Nueva Electricista ' + x)));
reg('CP-427', 'Las del puesto anterior se muestran aparte y marcadas como solo consulta', 'sección «De tu puesto anterior» con los 2 cursos y la marca «Solo consulta»', `solo consulta=${/solo consulta/i.test(t)}; en curso=${t.includes('Solo Operario en curso')}; sin intentos=${t.includes('Solo Operario sin intentos')}`, /solo consulta/i.test(t) && t.includes('Solo Operario en curso'));
reg('CP-420', 'La nueva con fecha ya pasada se ve vencida', 'etiqueta «Vencida»', String(/vencid/i.test(t)), /vencid/i.test(t));
reg('CP-429', 'La que nunca empezó del puesto anterior no aparece', 'sin «Solo Operario nunca empezada»', String(t.includes('nunca empezada')), !t.includes('nunca empezada'));
// campana
const campana = p.getByRole('button', { name: /notificaciones/i }).first();
const hayCampana = await campana.count();
if (hayCampana) {
  await campana.click();
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${EV}/ui14_campana.png` });
  const c = await p.locator('body').innerText();
  reg('CP-433', 'Campana del trabajador muestra el aviso del cambio de puesto', '«Tu puesto cambió a Electricista»', String(/Tu puesto cambió a Electricista/.test(c)), /Tu puesto cambió a Electricista/.test(c));
} else {
  reg('CP-433', 'Campana del trabajador', 'botón de notificaciones visible', 'no se encontró', false);
}
// la tarjeta de solo consulta no ofrece acción de continuar
await p.keyboard.press('Escape');
const botonesConsulta = await p.evaluate(() => {
  const h = [...document.querySelectorAll('h2,h3')].find((x) => /De tu puesto anterior/.test(x.textContent));
  const art = [...document.querySelectorAll('article')].filter((a) => /Solo consulta/.test(a.textContent));
  return art.map((a) => [...a.querySelectorAll('button,a')].map((x) => x.textContent.trim()).filter(Boolean).join('+') || '(sin acciones)');
});
reg('CP-428', 'Las tarjetas de solo consulta no ofrecen «Empezar», «Continuar» ni «Reintentar»', 'sin botones de acción en las 2 tarjetas', botonesConsulta.join(' ; '), botonesConsulta.length === 2 && botonesConsulta.every((x) => !/Empezar|Continuar|Reintentar/.test(x)));
// abrir directamente el curso de solo consulta por URL y recorrerlo
const noGet = [];
p.on('request', (r) => { if (r.method() !== 'GET') noGet.push(r.method() + ' ' + r.url().replace(WEB, '')); });
const avA = psql(`select capsulas_completadas||'|'||intentos_usados from avances_capacitacion where usuario_id='16160000-0000-4000-8000-000000000103' and capacitacion_id='16160000-0000-4000-8000-000000000201'`);
await p.goto(`${WEB}/trabajador/capacitaciones/16160000-0000-4000-8000-000000000201`);
await p.waitForTimeout(2500);
await p.getByRole('button', { name: /Siguiente/ }).click().catch(() => {});
await p.waitForTimeout(700);
await p.getByRole('button', { name: /Siguiente/ }).click().catch(() => {});
await p.waitForTimeout(700);
await p.screenshot({ path: `${EV}/ui15_solo_consulta_detalle.png`, fullPage: true });
const d = await p.locator('body').innerText();
const avD = psql(`select capsulas_completadas||'|'||intentos_usados from avances_capacitacion where usuario_id='16160000-0000-4000-8000-000000000103' and capacitacion_id='16160000-0000-4000-8000-000000000201'`);
reg('CP-428', 'Curso de solo consulta abierto por URL y recorrido: avisa, deja consultar y no registra avance ni permite la evaluación final', 'aviso «ya no terminarla», evaluación final bloqueada, 0 peticiones de escritura y avance sin cambios', `aviso=${/ya no terminarla/.test(d)}; evaluación final=${/Se desbloquea|Te faltan/.test(d) ? 'bloqueada' : 'accesible'}; escrituras=${noGet.length}; avance ${avA} → ${avD}`, /ya no terminarla/.test(d) && /Te faltan|Se desbloquea/.test(d) && noGet.length === 0 && avA === avD);
// DEF-67: la aprobada del puesto anterior desaparece si el curso deja de estar asignado a ese puesto
psql(`delete from asignaciones_capacitacion where capacitacion_id='16160000-0000-4000-8000-000000000204'`);
await p.goto(`${WEB}/trabajador/capacitaciones`);
await p.waitForTimeout(2000);
const verAp = p.locator('section, div').filter({ hasText: /^Aprobadas/ }).getByRole('button', { name: /Ver/ }).first();
if (await verAp.count()) await verAp.click().catch(() => {});
await p.waitForTimeout(600);
await p.screenshot({ path: `${EV}/ui16_def67_aprobada_desaparece.png`, fullPage: true });
const t2 = await p.locator('body').innerText();
const sigue = /Solo Operario aprobada(?! y)/.test(t2);
reg('CP-426', 'La aprobada (nota 17) del puesto anterior sigue en Mis capacitaciones aunque el curso se desasigne de ese puesto (CA2)', 'sigue visible en «Aprobadas» con su nota', sigue ? 'visible' : 'desapareció de «Aprobadas»: quedan 2 de las 3 aprobadas', sigue);
const errTr = tr.consola.filter((e) => !/favicon|DevTools/.test(e));
reg('CP-437', 'Sin errores en consola del navegador (trabajador)', '0 errores', errTr.length ? errTr.slice(0, 3).join(' || ') : '0', errTr.length === 0);
console.log('URL tras login trabajador:', url);

await b.close();
writeFileSync(`${S}/resultados_ui.json`, JSON.stringify(res, null, 2));
console.log(`\nTOTAL ${res.length} · pasan ${res.filter((x) => x.ok).length} · fallan ${res.filter((x) => !x.ok).length}`);
