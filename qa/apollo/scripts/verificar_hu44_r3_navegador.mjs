// QA HU-44 (APO-203) · E2E de «Mis capacitaciones» en el cliente real: redirección tras login, orden de grupos con las
// pendientes primero y su avance y nota (CA1), tarjetas destacadas por fecha límite (CA2), estados vacíos, error,
// rutas de administración, responsive (375 / 768 / 1440), modo oscuro y fechas mostradas en hora de Perú.
// Uso: PLAYWRIGHT_PATH=<node_modules/playwright> node qa/apollo/scripts/verificar_hu44_r3_navegador.mjs <carpeta-salida>
// Requiere: fixture HU-44 recién cargado, API :3120 y build del cliente en :4173 (VITE_APOLLO_DEFAULT_TENANT=qa-hu44-a).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const salida = resolve(process.argv[2] ?? 'qa/apollo/03_Evidencias/HU44/R1');
mkdirSync(salida, { recursive: true });
const leerEnv = (f) => Object.fromEntries(readFileSync(f, 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const [k, ...v] = l.split('='); return [k, v.join('=').replace(/^"|"$/g, '')]; }));
const PASS = leerEnv('.env.qa.ui').QA_UI_PASSWORD;
const web = 'http://localhost:4173';
const id = (n) => `44440000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sql = (q) => execFileSync('docker', ['exec', process.env.QA_DB_CONTAINER ?? 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apollo', '-At', '-c', q], { encoding: 'utf8' }).trim();

const resultados = [];
function check(cp, nombre, esperado, obtenido, ok, evidencia = '') {
  const resultado = ok === 'OBS' ? 'Observación' : ok ? 'Aprobado' : 'Fallido';
  resultados.push({ cp, nombre, esperado, obtenido: String(obtenido), resultado, evidencia });
  console.log(`${ok === 'OBS' ? 'OBS ' : ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const foto = async (page, nombre, completa = true) => { await page.screenshot({ path: `${salida}/${nombre}.png`, fullPage: completa }); return `${nombre}.png`; };
async function sesion(browser, usuario, opciones = {}) {
  const { sinLista, ...ctxOpc } = opciones;
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'es-PE', timezoneId: 'America/Lima', ...ctxOpc });
  const page = await ctx.newPage();
  await page.goto(`${web}/login`);
  await page.getByLabel('Usuario', { exact: true }).fill(usuario);
  await page.getByLabel('Contraseña', { exact: true }).fill(PASS);
  await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
  await page.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 20000 });
  const destino = new URL(page.url()).pathname;
  // R3: desde ce46536 la lista vive en /trabajador/capacitaciones; /mis-capacitaciones redirige ahí.
  if (!opciones.sinLista && destino.startsWith('/trabajador')) {
    await page.goto(`${web}/mis-capacitaciones`);
    await page.waitForURL(u => u.pathname === '/trabajador/capacitaciones', { timeout: 15000 }).catch(() => {});
    await page.locator('article').first().waitFor({ timeout: 15000 }).catch(() => {});
  }
  return { ctx, page, destino };
}
const listo = (page) => page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15000 });
const tarjetas = (page) => page.locator('article').evaluateAll(els => els.map(e => {
  const cs = getComputedStyle(e);
  return { titulo: e.querySelector('h3')?.textContent ?? '', texto: e.textContent, bordeIzq: cs.borderLeftWidth, colorIzq: cs.borderLeftColor };
}));
const corto = (t) => t.replace(/^HU44 /, '');

// Aprobación a las 21:30 de Lima (02:30 UTC del día siguiente) para ver qué fecha muestra la tarjeta.
const hoy = sql(`SELECT to_char((now() AT TIME ZONE 'America/Lima')::date, 'YYYY-MM-DD')`);
sql(`UPDATE avances_capacitacion SET aprobado_en = ((now() AT TIME ZONE 'America/Lima')::date - 1) + time '02:30' WHERE id='${id(405)}'`);
const diaLima = sql(`SELECT to_char(((aprobado_en AT TIME ZONE 'UTC') AT TIME ZONE 'America/Lima'), 'FMDD') FROM avances_capacitacion WHERE id='${id(405)}'`);
const diaUtc = sql(`SELECT to_char(aprobado_en, 'FMDD') FROM avances_capacitacion WHERE id='${id(405)}'`);

// R3 · borde DEF-21: aprobación a las 19:00 de Lima (00:00 UTC del día siguiente) en la «Aprobada con 14 exacto».
sql(`UPDATE avances_capacitacion SET aprobado_en = ((now() AT TIME ZONE 'America/Lima')::date - 3) + time '00:00' WHERE id='${id(404)}'`);
const diaLima19 = sql(`SELECT to_char(((aprobado_en AT TIME ZONE 'UTC') AT TIME ZONE 'America/Lima'), 'FMDD') FROM avances_capacitacion WHERE id='${id(404)}'`);
const diaUtc19 = sql(`SELECT to_char(aprobado_en, 'FMDD') FROM avances_capacitacion WHERE id='${id(404)}'`);
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge' });


// R3 · DEF-23: modal del recorrido (Continuar en «En curso 50 %»): «X» y acciones ≥ 44 px en celular y tablet; en PC sin cambio.
async function medirModal(page, nombre, tactil) {
  await page.locator('article', { hasText: 'En curso 50' }).first().getByRole('button', { name: /Continuar|Empezar|Reintentar/ }).click();
  const dlg = page.getByRole('dialog');
  const abierto = await dlg.waitFor({ timeout: 8000 }).then(() => true).catch(() => false);
  if (!abierto) { check('CP-258', `${nombre}: modal del recorrido`, 'se abre', 'no se abrió', false); return; }
  await page.waitForTimeout(400);
  const btns = await dlg.locator('button, a[href]').evaluateAll(els => els.filter(e => e.offsetParent).map(e => ({ t: (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 25), h: Math.round(e.getBoundingClientRect().height), w: Math.round(e.getBoundingClientRect().width) })));
  const x = btns.find(b => b.t === 'Cerrar');
  const ev = await foto(page, `EV-CP-258_modal_${nombre}`, false);
  if (tactil) {
    const chicos = btns.filter(b => b.h < 44 || b.w < 44);
    check('CP-258', `${nombre}: «X» del modal`, '≥ 44 × 44 px', x ? `${x.w}×${x.h}` : 'sin X', !!x && x.w >= 44 && x.h >= 44, ev);
    check('CP-258', `${nombre}: controles del modal ≥ 44 px`, `0 de ${btns.length} por debajo`, `${chicos.length} de ${btns.length}${chicos.length ? ': ' + chicos.slice(0, 4).map(b => `${b.t} ${b.w}×${b.h}`).join(', ') : ''}`, chicos.length === 0, ev);
  } else {
    check('CP-258', `${nombre}: «X» del modal en PC (no cambia)`, 'tamaño sm del sistema (< 44 px)', x ? `${x.w}×${x.h}` : 'sin X', !!x && x.w < 44, ev);
  }
  await page.keyboard.press('Escape');
  await dlg.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
}

// ---------- CP-252 · login del trabajador → «Mis capacitaciones» (PC 1440) ----------
let { ctx, page, destino } = await sesion(browser, 'hu44.t1.operario');
await listo(page);
const errores = [];
page.on('console', m => { if (m.type() === 'error') errores.push(m.text()); });
check('CP-252', 'Destino tras el login del trabajador (espacio del trabajador, ce46536)', '/trabajador', destino, destino === '/trabajador');
check('CP-252', '«Mis capacitaciones» (/mis-capacitaciones) abre la lista', '/trabajador/capacitaciones', new URL(page.url()).pathname, new URL(page.url()).pathname === '/trabajador/capacitaciones');
const h1 = await page.getByRole('heading', { level: 1 }).textContent();
const sub = await page.locator('header p').first().textContent();
check('CP-252', 'Título y puesto (ce46536)', 'Mis capacitaciones · Capacitaciones para tu puesto: Operario de planta', `${h1} · ${sub}`, h1 === 'Mis capacitaciones' && sub.includes('Operario de planta'));
const evPc = await foto(page, 'EV-CP-252_pc_1440_lista');

// ---------- CP-253 · CA1 · grupos en orden y pendientes primero con avance y nota ----------
const encabezados = await page.locator('section h2').allTextContents();
check('CP-253', 'Grupos en pantalla', 'Pendientes → En curso → Sin intentos disponibles → Aprobadas', encabezados.map(t => t.replace(/\s+/g, ' ').trim()).join(' → '),
  /^Pendientes \(9\).*En curso \(3\).*Sin intentos disponibles \(1\).*Aprobadas \(2\)/.test(encabezados.join(' ')), evPc);
let ts = await tarjetas(page);
check('CP-253', 'Primera tarjeta', 'la pendiente vencida hace 2 días', corto(ts[0]?.titulo ?? ''), ts[0]?.titulo.includes('Pendiente vencida'), evPc);
const pend = ts.slice(0, 9);
check('CP-253', 'Cada pendiente muestra % de avance y nota', '9/9 con «0%» y «Sin nota aún»', `${pend.filter(t => /\d+%/.test(t.texto) && /Sin nota aún|Nota \d/.test(t.texto)).length}/9`, pend.every(t => /\d+%/.test(t.texto) && /Sin nota aún|Nota \d/.test(t.texto)), evPc);
const t207 = ts.find(t => t.titulo.includes('Desaprobada'));
check('CP-253', 'En curso desaprobada: nota en rojo y quedan intentos', 'Nota 10/20 · mínima 14 · te quedan 2 intentos · botón Reintentar', t207?.texto.replace(/\s+/g, ' ').slice(0, 160), /Nota 10\/20 · mínima 14 · te quedan 2 intentos/.test(t207?.texto ?? '') && /Reintentar/.test(t207?.texto ?? ''), evPc);
const t208 = ts.find(t => t.titulo.includes('Sin intentos'));
check('CP-253', 'Sin intentos', 'Nota 9/20 · usaste los 3 intentos · consulta con tu supervisor · sin botón', t208?.texto.replace(/\s+/g, ' ').slice(0, 200), /usaste los 3 intentos/.test(t208?.texto ?? '') && /Consulta con tu supervisor/.test(t208?.texto ?? '') && !/Empezar|Continuar|Reintentar$/.test(t208?.texto ?? ''), evPc);
const progreso = await page.getByRole('progressbar', { name: /Avance de HU44 En curso 50/ }).getAttribute('aria-valuenow');
check('CP-253', 'Barra de avance accesible', 'progressbar «Avance de …» con aria-valuenow 50', progreso, progreso === '50', evPc);
const cont = await page.locator('section[aria-labelledby="continuar"]').textContent().catch(() => '');
check('CP-253', '«Continúa donde lo dejaste»', 'la en curso tocada hace 1 h (50 %)', cont.replace(/\s+/g, ' ').slice(0, 120), /En curso 50/.test(cont), evPc);
const resumen = await page.getByRole('region', { name: 'Resumen' }).textContent().catch(() => page.locator('[aria-label="Resumen"]').textContent());
check('CP-253', 'Resumen', '«N de M aprobadas» y el vencimiento más cercano', resumen.replace(/\s+/g, ' ').slice(0, 200), /aprobadas/i.test(resumen) && /Venció hace 2 días/.test(resumen), evPc);

// ---------- CP-254 · CA2 · tarjetas destacadas por fecha límite ----------
const urg = [['vencida hace 2', 'Venció hace 2 días', 'rojo'], ['vence hoy', 'Vence hoy', 'rojo'], ['Desaprobada', 'Vence mañana', 'ámbar'], ['50 %', 'Vence en 3 días', 'ámbar'], ['vence en 7', 'Vence en 7 días', 'ámbar'], ['Sin intentos', 'Vence en 5 días', 'ámbar']];
const tono = (rgb) => { const [r, g, b] = rgb.match(/\d+/g).map(Number); return r > 120 && g < 0.5 * r && b < 0.6 * r ? 'rojo' : r > 100 && g >= 0.5 * r && g < r && b < 0.4 * r ? 'ámbar' : `otro(${rgb})`; };
for (const [q, texto, color] of urg) {
  const t = ts.find(x => x.titulo.includes(q));
  check('CP-254', `Destacado de «${corto(t?.titulo ?? q)}»`, `borde izquierdo 4px ${color} + etiqueta «${texto}»`, `${t?.bordeIzq} ${tono(t?.colorIzq ?? '0,0,0')} · ${texto && t?.texto.includes(texto) ? texto : 'sin etiqueta'}`,
    t?.bordeIzq === '4px' && tono(t.colorIzq) === color && t.texto.includes(texto), evPc);
}
for (const q of ['vence en 8', 'sin fecha', 'Sin cápsulas']) {
  const t = ts.find(x => x.titulo.includes(q));
  check('CP-254', `Sin destacar «${corto(t?.titulo ?? q)}»`, 'borde 1px, sin etiqueta de urgencia', `${t?.bordeIzq} · ${/Venc/.test(t?.texto ?? '') ? 'con etiqueta' : 'sin etiqueta'}`, t?.bordeIzq === '1px' && !/Venc/.test(t?.texto ?? ''), evPc);
}
const t8 = ts.find(x => x.titulo.includes('vence en 8'));
check('CP-254', 'Fecha límite lejana como texto', '«hasta el …»', t8?.texto.match(/hasta el [^·]+/)?.[0] ?? 'sin fecha', /hasta el /.test(t8?.texto ?? ''), evPc);
await page.locator('article', { hasText: 'Pendiente vencida' }).screenshot({ path: `${salida}/EV-CP-254_tarjeta_vencida.png` });
await page.locator('article', { hasText: 'En curso 50' }).first().screenshot({ path: `${salida}/EV-CP-254_tarjeta_pronto.png` });

// ---------- CP-255 · aprobadas plegadas, historial y fecha de aprobación ----------
const btnAprob = page.getByRole('button', { name: /Aprobadas \(2\)/ });
check('CP-255', 'Aprobadas plegadas al cargar', 'aria-expanded=false y sin tarjetas aprobadas', `${await btnAprob.getAttribute('aria-expanded')} · ${ts.filter(t => /Aprobada$|Aprobada /.test(t.texto) && t.titulo.includes('Aprobada')).length} visibles`, (await btnAprob.getAttribute('aria-expanded')) === 'false', evPc);
await btnAprob.click();
ts = await tarjetas(page);
const t210 = ts.find(t => t.titulo.includes('18.5'));
const textoFecha = t210?.texto.match(/aprobada el ([^·]+?)(?:$|·)/)?.[1]?.trim();
check('CP-255', 'Ver aprobadas', '2 tarjetas aprobadas (DEF-22), 100 % y sin urgencia', `${ts.filter(t => t.texto.includes('aprobada el')).length} · ${t210?.texto.match(/\d+%/)?.[0]}`, ts.filter(t => t.texto.includes('aprobada el')).length === 2 && t210?.texto.includes('100%'));
check('CP-255', 'Fecha de aprobación a las 21:30 de Lima', `día ${diaLima} (fecha de Perú)`, `${textoFecha} (UTC sería día ${diaUtc})`, textoFecha?.startsWith(diaLima + ' '));
const hist = ts.filter(t => t.texto.includes('De un puesto anterior')).map(t => corto(t.titulo));
check('CP-255', 'Historial rotulado «De un puesto anterior»', 'ninguna: Rosa no cambió de puesto (DEF-22)', hist.join(' | ') || 'ninguna', hist.length === 0); // R3: estricta
const t209 = ts.find(t => t.titulo.includes('14 exacto'));
const textoFecha19 = t209?.texto.match(/aprobada el ([^·]+?)(?:$|·|Descargar)/)?.[1]?.trim();
check('CP-255', 'Fecha de aprobación a las 19:00 de Lima (borde: 00:00 UTC)', `día ${diaLima19} (fecha de Perú)`, `${textoFecha19} (UTC sería día ${diaUtc19})`, textoFecha19?.startsWith(diaLima19 + ' '));
// R3 · constancia de la misma tarjeta (ce46536): la fecha de aprobación debe ser la de Lima.
for (const [t, dl, du, nombre] of [['18.5', diaLima, diaUtc, '21:30'], ['14 exacto', diaLima19, diaUtc19, '19:00']]) {
  const b = page.locator('article', { hasText: t }).getByRole('button', { name: /constancia/i });
  if (!(await b.count())) { check('CP-255', `Constancia (${nombre} Lima)`, 'botón visible', 'sin botón', 'OBS'); continue; }
  const [dl0] = await Promise.all([page.waitForEvent('download'), b.click()]);
  const ruta = `${salida}/EV-CP-255_constancia_${nombre.replace(':', '')}.txt`;
  await dl0.saveAs(ruta);
  const linea = readFileSync(ruta, 'utf8').split(/\r?\n/).find(l => l.startsWith('Aprobación')) ?? '';
  check('CP-255', `Constancia descargada · aprobación a las ${nombre} de Lima`, `Aprobación: ${dl} … (fecha de Perú)`, `${linea} (UTC sería día ${du})`, new RegExp(`Aprobación: ${dl} `).test(linea), ruta.split('/').pop());
}
const evAprob = await foto(page, 'EV-CP-255_aprobadas_desplegadas');
resultados.filter(r => r.cp === 'CP-255').forEach(r => { r.evidencia ||= evAprob; });

// ---------- CP-256 · botones informativos ----------
await page.locator('article', { hasText: 'Pendiente vence hoy' }).getByRole('button', { name: 'Empezar' }).click();
const aviso = await page.getByRole('dialog').waitFor({ timeout: 8000 }).then(() => true).catch(() => false);
const tituloDlg = aviso ? (await page.getByRole('dialog').locator('h2').first().textContent().catch(() => '')) : '';
check('CP-256', '«Empezar» abre el recorrido (cambió con el recorrido del trabajador)', 'modal del recorrido de «Pendiente vence hoy» sin salir de la lista', `${aviso ? 'modal: ' + tituloDlg : 'sin modal'} · ${new URL(page.url()).pathname}`, aviso && /vence hoy/.test(tituloDlg) && new URL(page.url()).pathname === '/trabajador/capacitaciones');
await foto(page, 'EV-CP-256_empezar_recorrido', false);
await page.keyboard.press('Escape');

// ---------- CP-257 · rutas de administración y raíz redirigen ----------
for (const ruta of ['/admin/usuarios', '/supervisor/capacitaciones', '/superadmin/empresas', `/admin/capacitaciones/${id(201)}/capsulas`, '/']) {
  await page.goto(`${web}${ruta}`);
  await listo(page);
  const fin = new URL(page.url()).pathname;
  const titulo = await page.getByRole('heading', { level: 1 }).textContent();
  check('CP-257', `Trabajador abre ${ruta}`, 'queda en su espacio /trabajador…', `${fin} · «${titulo}»`, /^\/trabajador/.test(fin));
}
check('CP-257', 'Errores de consola en la navegación', '0', errores.length, errores.length === 0);
await ctx.close();

// ---------- CP-258 · responsive (375 / 768) y objetivos táctiles ----------
for (const [nombre, vp, movil] of [['celular_375', { width: 375, height: 812 }, true], ['tablet_768', { width: 768, height: 1024 }, true]]) {
  ({ ctx, page } = await sesion(browser, 'hu44.t1.operario', { viewport: vp, isMobile: movil, hasTouch: true, deviceScaleFactor: 2 }));
  await listo(page);
  const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const botones = await page.locator('main button, header button').evaluateAll(els => els.filter(e => e.offsetParent).map(e => ({ t: (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 25), h: Math.round(e.getBoundingClientRect().height), w: Math.round(e.getBoundingClientRect().width) })));
  const chicos = botones.filter(b => b.h < 44 || b.w < 44);
  const ev = await foto(page, `EV-CP-258_${nombre}`);
  check('CP-258', `${nombre}: sin desplazamiento horizontal`, '0 px', `${desborde} px`, desborde <= 0, ev);
  check('CP-258', `${nombre}: botones táctiles ≥ 44 px (PR: «controles táctiles de 44 px»)`, `0 de ${botones.length} por debajo de 44 px`,
    `${chicos.length} de ${botones.length}${chicos.length ? ': ' + [...new Set(chicos.map(b => `${b.t} ${b.w}×${b.h}`))].slice(0, 4).join(', ') : ''}`, chicos.length === 0, ev); // R3: estricta (DEF-23)
  const col = await page.locator('main ul').first().evaluate(e => getComputedStyle(e).gridTemplateColumns.split(' ').length);
  check('CP-258', `${nombre}: una columna de tarjetas`, '1', col, col === 1, ev);
  await medirModal(page, nombre, true);
  await ctx.close();
}
({ ctx, page } = await sesion(browser, 'hu44.t1.operario'));
await listo(page);
await medirModal(page, 'pc_1440', false);
const colPc = await page.locator('main ul').first().evaluate(e => getComputedStyle(e).gridTemplateColumns.split(' ').length);
check('CP-258', 'PC 1440: dos columnas de tarjetas', '2', colPc, colPc === 2, evPc);
await ctx.close();

// ---------- CP-259 · modo oscuro ----------
({ ctx, page } = await sesion(browser, 'hu44.t1.operario', { colorScheme: 'dark', viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }));
await listo(page);
const fondo = await page.evaluate(() => getComputedStyle(document.querySelector('.ds-app')).backgroundColor);
const chip = await page.locator('article', { hasText: 'Pendiente vencida' }).locator('span.rounded-full').first().evaluate(e => ({ c: getComputedStyle(e).color, b: getComputedStyle(e).backgroundColor }));
const evOsc = await foto(page, 'EV-CP-259_modo_oscuro_375', false);
const lum = (rgb) => { const [r, g, b] = rgb.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const fondoChip = chip.b.includes('0, 0, 0, 0') ? fondo : chip.b;
const cChip = contraste(chip.c, fondoChip).toFixed(2);
check('CP-259', 'Fondo oscuro con el tema del sistema', 'fondo oscuro (luminancia < 0,1)', `${fondo}`, lum(fondo) < 0.1, evOsc);
check('CP-259', 'Contraste de la etiqueta «Venció…» en oscuro', '≥ 4,5:1 (WCAG AA)', `${cChip}:1 (${chip.c} sobre ${fondoChip})`, +cChip >= 4.5, evOsc);
await ctx.close();

// ---------- CP-260 · estados vacíos, sin puesto e historial ----------
for (const [usuario, esperado, nombre] of [['hu44.t3.sinpuesto', 'Aún no tienes un puesto asignado', 'sin_puesto'], ['hu44.t4.aldia', '¡Estás al día!', 'al_dia'], ['hu44.t5.vacio', 'No tienes capacitaciones asignadas', 'sin_asignaciones']]) {
  ({ ctx, page } = await sesion(browser, usuario, { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }));
  await listo(page);
  const texto = (await page.locator('main').textContent()).replace(/\s+/g, ' ');
  const ev = await foto(page, `EV-CP-260_${nombre}`);
  check('CP-260', `${usuario}`, `muestra «${esperado}»`, texto.slice(0, 170), texto.includes(esperado), ev);
  await ctx.close();
}
({ ctx, page } = await sesion(browser, 'hu44.t2.cambio'));
await listo(page);
await page.getByRole('button', { name: /Aprobadas/ }).click();
const t2 = (await page.locator('main').textContent()).replace(/\s+/g, ' ');
const evT2 = await foto(page, 'EV-CP-260_cambio_de_puesto');
check('CP-260', 'Cambio de puesto (Operario → Electricista)', 've «Solo Electricista», la común aprobada y la del puesto anterior con «De un puesto anterior»; la en curso del puesto anterior solo en «De tu puesto anterior» (HU-16)',
  t2.match(/Capacitaciones para tu puesto: [^A-Z]+|De un puesto anterior/g)?.join(' · '), t2.includes('Solo Electricista') && t2.includes('De un puesto anterior') && (!t2.includes('Operario en curso') || t2.includes('De tu puesto anterior')), evT2); // R3: HU-16 la muestra solo para consulta
await ctx.close();

// ---------- CP-261 · error de carga y «Reintentar»; teclado ----------
({ ctx, page } = await sesion(browser, 'hu44.t1.operario'));
await listo(page);
await page.route('**/api/mis-capacitaciones', r => r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Error interno"}' }));
await page.reload();
const alerta = page.getByRole('alert');
await alerta.waitFor({ timeout: 10000 });
const textoAlerta = (await alerta.textContent()).replace(/\s+/g, ' ');
const evErr = await foto(page, 'EV-CP-261_error_reintentar', false);
check('CP-261', 'API responde 500', 'alerta con mensaje y botón «Reintentar»', textoAlerta, /Reintentar/.test(textoAlerta), evErr);
await page.unroute('**/api/mis-capacitaciones');
await alerta.getByRole('button', { name: 'Reintentar' }).click();
await page.locator('article').first().waitFor({ timeout: 10000 });
check('CP-261', '«Reintentar» tras recuperar la API', 'carga la lista', `${await page.locator('article').count()} tarjetas`, (await page.locator('article').count()) > 0, evErr);
await page.reload();
await listo(page);
await page.keyboard.press('Tab');
const primerFoco = await page.evaluate(() => document.activeElement?.textContent?.trim());
check('CP-261', 'Primer Tab', '«Saltar al contenido»', primerFoco, primerFoco === 'Saltar al contenido');
let llegaEmpezar = false;
for (let i = 0; i < 25 && !llegaEmpezar; i++) { await page.keyboard.press('Tab'); llegaEmpezar = (await page.evaluate(() => document.activeElement?.textContent?.trim())) === 'Empezar'; }
const anillo = llegaEmpezar ? await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return `${s.outlineStyle} ${s.outlineWidth} · ${s.boxShadow.slice(0, 40)}`; }) : '';
check('CP-261', 'Llegar con Tab a «Empezar» y ver el foco', 'foco visible (outline o anillo)', llegaEmpezar ? anillo : 'no llega', llegaEmpezar && (!/^none/.test(anillo) || /rgb/.test(anillo)));
await ctx.close();

// ---------- CP-262 · regresión de destinos por rol (HU-06) ----------
for (const [usuario, destino] of [['hu44.admin.a', '/admin'], ['hu44.sup.a', '/supervisor']]) {
  ({ ctx, page } = await sesion(browser, usuario));
  // R3: ce46536 envía a cada rol a su espacio y /mis-capacitaciones lo devuelve a su inicio sin la lista del trabajador.
  await page.waitForLoadState('networkidle');
  const fin = new URL(page.url()).pathname;
  await page.goto(`${web}/mis-capacitaciones`);
  await page.waitForLoadState('networkidle');
  const txt = (await page.locator('body').textContent()).replace(/\s+/g, ' ');
  const fin2 = new URL(page.url()).pathname;
  check('CP-262', `Login ${usuario}`, `${destino}; /mis-capacitaciones lo devuelve a ${destino} sin la lista del trabajador`, `${fin} · /mis-capacitaciones → ${fin2} · ${txt.includes('Capacitaciones para tu puesto') ? 've la lista del trabajador' : 'sin lista del trabajador'}`, fin === destino && fin2 === destino && !txt.includes('Capacitaciones para tu puesto') && !txt.includes('HU44 Pendiente'));
  await ctx.close();
}
// Contraseña temporal: el trabajador cambia la clave y llega a «Mis capacitaciones».
sql(`UPDATE usuarios SET debe_cambiar_password = true WHERE id='${id(110)}'`);
({ ctx, page } = await sesion(browser, 'hu44.t6.operario2'));
const enCambio = new URL(page.url()).pathname;
const nueva = 'QaHu44-Temporal-2026!';
await page.locator('#password-actual').fill(PASS);
await page.locator('#password-nueva').fill(nueva);
await page.locator('#password-confirmacion').fill(nueva);
await page.locator('button[type=submit]').click();
await page.waitForURL(u => u.pathname === '/trabajador', { timeout: 15000 }).catch(() => {});
check('CP-262', 'Trabajador con contraseña temporal', 'cambio obligatorio → /trabajador (espacio del trabajador, ce46536)', `${enCambio} → ${new URL(page.url()).pathname}`, enCambio === '/cambiar-password' && new URL(page.url()).pathname === '/trabajador');
await foto(page, 'EV-CP-262_tras_cambio_password', false);
await ctx.close();

await browser.close();
writeFileSync(`${salida}/hu44-navegador.json`, JSON.stringify({ web, hoy, fecha: new Date().toISOString(), resultados }, null, 2));
const f = resultados.filter(r => r.resultado === 'Fallido').length, o = resultados.filter(r => r.resultado === 'Observación').length;
console.log(`\n${resultados.length - f - o}/${resultados.length} aprobadas · ${f} fallidas · ${o} observaciones`);
