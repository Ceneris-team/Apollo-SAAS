// QA HU-20 R2 · comprueba con el CSS compilado (build :4173) cuánto miden max-w-sm/md y los anchos explícitos de DEF-19.
// Uso: PLAYWRIGHT_PATH=<node_modules/playwright> node qa/apollo/scripts/verificar_hu20_r2_max_w.mjs <salida.png>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const b = await chromium.launch({ channel: 'msedge' });
const p = await (await b.newContext({ viewport: { width: 1280, height: 520 } })).newPage();
await p.goto('http://localhost:4173/login');
const r = await p.evaluate(() => {
  const texto = 'Ocurrió un error inesperado. Recarga la página o vuelve al inicio.';
  const filas = ['max-w-md', 'max-w-sm', 'max-w-[24rem]', 'max-w-[28rem]'].map((c) => {
    const d = document.createElement('div');
    d.className = `${c} space-y-4 text-center`;
    d.style.cssText = 'background:#fee2e2;margin:8px 16px;font:14px sans-serif;border:1px solid #b91c1c';
    d.textContent = `${c}: ${texto}`;
    document.body.prepend(d);
    return { clase: c, ancho: Math.round(d.getBoundingClientRect().width), maxWidth: getComputedStyle(d).maxWidth };
  });
  return filas.reverse();
});
await p.screenshot({ path: process.argv[2], clip: { x: 0, y: 0, width: 1280, height: 520 } });
console.log(JSON.stringify(r));
await b.close();
