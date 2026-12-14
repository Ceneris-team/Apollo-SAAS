// QA HT-08 (APO-351) · Catálogo en Storybook (CA2): cada entrada carga, la búsqueda encuentra los componentes,
// las páginas Docs traen ejemplos, props y código, el selector «Tema de empresa» cambia las variables y
// todo componente de shared/components/ui está documentado.
// Uso: PLAYWRIGHT_PATH=<node_modules/playwright> node qa/apollo/scripts/verificar_ht08_storybook.mjs <carpeta-salida> [url]
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const salida = resolve(process.argv[2] ?? 'qa/apollo/03_Evidencias/HT08/R1');
const sb = process.argv[3] ?? 'http://localhost:6006';
mkdirSync(salida, { recursive: true });
const resultados = [];
function check(cp, nombre, esperado, obtenido, ok, evidencia = '') {
  resultados.push({ cp, nombre, esperado: String(esperado), obtenido: String(obtenido), resultado: ok ? 'Aprobado' : 'Fallido', evidencia });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const foto = async (page, nombre) => { await page.waitForTimeout(500); await page.screenshot({ path: `${salida}/${nombre}.png` }); return `${nombre}.png`; };

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge' });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light', reducedMotion: 'reduce' })).newPage();
page.setDefaultTimeout(30000);
let errores = [];
page.on('pageerror', (e) => errores.push(e.message));

const indice = Object.values((await (await fetch(`${sb}/index.json`)).json()).entries);
const abrir = async (e, globals = '') => {
  errores = [];
  await page.goto(`${sb}/iframe.html?id=${encodeURIComponent(e.id)}&viewMode=${e.type === 'docs' ? 'docs' : 'story'}${globals && `&globals=${globals}`}`);
  const raiz = e.type === 'docs' ? '#storybook-docs' : '#storybook-root';
  await page.waitForFunction((r) => document.querySelector(r)?.children.length > 0 || document.body.classList.contains('sb-show-errordisplay'), raiz).catch(() => {});
  await page.waitForTimeout(700);
  return page.evaluate((r) => ({
    error: document.body.classList.contains('sb-show-errordisplay') ? document.querySelector('#error-message')?.textContent?.slice(0, 200) : '',
    hijos: document.querySelector(r)?.children.length ?? 0,
    cargando: Boolean(document.querySelector('.sb-preparing-story:not([hidden])') && getComputedStyle(document.querySelector('.sb-preparing-story')).display !== 'none'),
  }), raiz);
};

// CP-344 · todas las entradas renderizan
for (const e of indice) {
  const r = await abrir(e);
  const ok = !r.error && r.hijos > 0 && errores.length === 0;
  check('CP-344', `${e.title} › ${e.name} carga`, 'renderiza sin errores', ok ? 'renderiza' : `hijos ${r.hijos} · ${r.error || errores.join(' | ').slice(0, 200)}`, ok);
}

// CP-343 · documentación: descripción, ejemplos, props y código
const docs = {};
for (const e of indice.filter((x) => x.type === 'docs')) {
  await abrir(e);
  const d = await page.evaluate(() => {
    const r = document.querySelector('#storybook-docs');
    return {
      texto: r.innerText.length,
      ejemplos: r.querySelectorAll('.docs-story, .sb-story').length,
      botonesCodigo: [...r.querySelectorAll('button')].filter((b) => /show code/i.test(b.textContent)).length,
      bloquesCodigo: r.querySelectorAll('pre').length,
      filasProps: r.querySelectorAll('.docblock-argstable-body tr').length,
    };
  });
  docs[e.title] = d;
  console.log(`INFO ${e.title}: ${JSON.stringify(d)}`);
  await foto(page, `EV-CP-343_docs_${e.title.split('/').pop().replace(/[^A-Za-z]/g, '')}`);
}
for (const [titulo, d] of Object.entries(docs).filter(([t]) => !t.startsWith('Fundamentos'))) {
  check('CP-343', `${titulo}: ejemplos y código`, '≥ 1 ejemplo y «Show code»', `${d.ejemplos} ejemplos · ${d.botonesCodigo} «Show code» · ${d.filasProps} filas de props`, d.ejemplos > 0 && d.botonesCodigo + d.bloquesCodigo > 0);
}

// CP-343 · búsqueda en la barra lateral
await page.goto(`${sb}/?path=/docs/fundamentos-introducción--docs`);
const buscador = page.locator('#storybook-explorer-searchfield');
await buscador.waitFor();
for (const nombre of ['Button', 'Modal', 'ConfirmDialog', 'CredentialDialog', 'ActionMenu', 'IconButton', 'StatCard', 'DataTable', 'EmptyState', 'Select', 'Alerta', 'Card', 'Badge', 'Tooltip', 'Combobox', 'UsoLimite', 'Toaster']) {
  await buscador.fill(nombre);
  await page.waitForTimeout(700);
  const hallados = await page.locator('#storybook-explorer-menu [role=option]').allInnerTexts();
  const lista = hallados.map((h) => h.replace(/\s+/g, ' ').trim());
  const exacto = lista.some((h) => h.toLowerCase().includes(nombre.toLowerCase()));
  const ev = ['Combobox', 'UsoLimite', 'ConfirmDialog'].includes(nombre) ? await foto(page, `EV-CP-343_buscar_${nombre}`) : '';
  check('CP-343', `Buscar «${nombre}»`, 'aparece en los resultados', lista.slice(0, 3).join(' | ') || 'sin resultados', exacto, ev);
}

// CP-343 · cobertura: cada componente compartido exportado está en alguna historia o en la introducción
const base = resolve('apps/client/src/shared/components/ui');
const carpetaDocs = join(base, 'docs');
const documentacion = readdirSync(carpetaDocs).map((f) => readFileSync(join(carpetaDocs, f), 'utf8')).join('\n');
const cobertura = [];
for (const archivo of [...readdirSync(base), ...readdirSync(join(base, 'base')).map((f) => `base/${f}`)].filter((f) => /\.tsx$/.test(f) && !/\.test\./.test(f))) {
  const codigo = readFileSync(join(base, archivo), 'utf8');
  const exportados = [...codigo.matchAll(/export (?:default )?(?:function|const) ([A-Z][a-zA-Z0-9]+)/g), ...[...codigo.matchAll(/export \{([^}]+)\}/g)].flatMap((x) => x[1].split(',').map((n) => [null, n.trim().split(' ').pop()]))].map((x) => x[1]).filter((n) => /^[A-Z][a-z]/.test(n));
  const faltan = [...new Set(exportados)].filter((n) => !new RegExp(`\\b${n}\\b`).test(documentacion));
  cobertura.push({ archivo, exportados: [...new Set(exportados)], faltan });
  console.log(`INFO cobertura ${archivo}: faltan [${faltan.join(', ')}]`);
}
for (const f of ['Button', 'Modal', 'ActionMenu', 'Field', 'DataDisplay', 'Dialogs', 'Combobox', 'UsoLimite', 'sonner']) {
  const c = cobertura.find((x) => x.archivo === `${f}.tsx`);
  const alguno = c.exportados.some((n) => !c.faltan.includes(n));
  check('CP-343', `Componente compartido ${f}.tsx documentado`, 'presente en el catálogo', alguno ? 'documentado' : `sin documentación (${c.exportados.join(', ')})`, alguno);
}

// CP-344 · selector «Tema de empresa» y modo oscuro
const colores = indice.find((e) => e.id === 'fundamentos-tokens--colores');
const variante = indice.find((e) => e.id === 'componentes-button--variantes');
const leerVars = () => page.evaluate(() => ({
  primary: getComputedStyle(document.documentElement).getPropertyValue('--primary').trim(),
  boton: getComputedStyle([...document.querySelectorAll('#storybook-root button')].find((b) => b.textContent.trim() === 'Primario') ?? document.body).backgroundColor,
}));
for (const [tema, hex, rgb] of [['apollo', '#1a5fd0', 'rgb(26, 95, 208)'], ['vino', '#7a1f5c', 'rgb(122, 31, 92)'], ['verde', '#14532d', 'rgb(20, 83, 45)'], ['naranja', '#9a3412', 'rgb(154, 52, 18)']]) {
  await abrir(variante, `tema:${tema}`);
  const v = await leerVars();
  check('CP-344', `Tema de empresa «${tema}» cambia el Button`, `${hex} · ${rgb}`, `${v.primary} · ${v.boton}`, v.primary === hex && v.boton === rgb, await foto(page, `EV-CP-344_tema_${tema}`));
}
await abrir(colores, 'tema:verde');
await foto(page, 'EV-CP-344_tokens_colores');
await abrir(variante, 'tema:verde;theme:dark');
const oscuro = await page.evaluate(() => document.documentElement.classList.contains('dark'));
check('CP-344', 'Apariencia oscura con tema de empresa', 'clase dark', oscuro ? 'dark' : 'claro', oscuro, await foto(page, 'EV-CP-344_oscuro'));

// CP-342 · el componente DataTable del catálogo con tema de empresa
await abrir(indice.find((e) => e.id === 'componentes-datos--listado'), 'tema:naranja');
const celda = await page.evaluate(() => { const e = document.querySelector('.apollo-table tbody td:first-child'); return e && getComputedStyle(e).color; });
check('CP-342', 'Catálogo · DataTable con tema naranja: primera columna', 'no queda en el azul Apollo', celda, Boolean(celda) && celda !== 'rgb(23, 62, 92)', await foto(page, 'EV-CP-342_catalogo_datatable_naranja'));

// R2 · DEF-38: la tabla «Capas» de la Introducción se ve como tabla (no texto con barras)
const intro = indice.find((e) => e.type === 'docs' && /introducci/i.test(e.title));
await abrir(intro);
const capas = await page.evaluate(() => { const r = document.querySelector('#storybook-docs'); const t = [...r.querySelectorAll('table')].find((x) => /Capa/.test(x.querySelector('th')?.textContent ?? '')); const barras = /\|\s*-{3}/.test(r.innerText); if (t) t.scrollIntoView({ block: 'center' }); return { tabla: Boolean(t), encabezados: t ? [...t.querySelectorAll('th')].map((x) => x.textContent.trim()) : [], filas: t ? t.querySelectorAll('tbody tr').length : 0, barras }; });
check('CP-343', 'Introducción: tabla «Capas»', 'tabla con encabezados y filas, sin «|---»', `${capas.tabla ? 'tabla' : 'sin tabla'} · [${capas.encabezados.join(', ')}] · ${capas.filas} filas · ${capas.barras ? 'con barras' : 'sin barras'}`, capas.tabla && capas.filas > 0 && !capas.barras, await foto(page, 'EV-CP-343_tabla_Capas'));

// R2 · historias nuevas (DEF-37): cada una abre y muestra sus ejemplos
for (const nombre of ['Combobox', 'UsoLimite', 'Toaster']) {
  const historias = indice.filter((e) => e.type === 'story' && e.title.split('/').pop() === nombre);
  for (const e of historias) { const r = await abrir(e); check('CP-343', `${nombre} › ${e.name} carga`, 'renderiza sin errores', r.hijos > 0 && !r.error && !errores.length ? 'renderiza' : `hijos ${r.hijos} · ${r.error || errores.join(' | ').slice(0, 200)}`, r.hijos > 0 && !r.error && !errores.length, await foto(page, `EV-CP-343_${nombre}_${e.name.replace(/[^A-Za-z0-9]/g, '')}`)); }
  if (!historias.length) check('CP-343', `${nombre}: historias`, '≥ 1', '0', false);
}

// R2 · StatCard destacada del catálogo con tema verde (superficie del rediseño Soft Blue)
await abrir(indice.find((e) => e.id === 'componentes-datos--indicadores-de-estado'), 'tema:verde');
const dest = await page.evaluate(() => { const e = document.querySelector('#storybook-root .apollo-destacada'); return e && getComputedStyle(e).backgroundImage; });
check('CP-342', 'Catálogo · StatCard destacada con tema verde', 'no queda en el azul marino fijo (#17325f → #0b1b3a)', dest ?? 'no encontrada', Boolean(dest) && !/rgb\(23, 50, 95\)/.test(dest), await foto(page, 'EV-CP-342_catalogo_statcard_verde'));

writeFileSync(`${salida}/ht08-storybook.json`, JSON.stringify({ fecha: new Date().toISOString(), entradas: indice.length, docs, cobertura, resultados }, null, 2));
console.log(`\n${resultados.filter((r) => r.resultado === 'Aprobado').length}/${resultados.length} aprobadas`);
await browser.close();
