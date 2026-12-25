// QA HU-20 R7 · utilidades comunes. Se ejecuta desde la carpeta que contiene .env.qa.ui.
import { readFileSync, writeFileSync } from 'node:fs'; import { createRequire } from 'node:module'; import { join } from 'node:path';
export const { chromium, webkit, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH);
const env = readFileSync('.env.qa.ui', 'utf8'); export const PASS = env.match(/^QA_UI_PASSWORD="?([^"\r\n]*)/m)[1];
export const web = process.env.QA_WEB ?? 'http://localhost:4173', api = 'http://127.0.0.1:3120/api', out = process.argv[2];
export const id = (n) => `20200000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export async function login(p, u, s = 'qa-hu20-a') {
  await p.goto(web + '/login'); await p.locator('#subdominio').fill(s); await p.getByLabel('Usuario', { exact: true }).fill(u);
  await p.getByLabel('Contraseña', { exact: true }).fill(PASS); await p.getByRole('button', { name: /ingresar|iniciar/i }).click();
  await p.waitForURL((x) => !x.pathname.startsWith('/login'), { timeout: 30000 });
}
export async function curso(p) {
  await p.goto(web + '/trabajador/capacitaciones'); await p.getByText('HU20 R2 Publicada · mi puesto').first().waitFor();
  const a = /^(empezar|continuar)/i, m = /abrir módulo/i;
  await p.getByRole('button', { name: a }).or(p.getByRole('link', { name: a })).first().click();
  await p.getByRole('button', { name: m }).or(p.getByRole('link', { name: m })).first().click();
}
export const medir = (p) => p.evaluate(() => {
  const img = [...document.querySelectorAll('img[alt^="Diapositiva "]')].find((x) => x.closest('div.absolute.overflow-hidden') && x.naturalWidth > 0);
  const v = document.querySelector('.visor-diapositivas'); if (!img) return null;
  const b = img.parentElement.getBoundingClientRect(), t = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
  return { w: Math.round(b.width), h: Math.round(b.height), x: Math.round(b.x), y: Math.round(b.y), entera: b.x >= -1 && b.y >= -1 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1,
    encima: img.parentElement.contains(t), completa: v?.dataset.completa ?? '', alt: img.alt, vista: [innerWidth, innerHeight], natural: img.naturalWidth, relacion: +(img.naturalWidth / (b.width * devicePixelRatio)).toFixed(2), tactil: matchMedia('(pointer: coarse)').matches };
});
export async function cargada(p) { await p.waitForFunction(() => [...document.querySelectorAll('img[alt^="Diapositiva "]')].some((x) => x.closest('div.absolute.overflow-hidden') && x.complete && x.naturalWidth > 0), null, { timeout: 25000 }); await p.waitForTimeout(1200); }
export const R = []; export function check(cp, caso, esperado, obtenido, ok, evidencia = '') { R.push({ cp, caso, esperado, obtenido, ok, evidencia }); console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${caso} → ${typeof obtenido === 'string' ? obtenido : JSON.stringify(obtenido)}`); }
export const guardar = (f) => writeFileSync(join(out, f), JSON.stringify(R, null, 2)); export { join };
