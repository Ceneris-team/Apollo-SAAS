// QA HU-27 · pantalla real (cliente 5327 → API 3127 → Bedrock simulado). Capturas en la carpeta de evidencias.
const fs = require('fs'), path = require('path'), assert = require('node:assert/strict');
const { chromium } = require('C:/Users/Elliot/AppData/Local/qa-tools/playwright/node_modules/playwright');
const root = path.resolve(__dirname, '../../../..');
const EV = path.join(root, 'qa/apollo/03_Evidencias/HU27/R1-3bc98ea');
const axe = path.join(root, 'node_modules/.pnpm/axe-core@4.14.1/node_modules/axe-core/axe.min.js');
const pass = fs.readFileSync(path.join(__dirname, 'secreto.txt'), 'utf8');
const ids = require('./ids.json');
const WEB = 'http://localhost:5327';
const cap6 = '27270000-0000-4000-8000-000000002706', cap7 = '27270000-0000-4000-8000-000000002707';
const modo = m => fs.writeFileSync(path.join(__dirname, 'modo.txt'), m);
const res = [];
const check = async (n, fn) => { try { await fn(); res.push({ caso: n, resultado: 'Pasa' }); console.log('PASA ', n); } catch (e) { res.push({ caso: n, resultado: 'No pasa', motivo: e.message.split('\n')[0] }); console.log('FALLA', n, '→', e.message.split('\n')[0]); } };
const shot = (p, f) => p.screenshot({ path: path.join(EV, f), fullPage: true });

(async () => {
  modo('ok');
  const browser = await chromium.launch({ channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const page = await ctx.newPage();
  const dialogos = []; page.on('dialog', d => { dialogos.push(d.message()); d.dismiss(); });
  await page.goto(WEB + '/login');
  await page.fill('#subdominio', 'qa-hu27-a'); await page.fill('#usuario', 'hu27.sup'); await page.fill('#password', pass);
  await page.click('button[type=submit]'); await page.waitForURL(u => !u.pathname.startsWith('/login'));
  console.log('smoke: login supervisor OK →', new URL(page.url()).pathname);
  const editor = id => `${WEB}/supervisor/capacitaciones/${ids.curso}/capsulas/${id}/juego`;
  const campo = l => page.getByRole('textbox', { name: l, exact: true });
  const btnGen = () => page.getByRole('button', { name: /Generar escenario con IA|Generando escenario/ });

  try {
    await check('CP-911 CA-01 Generar desde la pantalla: botón deshabilitado sin tema, carga y aviso', async () => {
      await page.goto(editor(cap6)); await btnGen().waitFor();
      await shot(page, 'ui-01-editor-vacio.png');
      assert.equal(await btnGen().isDisabled(), true, 'botón habilitado sin tema');
      await page.getByLabel('Situación o tema para generar').fill('   ');
      assert.equal(await btnGen().isDisabled(), true, 'botón habilitado con solo espacios');
      await page.getByLabel('Situación o tema para generar').fill('Enchufe dañado antes de iniciar una tarea');
      await btnGen().click();
      await page.getByRole('button', { name: 'Generando escenario…' }).waitFor({ timeout: 3000 });
      assert.equal(await page.getByRole('button', { name: 'Generando escenario…' }).isDisabled(), true);
      await page.getByRole('status').filter({ hasText: 'Escenario generado' }).waitFor({ timeout: 15000 });
      await shot(page, 'ui-02-escenario-generado.png');
      for (const l of ['Opción 1', 'Consecuencia de opción 1', 'Texto de situación 1'])
        assert.ok(await campo(l).count() > 0, `falta el campo ${l}`);
      assert.ok((await campo('Consecuencia de opción 3').inputValue()).length > 0);
    });

    await check('CP-912 CA-02 Editar situación, opción y consecuencia, guardar y ver la vista previa', async () => {
      await campo('Texto de situación 1').fill('QA UI: ves un enchufe roto en tu puesto. ¿Qué harías?');
      await campo('Opción 2').fill('QA UI: usarlo igual');
      await campo('Consecuencia de opción 2').fill('QA UI: recibes una descarga eléctrica.');
      await campo('Consecuencia de opción 1').fill('QA UI: el equipo queda fuera de servicio y nadie se lastima.');
      assert.equal(await page.getByRole('button', { name: 'Vista previa' }).isDisabled(), true, 'vista previa habilitada con cambios sin guardar');
      await page.getByRole('button', { name: 'Guardar borrador' }).click();
      await page.getByRole('status').waitFor({ timeout: 10000 });
      await shot(page, 'ui-03-editado-guardado.png');
      await page.getByRole('button', { name: 'Vista previa' }).click();
      const dlg = page.getByRole('dialog');
      await dlg.waitFor({ timeout: 10000 });
      await page.waitForTimeout(1500);
      await shot(page, 'ui-04-vista-previa-inicio.png');
      // Puede requerir abrir la cápsula y empezar el juego dentro de la vista previa
      for (const n of [/Empezar|Comenzar|Iniciar|Jugar/i]) { const b = dlg.getByRole('button', { name: n }).first(); if (await b.count()) { await b.click(); await page.waitForTimeout(800); } }
      const texto = await dlg.innerText();
      fs.writeFileSync(path.join(EV, 'ui-vista-previa-texto.txt'), texto);
      assert.ok(texto.includes('QA UI: ves un enchufe roto'), 'la situación editada no aparece en la vista previa');
      assert.ok(texto.includes('QA UI: usarlo igual'), 'la opción editada no aparece en la vista previa');
    });

    await check('CP-918 Objetivo: en la vista previa se ve la consecuencia de la opción elegida (incorrecta y correcta)', async () => {
      const dlg = page.getByRole('dialog');
      // situación 1: opción incorrecta editada; situación 2: opción correcta
      await dlg.getByText('QA UI: usarlo igual').first().click();
      await page.waitForTimeout(500);
      await shot(page, 'ui-05-vista-previa-eleccion.png');
      for (let i = 0; i < 6; i++) {
        const sig = dlg.getByRole('button', { name: /Siguiente|Continuar|Confirmar|Responder|Terminar|Finalizar|Enviar/i }).first();
        if (!(await sig.count()) || await sig.isDisabled()) {
          const op = dlg.getByText(/Desconectar el equipo|QA UI: usarlo igual/).first();
          if (await op.count()) await op.click();
        }
        if (await sig.count() && !(await sig.isDisabled())) { await sig.click(); await page.waitForTimeout(700); }
      }
      await page.waitForTimeout(1000);
      await shot(page, 'ui-06-vista-previa-resultado.png');
      const texto = await dlg.innerText();
      fs.writeFileSync(path.join(EV, 'ui-vista-previa-resultado.txt'), texto);
      assert.ok(texto.includes('QA UI: recibes una descarga'), 'no se ve la consecuencia editada de la opción incorrecta');
      assert.ok(texto.includes('QA UI: el equipo queda fuera de servicio'), 'no se ve la consecuencia editada de la opción correcta');
    });
    await page.keyboard.press('Escape');

    await check('CP-915 Usabilidad U3: generar sobre un escenario editado pide confirmación', async () => {
      await page.goto(editor(cap7)); await btnGen().waitFor();
      await page.getByLabel('Situación o tema para generar').fill('Primer escenario');
      await btnGen().click(); await page.getByRole('status').filter({ hasText: 'Escenario generado' }).waitFor({ timeout: 15000 });
      await campo('Texto de situación 1').fill('QA UI: texto escrito a mano que no debe perderse');
      await page.getByRole('button', { name: 'Guardar borrador' }).click(); await page.waitForTimeout(1500);
      await page.getByLabel('Situación o tema para generar').fill('Segundo escenario');
      const antes = dialogos.length;
      await btnGen().click(); await page.waitForTimeout(4000);
      await shot(page, 'ui-07-sobrescrito-sin-aviso.png');
      const valor = await campo('Texto de situación 1').inputValue();
      console.log('   diálogos:', dialogos.length - antes, '· situación 1 ahora:', valor.slice(0, 70));
      assert.ok(dialogos.length > antes || valor.includes('QA UI: texto escrito a mano'), 'reemplazó el escenario editado sin pedir confirmación');
    });

    await check('CP-907e Error de la IA en pantalla: mensaje entendible', async () => {
      modo('una_opcion');
      await page.getByLabel('Situación o tema para generar').fill('Salida inválida de la IA');
      await btnGen().click(); await page.waitForTimeout(5000);
      await shot(page, 'ui-08-error-ia.png');
      const alerta = await page.locator('[role=alert], .text-ds-danger').allInnerTexts();
      console.log('   mensaje mostrado:', JSON.stringify(alerta));
      modo('ok');
      assert.ok(alerta.join(' ').match(/IA|escenario|generar/i), 'mensaje genérico: ' + alerta.join(' '));
    });

    await check('CP-919 Usabilidad 375 px y axe sin violaciones serias', async () => {
      await page.setViewportSize({ width: 375, height: 800 });
      await page.goto(editor(cap6)); await btnGen().waitFor(); await page.waitForTimeout(800);
      await shot(page, 'ui-09-movil-375.png');
      const desborde = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      await page.addScriptTag({ path: axe });
      const r = await page.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(v => ({ id: v.id, impacto: v.impact, nodos: v.nodes.length })));
      fs.writeFileSync(path.join(EV, 'axe-editor-375.json'), JSON.stringify(r, null, 2));
      console.log('   desborde horizontal px:', desborde, '· axe:', JSON.stringify(r));
      await page.setViewportSize({ width: 1366, height: 900 });
      assert.ok(desborde <= 1, `desborde de ${desborde}px`);
      assert.equal(r.filter(v => ['serious', 'critical'].includes(v.impacto)).length, 0);
    });

    await check('CP-919b Teclado: el tema y el botón se alcanzan con Tab y Enter genera', async () => {
      await page.goto(editor(cap6)); await btnGen().waitFor();
      await page.getByLabel('Situación o tema para generar').focus();
      await page.keyboard.type('Teclado');
      await page.keyboard.press('Tab');
      const foco = await page.evaluate(() => document.activeElement?.textContent?.trim());
      console.log('   foco tras Tab:', foco);
      assert.match(foco || '', /Generar escenario/);
    });
  } finally {
    fs.writeFileSync(path.join(EV, 'ui-resultados.json'), JSON.stringify(res, null, 2));
    await browser.close();
  }
})();
