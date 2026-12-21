// QA HU-25 (APO-120) · recorrido de pantalla contra la app real (cliente :5173). Uso: node qa_hu25_ui.cjs <carpeta-salida> [sin-ia]
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const { chromium, webkit, devices } = require(process.env.PLAYWRIGHT_PATH || 'C:/Users/Elliot/AppData/Local/qa-tools/playwright/node_modules/playwright-core');

const OUT = path.resolve(process.argv[2]);
const SIN_IA = process.argv[3] === 'sin-ia';
const IPHONE_ONLY = process.argv[3] === 'iphone';
const LOCAL = path.join(__dirname, '../_local/hu25');
const PASS = fs.readFileSync(path.join(LOCAL, 'secreto.txt'), 'utf8');
const id = (n) => `25250000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const psql = (sql) => cp.execFileSync('docker', ['exec', '-i', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apollo_hu25_qa', '-v', 'ON_ERROR_STOP=1', '-At'], { input: sql, encoding: 'utf8' }).trim();
const restaurar = () => psql('begin; delete from preguntas; insert into preguntas select * from qa_snap_preguntas; commit;');
const WEB = 'http://localhost:5173';
const res = [];
const nota = (cp_, ok, detalle) => { res.push({ cp: cp_, ok, detalle }); console.log(ok ? 'PASA ' : 'FALLA', cp_, '·', detalle); };
const errores = [];

async function entrar(ctx) {
  const p = await ctx.newPage();
  p.on('console', (m) => m.type() === 'error' && errores.push(m.text().slice(0, 200)));
  await p.goto(`${WEB}/login`);
  await p.fill('#subdominio', 'qa-hu25-a');
  await p.fill('#usuario', 'hu25.sup1');
  await p.fill('#password', PASS);
  await p.click('button[type=submit]');
  await p.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15000 });
  return p;
}
async function banco(p, curso = 201) {
  await p.goto(`${WEB}/supervisor/capacitaciones/${id(curso)}/preguntas`);
  await p.getByRole('heading', { name: /^Preguntas\s*\(/ }).waitFor({ timeout: 15000 });
}
const lista = (p) => p.getByRole('list', { name: 'Lista de preguntas' });
const item = (p, texto) => lista(p).locator('li').filter({ hasText: texto }).locator('button').first();
const panel = (p) => p.locator('aside[aria-label^="Detalle"]');
const foto = async (p, n, full = false) => { await p.waitForTimeout(500); await p.screenshot({ path: path.join(OUT, `${n}.png`), fullPage: full }); };
const paso = async (nombre, fn) => { try { await fn(); } catch (e) { nota(nombre, false, 'ERROR de ejecución: ' + e.message.split('\n')[0]); } };

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  restaurar();
  const browser = await chromium.launch({ channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-PE' });
  const p = await entrar(ctx);
  await banco(p);

  if (SIN_IA) {
    await paso('E2E-IA', async () => {
      await item(p, '¿Qué se revisa antes').click();
      const boton = panel(p).getByRole('button', { name: 'Regenerar' });
      const texto = await panel(p).innerText();
      nota('CP-897', await boton.isDisabled() && /no está disponible/i.test(texto) && !/AI_GATEWAY|_MODEL_|_USD_/.test(texto), `sin IA: botón deshabilitado=${await boton.isDisabled()}; motivo visible: «${(texto.match(/La regeneración.*$/m) || [''])[0]}»`);
      await foto(p, '12-sin-ia');
    });
    await browser.close();
    fs.writeFileSync(path.join(OUT, 'ui-sin-ia.json'), JSON.stringify(res, null, 1));
    return;
  }

  if (!IPHONE_ONLY) {
  await paso('CP-879', async () => {
    await foto(p, '01-lista');
    await item(p, '¿Qué se revisa antes').click();
    await panel(p).getByRole('tab', { name: 'Fuente' }).click();
    await panel(p).locator('video').waitFor({ timeout: 15000 });
    await p.waitForTimeout(2000);
    const t = await p.evaluate(() => { const v = document.querySelector('aside video'); return { t: v.currentTime, listo: v.readyState }; });
    nota('CP-879', t.listo > 0, `video cargado; posición inicial ${t.t.toFixed(0)} s (origen 10–20 s)`);
    await foto(p, '02-fuente-video');
    nota('CP-882', /Minuto 0:1\d|Minuto 0:20/.test(await panel(p).innerText()), `panel: «${(await panel(p).innerText()).match(/Minuto [\d:]+/)?.[0]}», el origen es 0:10–0:20`);
  });
  await paso('CP-882b', async () => {
    await panel(p).getByRole('button', { name: /Ir al minuto/ }).click();
    await p.waitForTimeout(1500);
    const v = await p.evaluate(() => { const x = document.querySelector('aside video'); return { t: x.currentTime, pausado: x.paused }; });
    nota('CP-882b', v.t >= 10 && v.t < 20 && !v.pausado, `«Ir al minuto 0:10»: el video queda en ${v.t.toFixed(0)} s, ${v.pausado ? 'pausado' : 'reproduciendo'}`);
    await foto(p, '02b-ir-al-minuto');
  });
  await paso('CP-880', async () => {
    await item(p, 'sobre las hebillas').click();
    await panel(p).locator('img').waitFor({ timeout: 15000 });
    await p.waitForTimeout(800);
    const ancho = await panel(p).locator('img').evaluate((i) => i.naturalWidth);
    nota('CP-880', ancho > 0, `diapositiva cargada (${ancho}px): ${(await panel(p).innerText()).match(/Diapositiva \d+ de \d+/)?.[0]}`);
    await foto(p, '03-fuente-diapositiva');
  });
  await paso('CP-881', async () => {
    await item(p, 'Antigua de diapositivas').click();
    await p.waitForTimeout(1500);
    const t = await panel(p).innerText();
    nota('CP-881', /aproximada/i.test(t), 'pregunta anterior a HU-25: fuente aproximada por rango');
    await foto(p, '04-fuente-antigua');
  });
  await paso('CP-884', async () => {
    await item(p, 'IA por tema').click();
    await p.waitForTimeout(1500);
    const t = await panel(p).innerText();
    nota('CP-884', /Generada por IA.*sin fuente registrada/i.test(t) && !/Escrita a mano/.test(t), /Escrita a mano/.test(t) ? 'pregunta con chip «IA» y el panel dice «Escrita a mano … redactada manualmente»' : 'sin rótulo manual');
    await foto(p, '05-ia-escrita-a-mano');
  });
  await paso('CP-899', async () => {
    const t = await lista(p).locator('li').filter({ hasText: 'IA sin momento' }).innerText();
    await lista(p).locator('li').filter({ hasText: 'IA sin momento' }).screenshot({ path: path.join(OUT, '05b-chip-pantalla.png') });
    nota('CP-899', /Video.*sin minuto asignado/i.test(t) && !/Pantalla/.test(t), `chip de una pregunta de video sin momento: «${t.split('\n').find((l) => /·/.test(l) && !/Correcta/.test(l))?.trim()}»`);
  });

  await paso('CP-883', async () => {
    await item(p, 'sobre las hebillas').click();
    await panel(p).getByRole('tab', { name: 'Pregunta' }).click();
    await panel(p).getByRole('button', { name: 'Editar', exact: true }).click();
    await foto(p, '06-editar-inline');
    const sel = panel(p).locator('select').filter({ has: p.locator('option', { hasText: 'Manual de anclajes' }) });
    await sel.selectOption({ label: (await sel.locator('option', { hasText: 'Manual de anclajes' }).innerText()).trim() });
    await panel(p).getByRole('button', { name: /Guardar/ }).click();
    await p.getByText('Pregunta actualizada').waitFor({ timeout: 10000 });
    await panel(p).getByRole('tab', { name: 'Fuente' }).click();
    await panel(p).locator('img').waitFor({ timeout: 15000 });
    await p.waitForTimeout(800);
    const t = await panel(p).innerText();
    const src = await panel(p).locator('img').getAttribute('src');
    nota('CP-883', src.includes(id(303)), `tras mover de cápsula: «${t.match(/Diapositiva \d+ de \d+/)?.[0]}», imagen del material ${src.includes(id(304)) ? '«Manual anclajes» (no es su origen)' : '«Manual arnés»'}`);
    await foto(p, '07-fuente-tras-mover');
  });
  restaurar();
  await banco(p);

  await paso('CP-893', async () => {
    const menu = p.getByRole('button', { name: 'Acciones de la pregunta 1' });
    await menu.focus();
    await p.keyboard.press('Enter');
    await p.waitForTimeout(700);
    const abierto = await p.getByRole('menuitem', { name: 'Editar' }).isVisible().catch(() => false);
    nota('CP-893', abierto, abierto ? 'Enter abre el menú de acciones' : 'Enter sobre el botón «⋯» no abre el menú (el foco está visible y no pasa nada)');
    await foto(p, '08-teclado-enter-menu');
    await p.keyboard.press('Escape');
    await item(p, '¿Qué se revisa antes').click();
    await item(p, '¿Qué se revisa antes').focus();
    await p.keyboard.press('ArrowDown');
    const actual = await lista(p).locator('[aria-current=true]').innerText();
    nota('CP-893c', /anclaje/.test(actual), 'flecha abajo selecciona la siguiente');
  });

  await paso('CP-893d', async () => {
    await banco(p);
    await item(p, 'sobre las hebillas').focus();
    await p.keyboard.press('Enter');
    await p.waitForTimeout(600);
    const actual = (await lista(p).locator('[aria-current=true] p').first().innerText());
    nota('CP-893d', /sobre las hebillas/.test(actual), `con Tab hasta la pregunta 3 y Enter queda seleccionada «${actual}»`);
    await foto(p, '08b-teclado-enter-pregunta');
  });

  await paso('CP-889', async () => {
    restaurar();
    await banco(p);
    await item(p, '¿Qué se revisa antes').click();
    await panel(p).getByRole('tab', { name: 'Pregunta' }).click();
    await panel(p).getByRole('button', { name: 'Regenerar' }).click();
    await p.fill('#instruccion-regenerar', 'hazla más difícil');
    await panel(p).getByRole('button', { name: 'Regenerar pregunta' }).click();
    await panel(p).getByRole('button', { name: 'Volver a la anterior' }).waitFor({ timeout: 15000 });
    await foto(p, '09-comparacion', true);
    await panel(p).getByRole('button', { name: 'Volver a la anterior' }).click();
    await p.getByText('Se restauró la pregunta anterior').waitFor({ timeout: 10000 });
    const t = await panel(p).innerText();
    const fila = psql(`select enunciado, editada_por_humano, regeneraciones from preguntas where id='${id(601)}'`);
    nota('CP-889', fila.startsWith('¿Qué se revisa antes'), `vuelve a la anterior (BD: ${fila}); el encabezado queda «${t.match(/Regenerada \d+×/)?.[0] || 'sin contador'}»`);
  });

  await paso('CP-886', async () => {
    restaurar();
    await banco(p);
    const antes = await lista(p).locator('li').count();
    await item(p, '¿Dónde se fija').click();
    await panel(p).getByRole('button', { name: /Eliminar pregunta/ }).click();
    await foto(p, '10-confirmar-eliminar');
    await p.getByRole('button', { name: 'Eliminar', exact: true }).last().click();
    await p.getByText('Pregunta eliminada').waitFor({ timeout: 10000 });
    nota('CP-886', (await lista(p).locator('li').count()) === antes - 1, `pide confirmación y quita solo una (${antes} → ${antes - 1})`);
  });

  await paso('CP-895', async () => {
    restaurar();
    await banco(p);
    await p.getByRole('tab', { name: 'Generadas por IA' }).click();
    const n = await lista(p).locator('li').count();
    const manual = await lista(p).getByText('Manual: ¿cuándo').count();
    await item(p, '¿Qué se revisa antes').click();
    await panel(p).getByRole('button', { name: 'Marcar revisada' }).click();
    await p.getByText(/1 de \d+ revisadas/).waitFor({ timeout: 8000 });
    await banco(p);
    nota('CP-895', manual === 0 && (await p.getByText(/1 de \d+ revisadas/).isVisible()), `filtro IA: ${n} preguntas sin las manuales; «revisada» persiste al recargar`);
  });

  await paso('CP-892', async () => {
    await banco(p, 206);
    await item(p, 'Publicada').click();
    const boton = panel(p).getByRole('button', { name: /Marcar revisada|Revisada/ });
    const aviso = await p.getByText(/modo\s+lectura/).isVisible();
    const visible = await boton.isVisible();
    if (visible) await boton.click();
    await p.waitForTimeout(1000);
    const bd = psql(`select revisada from preguntas where id='${id(661)}'`);
    nota('CP-892', aviso && !visible && bd === 'f', `aviso de modo lectura=${aviso}; «Marcar revisada» ${bd === 't' ? 'guarda igual en la capacitación publicada' : 'no guarda'}`);
    await foto(p, '11-lectura-revisada');
  });
  restaurar();
  }
  await ctx.close();

  for (const [nombre, motor, opts, n] of [
    ['Pixel 7 (Edge)', chromium, { ...devices['Pixel 7'] }, 'android'],
    ['iPhone 15 (WebKit)', webkit, { ...devices['iPhone 15'] }, 'iphone'],
    ['Laptop 1280', chromium, { viewport: { width: 1280, height: 720 } }, 'laptop'],
  ]) {
    if (IPHONE_ONLY && n !== 'iphone') continue;
    await paso(`CP-894-${n}`, async () => {
      const b = await motor.launch(motor === chromium ? { channel: 'msedge' } : { executablePath: process.env.WEBKIT_PATH });
      const c = await b.newContext({ ...opts, locale: 'es-PE' });
      const m = await entrar(c);
      await banco(m);
      const desborde = await m.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      await foto(m, `13-${n}-lista`);
      await item(m, 'sobre las hebillas').click();
      await panel(m).getByRole('tab', { name: 'Fuente' }).click();
      await panel(m).locator('img').waitFor({ timeout: 15000 });
      await foto(m, `14-${n}-detalle`);
      let extra = '';
      if (n !== 'laptop') {
        await m.keyboard.press('Escape');
        await m.waitForTimeout(500);
        const sigue = await panel(m).getByRole('button', { name: 'Volver a la lista' }).isVisible();
        extra = sigue ? '; Esc no cierra el detalle' : '; Esc cierra el detalle';
        nota(`CP-898-${n}`, !sigue, `${nombre}: Esc ${sigue ? 'no cierra' : 'cierra'} el detalle a pantalla completa`);
        if (sigue) await panel(m).getByRole('button', { name: 'Volver a la lista' }).click();
      }
      nota(`CP-894-${n}`, desborde <= 0, `${nombre}: sin desborde horizontal (${desborde}px), abre detalle y fuente${extra}`);
      await b.close();
    });
  }
  await browser.close();
  restaurar();
  fs.writeFileSync(path.join(OUT, IPHONE_ONLY ? 'ui-iphone.json' : 'ui.json'), JSON.stringify(res, null, 1));
  console.log('errores de consola:', JSON.stringify([...new Set(errores)].slice(0, 8)));
})();
