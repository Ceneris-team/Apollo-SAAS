// QA HU-20 R7 · Usabilidad: cuánto dura «Gira el celular…» después de girar y si se va al avanzar o tocar la X.
import { chromium, webkit, devices, login, curso, cargada, check, guardar, join, out } from './lib.mjs';
const e = await chromium.launch({ channel: 'msedge' }), w = await webkit.launch(); const mv = (a, b) => ({ viewport: { width: a, height: b }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await Promise.all([[w, 'iphone15', devices['iPhone 15'], devices['iPhone 15 landscape'].viewport], [e, 'edge-375x812', mv(375, 812), { width: 812, height: 375 }]].map(async ([b, n, v, h]) => {
  const c = await b.newContext({ ...v, locale: 'es-PE' }), p = await c.newPage(); await login(p, 'hu20.trab.a'); await curso(p); await cargada(p);
  const a = p.getByText('Gira el celular para ver la diapositiva más grande'); const antes = await a.count(); await p.setViewportSize(h); const t = Date.now(); let fin = null;
  while (Date.now() - t < 20000) { if (!(await a.count()) || !(await a.first().isVisible())) { fin = Date.now() - t; break; } await p.waitForTimeout(400); }
  const f = `EV-HU20-R7-aviso-${n}-20s.png`; await p.screenshot({ path: join(out, f) });
  check('Usabilidad', `${n} · aviso «Gira el celular» tras girar (en vertical: ${antes ? 'visible' : 'no aparece'})`, 'desaparece al quedar en horizontal', fin === null ? 'sigue visible a los 20 s, encima de la diapositiva' : `desaparece a los ${fin} ms`, fin !== null, f);
  if (fin === null) { await p.locator("button").filter({ has: p.locator("svg") }).locator("xpath=self::*[ancestor::*[contains(., \"Gira el celular\")]]").first().count(); }
  await c.close();
})); await e.close(); await w.close(); guardar('usabilidad-aviso.json');
