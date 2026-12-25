// QA HU-20 R7 · iPhone 15 horizontal: posición de la diapositiva tras «Salir de pantalla completa» (3 repeticiones, dos formas de entrar).
import { webkit, devices, login, curso, medir, cargada, out, join } from './lib.mjs'; import { writeFileSync } from 'node:fs';
const b = await webkit.launch(), L = devices['iPhone 15 landscape'], V = devices['iPhone 15'], F = [];
await Promise.all([0, 1, 2].flatMap((i) => ['giro', 'directo'].map(async (m) => {
  const c = await b.newContext({ ...(m === 'giro' ? V : L), locale: 'es-PE' }), p = await c.newPage(); await login(p, 'hu20.trab.a'); await curso(p); await cargada(p);
  if (m === 'giro') { await p.setViewportSize(L.viewport); await p.waitForTimeout(1500); }
  await p.getByRole('button', { name: 'Salir de pantalla completa' }).first().click(); await p.waitForTimeout(2500);
  const r = { m, i, ...(await medir(p)), cuerpo: await p.evaluate(() => { const v = document.querySelector('.visor-diapositivas').getBoundingClientRect(), k = document.querySelector('[data-modal-cuerpo]')?.getBoundingClientRect(), f = document.querySelector('[data-modal-pie]')?.getBoundingClientRect(); return { visor: [v.top, v.bottom].map(Math.round), cuerpo: k && [k.top, k.bottom].map(Math.round), pie: f && [f.top, f.bottom].map(Math.round), sc: document.querySelector('[data-modal-cuerpo]')?.scrollTop }; }) };
  F.push(r); console.log(JSON.stringify(r)); await c.close();
}))); writeFileSync(join(out, 'cp825-salir-iphone.json'), JSON.stringify(F, null, 2)); await b.close();
