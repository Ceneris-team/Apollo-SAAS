// QA HU-20 R3 · CA1 con 4G simulado (CPU 4×): primera diapositiva desde «Abrir módulo» y por enlace directo sin caché (5 repeticiones).
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const salida = process.argv[2];
const PASS = readFileSync('.env.qa.ui', 'utf8').match(/^QA_UI_PASSWORD="?([^"\r\n]*)/m)[1];
const web = 'http://localhost:4173';
const id = (n) => `20200000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const REDES = { '4G lento (1,6 Mbps · 150 ms)': [150, 1.6e6 / 8, 750e3 / 8], 'Fast 4G (9 Mbps · 170 ms)': [170, 9e6 / 8, 1.5e6 / 8] };
const browser = await chromium.launch({ channel: 'msedge' });
const filas = [];
for (const [red, [latency, down, up]] of Object.entries(REDES)) {
  for (const entrada of ['desde la app (Abrir módulo)', 'enlace directo sin caché']) {
    const tiempos = [];
    for (let i = 0; i < 5; i++) {
      const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-PE' });
      const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
      await page.goto(`${web}/login`);
      await page.locator('#subdominio').fill('qa-hu20-a');
      await page.getByLabel('Usuario', { exact: true }).fill('hu20.trab.a');
      await page.getByLabel('Contraseña', { exact: true }).fill(PASS);
      await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
      await page.waitForURL((u) => !u.pathname.startsWith('/login'));
      await cdp.send('Network.enable');
      const abrir = page.getByRole('button', { name: /abrir módulo/i }).or(page.getByRole('link', { name: /abrir módulo/i })).first();
      if (entrada.startsWith('desde')) {
        await page.goto(`${web}/trabajador/capacitaciones`);
        await page.getByText('HU20 R2 Publicada · mi puesto').first().waitFor();
        await page.getByRole('button', { name: /^(empezar|continuar)/i }).or(page.getByRole('link', { name: /^(empezar|continuar)/i })).first().click();
        await abrir.waitFor(); await page.waitForTimeout(1500);
      } else { await page.goto('about:blank'); await cdp.send('Network.clearBrowserCache'); }
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency, downloadThroughput: down, uploadThroughput: up });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      const t0 = Date.now();
      if (entrada.startsWith('desde')) await abrir.click();
      else await page.goto(`${web}/trabajador/capacitaciones/${id(651)}/capsulas/${id(671)}/diapositivas`, { waitUntil: 'commit' });
      const h = await page.waitForFunction(() => { const img = document.querySelector('img[alt="Diapositiva 1 de 12"]'); return img && img.complete && img.naturalWidth > 0 ? Date.now() : null; }, null, { timeout: 40000, polling: 50 }).catch(() => null);
      tiempos.push(h ? (await h.jsonValue()) - t0 : null);
      if (i === 0) await page.screenshot({ path: join(salida, `EV-CP-${entrada.startsWith('desde') ? 214 : 215}-R3-${red.startsWith('4G') ? 'lento' : 'fast4g'}.png`) });
      await ctx.close();
    }
    const s = [...tiempos].sort((a, b) => a - b), mediana = s[2];
    filas.push({ red, entrada, tiempos, mediana, ok: tiempos.every(Boolean) && mediana < 3000 });
    console.log(`${filas.at(-1).ok ? 'OK  ' : 'FAIL'} ${red} · ${entrada} → mediana ${mediana} ms · ${tiempos.join(' / ')}`);
  }
}
await browser.close();
writeFileSync(join(salida, 'hu20-r3-ca1.json'), JSON.stringify({ fecha: new Date().toISOString(), filas }, null, 2));
