// QA HT-08 (APO-351) · E2E del tema por empresa: modal del superadmin, variables CSS y colores calculados
// por rol, cambio con sesión abierta, aislamiento, cierre de sesión, claro/oscuro/sistema y contraste.
// Uso: PLAYWRIGHT_PATH=<node_modules/playwright> node qa/apollo/scripts/verificar_ht08_navegador.mjs <carpeta-salida>
// Requiere: fixture HT-08, API :3120 y cliente compilado en :4173.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const salida = resolve(process.argv[2] ?? 'qa/apollo/03_Evidencias/HT08/R1');
mkdirSync(salida, { recursive: true });
const env = readFileSync('.env.qa.ui', 'utf8');
const leer = (k) => env.match(new RegExp(`^${k}=(.*)$`, 'm'))[1].replace(/^"|"\r?$|\r$/g, '');
const PASS = leer('QA_UI_PASSWORD');
const web = process.env.HT08_WEB ?? 'http://localhost:4173';
const A = '35135100-0000-4000-8000-000000000001';

const resultados = [];
const medidas = {};
function check(cp, nombre, esperado, obtenido, ok, evidencia = '') {
  const resultado = ok ? 'Aprobado' : 'Fallido';
  resultados.push({ cp, nombre, esperado: String(esperado), obtenido: String(obtenido), resultado, evidencia });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const foto = async (page, nombre) => { await page.waitForTimeout(600); await page.screenshot({ path: `${salida}/${nombre}.png` }); return `${nombre}.png`; };

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge' });
const errores = [];
async function sesion(usuario, subdominio, esquema = 'light') {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-PE', timezoneId: 'America/Lima', colorScheme: esquema, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errores.push(`${usuario}: ${e.message}`));
  await page.goto(`${web}/login`);
  await entrar(page, usuario, subdominio);
  return page;
}
async function entrar(page, usuario, subdominio) {
  await page.locator('#subdominio').fill(subdominio ?? '');
  await page.getByPlaceholder('Tu nombre de usuario').fill(usuario);
  await page.getByPlaceholder('Tu contraseña').fill(PASS);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });
  await page.waitForLoadState('networkidle');
}
const api = (page, method, path, body) => page.evaluate(async ([m, p, b]) => {
  const r = await fetch(p, { method: m, credentials: 'include', headers: b ? { 'Content-Type': 'application/json' } : {}, body: b ? JSON.stringify(b) : undefined });
  return r.status;
}, [method, `/api${path}`, body]);

// Colores calculados como #rrggbb (admite color-mix y transparencias sobre el fondo real).
const instalar = (page) => page.evaluate(() => {
  const lienzo = document.createElement('canvas'); lienzo.width = lienzo.height = 1;
  const c = lienzo.getContext('2d', { willReadFrequently: true });
  const rgba = (v) => { c.clearRect(0, 0, 1, 1); c.fillStyle = '#000'; c.fillStyle = v; c.fillRect(0, 0, 1, 1); const d = c.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const hex = (x) => '#' + x.slice(0, 3).map((n) => Math.round(n).toString(16).padStart(2, '0')).join('');
  const sobre = (f, b) => [0, 1, 2].map((i) => f[i] * f[3] + b[i] * (1 - f[3])).concat(1);
  const fondo = (el) => {
    const capas = [];
    for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); const v = rgba(s.backgroundColor); if (v[3] > 0) capas.push(v); if (v[3] >= 0.99) break; }
    let base = rgba(getComputedStyle(document.documentElement).getPropertyValue('--background') || '#fff');
    for (const capa of capas.reverse()) base = sobre(capa, base);
    return base;
  };
  const lum = (x) => { const [r, g, b] = x.slice(0, 3).map((n) => { const s = n / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  window.__qa = {
    variable: (n) => { const v = getComputedStyle(document.documentElement).getPropertyValue(n).trim(); return v ? hex(rgba(v)) : ''; },
    medir: (el) => {
      const f = fondo(el); const t = sobre(rgba(getComputedStyle(el).color), f);
      const [a, b] = [lum(t), lum(f)].sort((x, y) => y - x);
      return { texto: hex(t), fondo: hex(f), contraste: Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100 };
    },
  };
});
const variables = async (page) => { await instalar(page); return page.evaluate(() => ({ primary: __qa.variable('--primary'), accent: __qa.variable('--accent-strong'), marca: document.documentElement.getAttribute('style') ?? '' })); };
const medir = async (locator) => { if (!(await locator.count())) return null; await instalar(locator.page()); return locator.first().evaluate((el) => __qa.medir(el)); };
const m = (x) => (x ? `texto ${x.texto} sobre ${x.fondo} (${x.contraste}:1)` : 'no encontrado');

// ───── CP-336 · superadmin: modal «Colores de la empresa»
const su = await sesion(leer('QA_UI_USUARIO'));
await api(su, 'PATCH', `/empresas/${A}/tema`, { colorPrimario: null, colorAcento: null });
await su.goto(`${web}/superadmin/empresas`);
await su.waitForLoadState('networkidle');
const abrirModal = async () => {
  await su.getByPlaceholder(/Buscar empresa/).fill('QA HT08 Empresa A');
  await su.waitForTimeout(800);
  await su.locator('tbody tr').filter({ hasText: 'QA HT08 Empresa A' }).getByRole('button', { name: /acciones/i }).click();
  await su.getByRole('menuitem', { name: 'Colores de la empresa' }).click();
  await su.getByRole('dialog').waitFor();
};
await abrirModal();
const dlg = su.getByRole('dialog');
const primario = dlg.locator('#tema-colorPrimario');
const acento = dlg.locator('#tema-colorAcento');
const guardar = dlg.getByRole('button', { name: 'Guardar colores' });
const previa = dlg.getByRole('region', { name: 'Vista previa' });
const botonPrevia = previa.getByRole('button', { name: 'Botón principal' });
const fondoBoton = async () => (await medir(botonPrevia))?.fondo;
check('CP-336', 'Sin tema: campos vacíos, Guardar deshabilitado y vista previa Apollo', "'' · '' · deshabilitado · #1a5fd0", `'${await primario.inputValue()}' · '${await acento.inputValue()}' · ${(await guardar.isDisabled()) ? 'deshabilitado' : 'habilitado'} · ${await fondoBoton()}`, (await primario.inputValue()) === '' && (await guardar.isDisabled()) && (await fondoBoton()) === '#1a5fd0');
await primario.fill('#FFE066');
let t = (await dlg.innerText()).replace(/\s+/g, ' ');
check('CP-336', 'Color sin contraste: avisa y bloquea Guardar', 'aviso 4.5:1 · deshabilitado · previa sin cambiar', `${t.match(/Contraste insuficiente[^)]*\)/)?.[0]} · ${(await guardar.isDisabled()) ? 'deshabilitado' : 'habilitado'} · ${await fondoBoton()}`, /Contraste insuficiente/.test(t) && (await guardar.isDisabled()) && (await fondoBoton()) === '#1a5fd0', await foto(su, 'EV-CP-336_sin_contraste'));
await primario.fill('#ff');
t = await dlg.innerText();
check('CP-336', 'Formato incompleto: avisa y bloquea', 'Usa el formato #RRGGBB', t.includes('Usa el formato #RRGGBB') ? 'Usa el formato #RRGGBB' : 'sin aviso', t.includes('Usa el formato #RRGGBB') && (await guardar.isDisabled()));
await primario.fill('#14532D');
await acento.fill('#9D174D');
const enlacePrevia = await medir(previa.getByText('Enlace', { exact: true }));
check('CP-336', 'Vista previa usa los colores escritos', 'botón #14532d · enlace #9d174d', `${await fondoBoton()} · ${enlacePrevia?.texto}`, (await fondoBoton()) === '#14532d' && enlacePrevia?.texto === '#9d174d', await foto(su, 'EV-CP-336_vista_previa'));
check('CP-336', 'La vista previa no tiñe la página del superadmin', 'primary #1a5fd0', (await variables(su)).primary, (await variables(su)).primary === '#1a5fd0');
await dlg.getByRole('button', { name: 'Color primario: volver al color de Apollo' }).click();
check('CP-336', 'Restablecer deja el campo vacío', "''", `'${await primario.inputValue()}'`, (await primario.inputValue()) === '');
await primario.fill('#14532d');
await guardar.click();
await dlg.waitFor({ state: 'hidden' });
await abrirModal();
check('CP-336', 'Al reabrir muestra lo guardado', '#14532d · #9d174d', `${await primario.inputValue()} · ${await acento.inputValue()}`, (await primario.inputValue()) === '#14532d' && (await acento.inputValue()) === '#9d174d');
await dlg.getByRole('button', { name: 'Cancelar' }).click();

// ───── CP-337 · los tres roles de la empresa A
const roles = [
  ['admin', 'ht08.admin.a', '/admin/usuarios'],
  ['supervisor', 'ht08.sup.a', '/supervisor'],
  ['trabajador', 'ht08.trab.a', '/trabajador'],
];
const paginas = {};
for (const [rol, usuario, ruta] of roles) {
  const page = await sesion(usuario, 'qa-ht08-a');
  paginas[rol] = page;
  await page.goto(`${web}${ruta}`);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(800);
  const v = await variables(page);
  check('CP-337', `${rol}: variables de la empresa`, '--primary #14532d · --accent-strong #9d174d', `${v.primary} · ${v.accent}`, v.primary === '#14532d' && v.accent === '#9d174d', await foto(page, `EV-CP-337_${rol}`));
}
const admin = paginas.admin;
const botonNuevo = await medir(admin.getByRole('button', { name: /Nuevo usuario/ }));
check('CP-337', 'Botón principal del admin usa el primario', 'fondo #14532d', m(botonNuevo), botonNuevo?.fondo === '#14532d');
const activo = await medir(admin.locator('aside a[aria-current=page] span:not(.sr-only)').last());
medidas.navActiva = activo;
check('CP-337', 'Navegación activa usa el acento', 'texto #9d174d', m(activo), activo?.texto === '#9d174d');
await admin.keyboard.press('Tab');
await admin.keyboard.press('Tab');
const foco = await admin.evaluate(() => { const s = getComputedStyle(document.activeElement); return { elemento: document.activeElement.textContent.trim().slice(0, 30), outline: s.outlineColor, sombra: s.boxShadow.slice(0, 90), ring: __qa.variable('--ring') }; });
check('CP-337', 'El anillo de foco usa el acento', '--ring #9d174d', `${foco.ring} · ${foco.elemento}`, foco.ring === '#9d174d');
medidas.foco = foco;

// Elementos de marca del sistema de diseño: ¿siguen el tema?
const nombreEmpresa = await medir(admin.locator('.apollo-company__name'));
const iniciales = await medir(admin.locator('.apollo-company__logo'));
await admin.getByRole('button', { name: 'Ver usuarios activos' }).click();
await admin.locator('.apollo-table tbody tr').first().waitFor();
await instalar(admin);
const primeraCelda = await admin.evaluate(() => { const td = [...document.querySelectorAll('.apollo-table tbody tr td:first-child *')].find((e) => e.childElementCount === 0 && e.textContent.includes('QA HT08')) ?? document.querySelector('.apollo-table tbody td:first-child'); return td ? __qa.medir(td) : null; });
// Iconos de los indicadores (círculo con el color primario): el icono debe distinguirse (≥ 3:1)
const iconos = await admin.evaluate(() => [...document.querySelectorAll('main svg')]
  .map((svg) => ({ svg, caja: svg.parentElement }))
  .filter(({ caja }) => !caja.closest('.apollo-destacada') && caja.offsetWidth >= 36 && caja.offsetWidth <= 48 && caja.offsetWidth === caja.offsetHeight && parseFloat(getComputedStyle(caja).borderRadius) >= 18)
  .map(({ svg, caja }) => ({ tarjeta: caja.parentElement.innerText.split(String.fromCharCode(10))[0], ...__qa.medir(svg) })));
medidas.iconos = iconos;
medidas.fijos = { nombreEmpresa, iniciales, primeraCelda };
// R2 (DEF-34): cada elemento debe tomar el color del tema o un token neutro; nunca un azul fijo de Apollo.
const tokens = await admin.evaluate(() => ({ fg: __qa.variable('--foreground'), primary: __qa.variable('--primary'), accent: __qa.variable('--accent-strong') }));
const deTema = (x) => x && [tokens.fg, tokens.primary, tokens.accent].includes(x);
check('CP-342', 'Nombre de la empresa en la cabecera sigue el tema o un token', `texto en ${tokens.fg} / ${tokens.primary} / ${tokens.accent}`, m(nombreEmpresa), deTema(nombreEmpresa?.texto), await foto(admin, 'EV-CP-342_cabecera_y_tabla'));
check('CP-342', 'Recuadro de iniciales de la empresa usa el primario del tema', 'fondo #14532d', m(iniciales), iniciales?.fondo === '#14532d');
check('CP-342', 'Primera columna de la tabla sigue el tema o un token', `texto en ${tokens.fg} / ${tokens.primary} / ${tokens.accent}`, m(primeraCelda), deTema(primeraCelda?.texto), await foto(admin, 'EV-CP-342_tabla_con_tema'));
// R2: superficies «destacada» del rediseño Soft Blue (StatCard destacada, cabeceras): ¿siguen el tema?
const destacadas = await admin.evaluate(() => [...document.querySelectorAll('.apollo-destacada')].map((e) => ({ texto: e.innerText.split(String.fromCharCode(10))[0].slice(0, 40), fondo: getComputedStyle(e).backgroundImage, variable: getComputedStyle(document.documentElement).getPropertyValue('--strong-fill').trim() })));
medidas.destacadas = destacadas;
for (const d of destacadas.slice(0, 3)) check('CP-342', `Superficie destacada «${d.texto}» sigue el tema`, 'no queda en el azul marino fijo de Apollo (#17325f → #0b1b3a)', d.fondo, !/rgb\(23, 50, 95\)|rgb\(11, 27, 58\)/.test(d.fondo), await foto(admin, 'EV-CP-342_destacada_con_tema'));
for (const i of iconos) check('CP-341', `Icono del indicador «${i.tarjeta}» con tema de empresa`, '≥ 3:1', m(i), i.contraste >= 3, await foto(admin, 'EV-CP-341_iconos_indicadores'));
await admin.locator('.apollo-company').screenshot({ path: `${salida}/EV-CP-342_empresa_actual.png` });

// ───── CP-338 · cambio con la sesión abierta
await api(su, 'PATCH', `/empresas/${A}/tema`, { colorPrimario: '#9a3412', colorAcento: '#0f766e' });
await admin.waitForTimeout(16000);
await admin.locator('h1').first().click();
await admin.waitForTimeout(2000);
let v = await variables(admin);
const boton2 = await medir(admin.getByRole('button', { name: /Nuevo usuario/ }));
check('CP-338', 'Sesión abierta recibe el tema nuevo sin recargar (tras interactuar)', '#9a3412 · #0f766e', `${v.primary} · ${v.accent} · botón ${boton2?.fondo}`, v.primary === '#9a3412' && v.accent === '#0f766e' && boton2?.fondo === '#9a3412', await foto(admin, 'EV-CP-338_sesion_abierta'));
await paginas.trabajador.reload();
await paginas.trabajador.waitForLoadState('networkidle');
v = await variables(paginas.trabajador);
check('CP-338', 'Al recargar se aplica el tema nuevo', '#9a3412 · #0f766e', `${v.primary} · ${v.accent}`, v.primary === '#9a3412' && v.accent === '#0f766e');
await api(su, 'PATCH', `/empresas/${A}/tema`, { colorPrimario: null, colorAcento: null });
await admin.reload();
await admin.waitForLoadState('networkidle');
v = await variables(admin);
check('CP-338', 'Quitar el tema devuelve Apollo', '#1a5fd0 · #1a5fd0 · sin variables en <html>', `${v.primary} · ${v.accent} · «${v.marca}»`, v.primary === '#1a5fd0' && v.accent === '#1a5fd0' && !v.marca.includes('--marca'));
await api(su, 'PATCH', `/empresas/${A}/tema`, { colorPrimario: '#14532d', colorAcento: '#9d174d' });

// ───── CP-339 · aislamiento
const adminB = await sesion('ht08.admin.b', 'qa-ht08-b');
await adminB.goto(`${web}/admin/usuarios`);
await adminB.waitForLoadState('networkidle');
v = await variables(adminB);
check('CP-339', 'La empresa B ve el tema Apollo', '#1a5fd0 · #1a5fd0', `${v.primary} · ${v.accent}`, v.primary === '#1a5fd0' && v.accent === '#1a5fd0', await foto(adminB, 'EV-CP-339_empresa_B'));
await su.reload();
await su.waitForLoadState('networkidle');
v = await variables(su);
check('CP-339', 'El superadmin ve el tema Apollo', '#1a5fd0 · #1a5fd0', `${v.primary} · ${v.accent}`, v.primary === '#1a5fd0' && v.accent === '#1a5fd0');

// ───── CP-340 · cierre de sesión en la misma pestaña
await admin.reload();
await admin.waitForLoadState('networkidle');
await admin.getByRole('button', { name: /Menú de perfil/ }).click();
await admin.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
await admin.waitForURL(/\/login/);
await admin.waitForLoadState('networkidle');
v = await variables(admin);
check('CP-340', 'Tras cerrar sesión el login no conserva el tema', '#1a5fd0 · sin variables', `${v.primary} · «${v.marca}»`, v.primary === '#1a5fd0' && !v.marca.includes('--marca'), await foto(admin, 'EV-CP-340_login_sin_tema'));
await entrar(admin, 'ht08.admin.b', 'qa-ht08-b');
v = await variables(admin);
check('CP-340', 'El siguiente usuario de otra empresa no hereda el tema', '#1a5fd0 · #1a5fd0', `${v.primary} · ${v.accent}`, v.primary === '#1a5fd0' && v.accent === '#1a5fd0');
// Sesión que muere por el servidor (cookie borrada)
await admin.getByRole('button', { name: /Menú de perfil/ }).click();
await admin.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
await admin.waitForURL(/\/login/);
await entrar(admin, 'ht08.admin.a', 'qa-ht08-a');
await admin.context().clearCookies();
await admin.reload();
await admin.waitForURL(/\/login/);
await admin.waitForLoadState('networkidle');
v = await variables(admin);
check('CP-340', 'Sesión perdida: el login no conserva el tema', '#1a5fd0 · sin variables', `${v.primary} · «${v.marca}»`, v.primary === '#1a5fd0' && !v.marca.includes('--marca'));

// ───── CP-341 · claro, oscuro y sistema; contraste, incluido el límite que la API acepta (R2: primario #767676, acento #6e6e6e)
const temas = { empresa: ['#14532d', '#9d174d'], limite: ['#767676', '#6e6e6e'] };
for (const [nombre, [p, a]] of Object.entries(temas)) {
  await api(su, 'PATCH', `/empresas/${A}/tema`, { colorPrimario: p, colorAcento: a });
  for (const esquema of ['light', 'dark']) {
    const page = await sesion('ht08.admin.a', 'qa-ht08-a', esquema);
    await page.goto(`${web}/admin/usuarios`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(800);
    const oscuro = await page.evaluate(() => document.documentElement.classList.contains('dark'));
    const boton = await medir(page.getByRole('button', { name: /Nuevo usuario/ }));
    const nav = await medir(page.locator('aside a[aria-current=page] span:not(.sr-only)').last());
    const v2 = await variables(page);
    medidas[`${nombre}_${esquema}`] = { oscuro, boton, nav, variables: v2 };
    const ev = await foto(page, `EV-CP-341_${nombre}_${esquema}`);
    check('CP-341', `${nombre} (${p}) · ${esquema} (sistema): modo aplicado`, esquema === 'dark' ? 'oscuro' : 'claro', oscuro ? 'oscuro' : 'claro', oscuro === (esquema === 'dark'), ev);
    check('CP-341', `${nombre} · ${esquema}: texto del botón principal`, '≥ 4.5:1', m(boton), boton?.contraste >= 4.5, ev);
    check('CP-341', `${nombre} · ${esquema}: opción activa del menú`, '≥ 4.5:1', m(nav), nav?.contraste >= 4.5, ev);
    await page.context().close();
  }
}
// Selector manual de apariencia con tema de empresa
await api(su, 'PATCH', `/empresas/${A}/tema`, { colorPrimario: '#14532d', colorAcento: '#9d174d' });
const manual = await sesion('ht08.admin.a', 'qa-ht08-a', 'light');
const apariencia = async (opcion) => {
  await manual.getByRole('button', { name: /Menú de perfil/ }).click();
  await manual.getByRole('menuitemradio', { name: opcion }).click();
  await manual.waitForTimeout(600);
  return { oscuro: await manual.evaluate(() => document.documentElement.classList.contains('dark')), ...(await variables(manual)) };
};
let x = await apariencia('Oscuro');
check('CP-341', 'Selector Oscuro mantiene la marca (derivada del primario)', 'oscuro · primario distinto de Apollo oscuro', `${x.oscuro ? 'oscuro' : 'claro'} · ${x.primary}`, x.oscuro && x.marca.includes('#14532d'));
x = await apariencia('Claro');
check('CP-341', 'Selector Claro vuelve a los colores de la empresa', '#14532d', x.primary, !x.oscuro && x.primary === '#14532d');
x = await apariencia('Sistema');
check('CP-341', 'Selector Sistema sigue al navegador (claro)', 'claro · #14532d', `${x.oscuro ? 'oscuro' : 'claro'} · ${x.primary}`, !x.oscuro && x.primary === '#14532d');
await api(su, 'PATCH', `/empresas/${A}/tema`, { colorPrimario: null, colorAcento: null });

check('CP-337', 'Sin errores de JavaScript en las pantallas', '0', errores.join(' | ') || '0', errores.length === 0);
writeFileSync(`${salida}/ht08-navegador.json`, JSON.stringify({ fecha: new Date().toISOString(), resultados, medidas }, null, 2));
console.log(`\n${resultados.filter((r) => r.resultado === 'Aprobado').length}/${resultados.length} aprobadas`);
console.log(JSON.stringify(medidas, null, 1));
await browser.close();
