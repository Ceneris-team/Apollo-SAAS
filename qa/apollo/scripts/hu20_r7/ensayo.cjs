// QA HU-20 R7 · ensayo de las correcciones sugeridas sobre una copia compilada (no toca el repo). Args: <dist>
const fs = require('fs'), p = require('path'), d = process.argv[2]; const una = (s, a, b) => { if (s.split(a).length !== 2) throw new Error('no único: ' + a.slice(0, 60)); return s.replace(a, () => b); };
let f = p.join(d, 'index.html'), s = fs.readFileSync(f, 'utf8');
const t1 = "for (const trozo of window.__apolloTrozos || []) adelantar(trozo, 'modulepreload')", t2 = "for (const hoja of window.__apolloHojas || []) adelantar(hoja, 'preload', 'style')";
s = una(una(s, t1, ''), t2, ''); s = una(s, "fetch(ruta, { credentials: 'include' })", "fetch(ruta, { credentials: 'include', priority: 'high' })");
s = s.replace(/(pedir\(`\/api\/mis-capacitaciones\/\$\{visor\[1\]\}\/capsulas`\)\s*\})/, (m) => m + '\n' + t1 + '\n' + t2); if (!s.includes(t1)) throw new Error('orden'); fs.writeFileSync(f, s);
f = p.join(d, 'assets/index-BkaUFINz.js'); s = fs.readFileSync(f, 'utf8'); fs.writeFileSync(f, una(s, 'async function $y(l,s={},r=!1){var g;', 'async function $y(l,s={},r=!1){var g;(s.method??"GET")!=="GET"&&Jl.clear();'));
f = p.join(d, 'assets/VisorDiapositivasPage-CbCKh-aB.js'); s = fs.readFileSync(f, 'utf8'); fs.writeFileSync(f, una(s, 'px-3 py-2.5 text-sm backdrop-blur",children:[a.jsx(Ge', 'px-3 py-2.5 text-sm backdrop-blur qa-solo-vertical",children:[a.jsx(Ge'));
f = p.join(d, 'assets/VisorDiapositivasPage-B8RZhK78.css'); fs.appendFileSync(f, '@media (orientation:landscape){.qa-solo-vertical{display:none}}'); console.log('listo');
