// QA HU-20 R7 · CP-215 (DEF-183): enlace directo sin caché en 4G lento, celular 375×812 ×2, CPU 4×. Args: <salida> <etiqueta> <curso> <capsula> [intentos]
import { chromium, login, id, web, out, join } from './lib.mjs'; import { writeFileSync } from 'node:fs';
const [, , , eti, cu, ca, n = '7'] = process.argv; const b = await chromium.launch({ channel: 'msedge' });
const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-PE' }), p = await ctx.newPage(), cdp = await ctx.newCDPSession(p);
await login(p, 'hu20.trab.a'); await cdp.send('Network.enable'); let t0 = 0, q = []; const m = {}, T = [], red = [];
cdp.on('Network.requestWillBeSent', (e) => { m[e.requestId] = { u: e.request.url, ini: Date.now() - t0 }; });
cdp.on('Network.loadingFinished', (e) => { const x = m[e.requestId]; if (x) q.push({ r: x.u.replace(web, '').split('?')[0].slice(-60), ini: x.ini, fin: Date.now() - t0, kb: +(e.encodedDataLength / 1024).toFixed(1) }); });
const red4g = (l, d, u) => cdp.send('Network.emulateNetworkConditions', { offline: false, latency: l, downloadThroughput: d, uploadThroughput: u });
for (let i = 0; i < +n; i++) {
  await red4g(0, -1, -1); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await p.goto('about:blank'); await cdp.send('Network.clearBrowserCache');
  await red4g(150, 2e5, 93750); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); q = []; t0 = Date.now();
  await p.goto(`${web}/trabajador/capacitaciones/${id(cu)}/capsulas/${id(ca)}/diapositivas`, { waitUntil: 'commit' });
  const h = await p.waitForFunction(() => { const i = document.querySelector('img[alt="Diapositiva 1 de 12"]'); return i && i.complete && i.naturalWidth > 0 ? Date.now() : null; }, null, { timeout: 20000 });
  T.push((await h.jsonValue()) - t0); if (i === 0) { red.push(...q); await p.screenshot({ path: join(out, `EV-CP-215-R7-${eti}.png`) }); }
}
const s = [...T].sort((a, c) => a - c), r = { etiqueta: eti, web, tiempos: T, mediana: s[s.length >> 1], min: s[0], max: s.at(-1), bajo3s: `${T.filter((x) => x < 3000).length}/${T.length}`, red };
console.log(eti, JSON.stringify({ ...r, red: undefined })); for (const x of red) console.log('  ', x.ini, x.fin, x.kb, x.r);
writeFileSync(join(out, `cp215-${eti}.json`), JSON.stringify(r, null, 2)); await b.close();
