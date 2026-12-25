// QA HU-20 R7 · CP-825 (DEF-160) y usabilidad del giro: vertical, giro, salir, volver a vertical y apertura directa en horizontal.
import { chromium, webkit, devices, login, curso, medir, cargada, check, guardar, join, out } from './lib.mjs';
const movil = (w, h) => ({ viewport: { width: w, height: h }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
const ip = devices['iPhone 15'];
const casos = [['webkit', 'iphone15', ip, devices['iPhone 15 landscape']], ['edge', 'edge-375x812', movil(375, 812), movil(812, 375)], ['edge', 'edge-430x932', movil(430, 932), movil(932, 430)]];
const nav = { edge: await chromium.launch({ channel: 'msedge' }), webkit: await webkit.launch() };
const txt = (m) => (m ? `${m.w} × ${m.h} px · ${m.entera && m.encima ? 'entera y visible' : 'tapada o cortada'} · completa="${m.completa}"` : 'sin diapositiva');
await Promise.all(casos.map(async ([n, modelo, v, h]) => {
  const foto = async (p, s) => { const f = `EV-CP-825-R7-${modelo}-${s}.png`; await p.screenshot({ path: join(out, f) }); return f; };
  try {
    const c = await nav[n].newContext({ ...v, locale: 'es-PE' }), p = await c.newPage(); await login(p, 'hu20.trab.a'); await curso(p); await cargada(p);
    const ver = await medir(p); check('CP-825', `${modelo} · vertical (control)`, 'entera y visible', txt(ver), ver.entera && ver.encima, await foto(p, '1-vertical'));
    await p.setViewportSize(h.viewport); await p.waitForTimeout(1500); const gir = await medir(p);
    check('CP-825', `${modelo} · al girar a horizontal`, `entera, visible y más ancha que en vertical (${ver.w} px)`, txt(gir), !!gir && gir.entera && gir.encima && gir.w > ver.w, await foto(p, '2-giro'));
    const sal = p.getByRole('button', { name: 'Salir de pantalla completa' }), hay = (await sal.count()) > 0;
    if (hay) { await sal.first().click(); await p.waitForTimeout(1200); const s = await medir(p); check('CP-825', `${modelo} · salir con el botón, aún horizontal`, 'vuelve al curso, entera y visible, sin reentrar sola', txt(s), !!s && s.completa === '' && s.entera && s.encima, await foto(p, '3-salir')); }
    await p.setViewportSize(v.viewport); await p.waitForTimeout(1500); const vv = await medir(p);
    check('CP-825', `${modelo} · volver a vertical`, 'igual que al inicio, dentro del curso', txt(vv), !!vv && vv.completa === '' && vv.w === ver.w, await foto(p, '4-vuelta'));
    await p.setViewportSize(h.viewport); await p.waitForTimeout(1200); const g2 = await medir(p); check('CP-825', `${modelo} · segundo giro`, 'vuelve a ocupar la pantalla', txt(g2), !!g2 && g2.completa !== '' && g2.entera);
    await c.close();
    const c2 = await nav[n].newContext({ ...h, locale: 'es-PE' }), q = await c2.newPage(); await login(q, 'hu20.trab.a'); await curso(q); await cargada(q);
    const d = await medir(q); check('CP-825', `${modelo} · abrir el módulo ya en horizontal`, `entera, visible y más ancha que en vertical (${ver.w} px)`, txt(d), !!d && d.entera && d.encima && d.w > ver.w, await foto(q, '5-abrir-horizontal')); await c2.close();
  } catch (e) { check('CP-825', `${modelo} · ERROR del script`, '-', e.message.slice(0, 250), false); }
}));
{ const c = await nav.edge.newContext({ viewport: { width: 812, height: 375 }, locale: 'es-PE' }), p = await c.newPage(); await login(p, 'hu20.trab.a'); await curso(p); await cargada(p); const m = await medir(p); const f = 'EV-CP-825-R7-pc-ventana-baja.png'; await p.screenshot({ path: join(out, f) }); check('CP-825', 'PC con ventana baja 812 × 375 (ratón)', 'entera y visible dentro del curso', txt(m), !!m && m.entera && m.encima, f); }
await nav.edge.close(); await nav.webkit.close(); guardar('cp825.json');
