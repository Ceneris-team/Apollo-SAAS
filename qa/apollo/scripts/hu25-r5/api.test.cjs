// QA HU-25 (APO-120) R5 · API real compilada de dev (3325), S3 local e IA simulada. Antes: preparar.cjs mig, preparar.cjs y arrancar.cjs.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const LOCAL = __dirname;
const BASE = 'http://127.0.0.1:3325/api';
const PASS = require('../base/hu25_r5.json').clave;
const id = (n) => `25250000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const C = id(201);
const psql = (sql) =>
  cp.execFileSync('docker', ['exec', '-i', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apollo_qa_hu25_r5_k0', '-v', 'ON_ERROR_STOP=1', '-At'], { input: sql, encoding: 'utf8' }).trim();
const modo = (m) => fs.writeFileSync(path.join(LOCAL, 'modo-0.txt'), m);
const peticiones = () => {
  const f = path.join(LOCAL, 'peticiones-0.jsonl');
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
};

const cookies = {};
async function sesion(u, sub = 'qa-hu25-a') {
  const r = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost:5525' },
    body: JSON.stringify({ usuario: `hu25.${u}`, password: PASS, subdominio: sub }),
  });
  assert.strictEqual(r.status, 200, `login ${u}: ${r.status} ${await r.clone().text()}`);
  cookies[u] = r.headers.getSetCookie().map((c) => c.split(';')[0]).filter((c) => !c.endsWith('=')).join('; ');
}
async function api(u, metodo, ruta, cuerpo, curso = C) {
  const r = await fetch(`${BASE}/capacitaciones/${curso}/preguntas${ruta}`, {
    method: metodo,
    headers: { 'content-type': 'application/json', origin: 'http://localhost:5525', ...(u ? { cookie: cookies[u] } : {}) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const t = await r.text();
  let j = null;
  try { j = JSON.parse(t); } catch {}
  return { s: r.status, j, t };
}
const version = (curso = C) => Number(psql(`select version_preguntas from capacitaciones where id='${curso}'`));
const filas = () =>
  Object.fromEntries(
    psql(`select id, md5(row(capsula_id,tipo,origen,enunciado,opciones,explicacion,segundo,fuente,regeneraciones,editada_por_humano,revisada)::text) from preguntas where capacitacion_id='${C}'`)
      .split('\n').map((l) => l.split('|')),
  );
const cambiadas = (a, b) => Object.keys(a).filter((k) => a[k] !== b[k]);
const creditos = () => Number(psql(`select coalesce(sum(creditos),0) from movimientos_creditos_ia where empresa_id='${id(1)}' and operacion='GENERAR_PREGUNTAS' and referencia not like 'devolucion:%'`)) ;
const saldoNeto = () => psql(`select coalesce(sum(case when referencia like 'devolucion:%' then -abs(creditos) else creditos end),0) from movimientos_creditos_ia where empresa_id='${id(1)}'`);
const restaurar = () => psql('begin; delete from preguntas; insert into preguntas select * from qa_snap_preguntas; commit;');
const cuerpo = (q, extra = {}) => ({
  tipo: 'OPCION_UNICA', enunciado: q, explicacion: 'Explicación editada por QA.',
  opciones: [{ texto: 'Sí', correcta: true }, { texto: 'No', correcta: false }],
  version: version(), ...extra,
});
const fuente = (qid) => api('sup1', 'GET', `/${id(qid)}/fuente`);

test.before(async () => {
  psql('create table if not exists qa_snap_preguntas as select * from preguntas;');
  restaurar();
  modo('ok');
  for (const u of ['sup1', 'sup2', 'admin', 'trab']) await sesion(u);
  await sesion('adminb', 'qa-hu25-b');
});
test.afterEach(() => { modo('ok'); restaurar(); });

test('CP-879 CA1 video: la fuente trae tramo, segmentos y el origen resaltado', async () => {
  const r = await fuente(601);
  assert.strictEqual(r.s, 200, r.t);
  assert.strictEqual(r.j.tipo, 'VIDEO');
  assert.deepStrictEqual(r.j.video.segmentos.filter((s) => s.resaltado).map((s) => s.inicioSeg), [10]);
});
test('CP-880 CA1 diapositiva: número, total y URL firmada de la página correcta', async () => {
  const r = await fuente(603);
  assert.strictEqual(r.s, 200, r.t);
  assert.strictEqual(r.j.diapositiva.numero, 2);
  assert.strictEqual(r.j.diapositiva.totalPaginas, 5);
  assert.match(r.j.diapositiva.url, new RegExp(`${id(303)}/qa/2-1280\\.webp`));
  assert.strictEqual((await fetch(r.j.diapositiva.url)).status, 200);
});
test('CP-881 CA1 preguntas anteriores a HU-25: la de diapositivas muestra su rango; la de video, que no guardó cuál era, no afirma ninguno', async () => {
  const v = await fuente(608);
  const d = await fuente(604);
  assert.strictEqual(v.j.tipo, 'IA_SIN_FUENTE', v.t);
  assert.strictEqual(d.j.tipo, 'DIAPOSITIVA', d.t);
  assert.strictEqual(d.j.aproximada, true);
});
test('CP-882 CA1: el minuto mostrado pertenece al tramo del que salió la pregunta', async () => {
  const r = await fuente(601);
  const [m, s] = r.j.etiqueta.replace('Minuto ', '').split(':').map(Number);
  const seg = m * 60 + s;
  assert.ok(seg >= 10 && seg <= 20, `origen 0:10–0:20, se muestra «${r.j.etiqueta}»`);
});
test('CP-883a CA1: tras mover una pregunta de video a otra cápsula la fuente sigue siendo coherente', async () => {
  const p = await api('sup1', 'PUT', `/${id(601)}`, cuerpo('Movida a anclaje', { capsulaId: id(502), segundo: 90 }));
  assert.strictEqual(p.s, 200, p.t);
  const r = await fuente(601);
  const resaltados = r.j.video.segmentos.filter((s) => s.resaltado).length;
  assert.ok(r.j.capsula.id === id(501) && resaltados > 0,
    `etiqueta «${r.j.etiqueta}», cápsula «${r.j.capsula?.titulo}», tramo ${r.j.video.inicioSeg}-${r.j.video.finSeg}, segmentos resaltados ${resaltados}`);
});
test('CP-883b CA1: tras mover una pregunta de diapositiva a otra cápsula muestra la diapositiva de origen', async () => {
  const p = await api('sup1', 'PUT', `/${id(603)}`, cuerpo('Movida a manual de anclajes', { capsulaId: id(504), segundo: null }));
  assert.strictEqual(p.s, 200, p.t);
  const r = await fuente(603);
  assert.match(r.j.diapositiva.url, new RegExp(id(303)),
    `la fuente es la diapositiva 2 de «Manual arnés»; devuelve «${r.j.capsula?.titulo}» y la imagen del material ${r.j.diapositiva.url.match(/render\/[^/]{36}/)?.[0].slice(-3)}`);
});
test('CP-885 CA2 editar cambia solo esa pregunta y conserva la fuente', async () => {
  const a = filas();
  const r = await api('sup1', 'PUT', `/${id(603)}`, cuerpo('Editada solo esta', { capsulaId: id(503), segundo: null }));
  assert.strictEqual(r.s, 200, r.t);
  assert.deepStrictEqual(cambiadas(a, filas()), [id(603)]);
  const q = r.j.preguntas.find((x) => x.id === id(603));
  assert.strictEqual(q.editadaPorHumano, true);
  assert.strictEqual(q.fuente.numero, 2);
});
test('CP-886 CA2 eliminar quita solo esa pregunta y renumera', async () => {
  const a = filas();
  const r = await api('sup1', 'DELETE', `/${id(602)}?version=${version()}`);
  assert.strictEqual(r.s, 200, r.t);
  const b = filas();
  assert.deepStrictEqual(cambiadas(a, b), [id(602)]);
  assert.deepStrictEqual(r.j.preguntas.map((x) => x.orden), r.j.preguntas.map((_, i) => i + 1));
});
test('CP-887a CA2 regenerar (video) cambia solo esa pregunta, en su sitio, y cobra una vez', async () => {
  const a = filas(), c = creditos();
  const antes = (await api('sup1', 'GET', '')).j.preguntas.find((x) => x.id === id(601));
  const r = await api('sup1', 'POST', `/${id(601)}/regenerar`, { version: version(), instruccion: 'hazla mas dificil QA' });
  assert.ok(r.s < 300, r.t);
  assert.deepStrictEqual(cambiadas(a, filas()), [id(601)]);
  const q = r.j.preguntas.find((x) => x.id === id(601));
  assert.match(q.enunciado, /^Regenerada/);
  assert.deepStrictEqual([q.orden, q.capsulaId, q.segundo, q.regeneraciones, q.revisada], [antes.orden, antes.capsulaId, antes.segundo, 1, false]);
  assert.ok(creditos() > c, 'no descontó créditos');
  const prompt = peticiones().at(-1).body;
  assert.ok(prompt.includes('segundo 10 a 20') && prompt.includes('hazla mas dificil QA'), 'el pedido a la IA no lleva el tramo o la instrucción');
});
test('CP-887b CA2 regenerar (diapositiva) usa el texto de la página de origen', async () => {
  const r = await api('sup1', 'POST', `/${id(603)}/regenerar`, { version: version() });
  assert.ok(r.s < 300, r.t);
  const prompt = peticiones().at(-1).body;
  assert.ok(prompt.includes('ARNES página 2') && !prompt.includes('ARNES página 3'));
});
test('CP-887c regenerar una pregunta de verdadero/falso conserva su tipo', async () => {
  const p = await api('sup1', 'PUT', `/${id(603)}`, { tipo: 'VERDADERO_FALSO', enunciado: 'Las hebillas se revisan.', esVerdadera: true, explicacion: 'x', capsulaId: id(503), segundo: null, version: version() });
  assert.strictEqual(p.s, 200, p.t);
  const r = await api('sup1', 'POST', `/${id(603)}/regenerar`, { version: version() });
  assert.ok(r.s < 300, r.t);
  assert.strictEqual(r.j.preguntas.find((x) => x.id === id(603)).tipo, 'VERDADERO_FALSO');
});
for (const m of ['invalido', 'error']) {
  test(`CP-888 ${m === 'invalido' ? 'a' : 'b'} si la IA ${m === 'invalido' ? 'responde basura' : 'falla'}: 502, sin cambios y sin cobro`, async () => {
    const a = filas(), s = saldoNeto();
    modo(m);
    const r = await api('sup1', 'POST', `/${id(601)}/regenerar`, { version: version() });
    assert.strictEqual(r.s, 502, `${r.s} ${r.t}`);
    assert.deepStrictEqual(cambiadas(a, filas()), []);
    assert.strictEqual(saldoNeto(), s, 'créditos no devueltos');
  });
}
test('CP-888c si el banco cambia mientras la IA responde: 409 y los créditos se devuelven', async () => {
  const s = Number(saldoNeto());
  modo('lento');
  const lento = api('sup1', 'POST', `/${id(601)}/regenerar`, { version: version() });
  await new Promise((r) => setTimeout(r, 2000));
  const otra = await api('sup1', 'PUT', `/${id(605)}`, cuerpo('Cambio en otra pestaña'));
  assert.strictEqual(otra.s, 200, otra.t);
  const r = await lento;
  assert.strictEqual(r.s, 409, `${r.s} ${r.t}`);
  assert.strictEqual(Number(saldoNeto()), s, `la pregunta no cambió pero quedaron ${Number(saldoNeto()) - s} créditos cobrados`);
});
test('CP-890 validaciones: versión vieja, instrucción larga, pregunta manual, sin versión', async () => {
  const c = creditos(), a = filas(), v = version();
  const casos = [
    ['regenerar versión vieja', await api('sup1', 'POST', `/${id(601)}/regenerar`, { version: v + 7 }), 409],
    ['editar versión vieja', await api('sup1', 'PUT', `/${id(601)}`, cuerpo('x', { version: v + 7, capsulaId: id(501), segundo: 48 })), 409],
    ['eliminar versión vieja', await api('sup1', 'DELETE', `/${id(601)}?version=${v + 7}`), 409],
    ['instrucción de 301', await api('sup1', 'POST', `/${id(601)}/regenerar`, { version: v, instruccion: 'a'.repeat(301) }), 400],
    ['regenerar manual', await api('sup1', 'POST', `/${id(605)}/regenerar`, { version: v }), 400],
    ['regenerar sin versión', await api('sup1', 'POST', `/${id(601)}/regenerar`, {}), 400],
    ['revisar sin booleano', await api('sup1', 'PATCH', `/${id(601)}/revisar`, { revisada: 'si' }), 400],
    ['fuente id inexistente', await api('sup1', 'GET', `/${id(999)}/fuente`), 404],
  ];
  assert.deepStrictEqual(casos.map(([n, r]) => [n, r.s]), casos.map(([n, , e]) => [n, e]));
  assert.strictEqual(creditos(), c);
  assert.deepStrictEqual(cambiadas(a, filas()), []);
});
test('CP-891 aislamiento y roles: otra empresa, otro supervisor, trabajador y sin sesión', async () => {
  const a = filas();
  const obtenido = [];
  for (const u of ['adminb', 'sup2', 'trab', null]) {
    for (const [m, ruta, b] of [['GET', `/${id(601)}/fuente`], ['POST', `/${id(601)}/regenerar`, { version: version() }], ['PATCH', `/${id(601)}/revisar`, { revisada: true }], ['DELETE', `/${id(601)}?version=${version()}`]]) {
      const r = await api(u, m, ruta, b);
      obtenido.push(`${u} ${m} ${r.s}`);
      assert.ok([401, 403, 404].includes(r.s), `${u} ${m} ${ruta}: ${r.s} ${r.t}`);
    }
  }
  const cruzado = await api('sup1', 'GET', `/${id(641)}/fuente`);
  assert.strictEqual(cruzado.s, 404, 'pregunta de la empresa B pedida por el curso propio');
  console.log(obtenido.join(' | '));
  assert.deepStrictEqual(cambiadas(a, filas()), []);
  assert.strictEqual((await api('admin', 'GET', `/${id(601)}/fuente`)).s, 200);
});
test('CP-892a en revisión o publicada no se puede editar, eliminar ni regenerar', async () => {
  for (const [curso, q] of [[id(203), id(621)], [id(206), id(661)]]) {
    const v = version(curso);
    for (const [m, ruta, b] of [['POST', `/${q}/regenerar`, { version: v }], ['DELETE', `/${q}?version=${v}`]]) {
      const r = await api('sup1', m, ruta, b, curso);
      assert.ok([403, 409].includes(r.s), `${m} ${r.s} ${r.t}`);
    }
  }
});
test('CP-892b en modo lectura no se puede cambiar «Revisada»', async () => {
  const r = await api('sup1', 'PATCH', `/${id(661)}/revisar`, { revisada: true }, id(206));
  assert.ok([403, 409].includes(r.s), `capacitación publicada: responde ${r.s} y guarda el cambio`);
});
test('CP-892c al editar el contenido, la pregunta deja de figurar como «Revisada»', async () => {
  await api('sup1', 'PATCH', `/${id(603)}/revisar`, { revisada: true });
  const r = await api('sup1', 'PUT', `/${id(603)}`, cuerpo('Contenido nuevo sin revisar', { capsulaId: id(503), segundo: null }));
  assert.strictEqual(r.j.preguntas.find((x) => x.id === id(603)).revisada, false, 'sigue marcada como revisada tras cambiar enunciado y respuesta');
});
const enLista = async (qid) => (await api('sup1', 'GET', '')).j.preguntas.find((x) => x.id === id(qid));
test('CP-884a CA1 (DEF-171): el detalle de una pregunta de IA sin fuente no dice MANUAL', async () => {
  const r = await fuente(606);
  assert.strictEqual(r.s, 200, r.t);
  console.log('detalle 606:', r.t);
  assert.notStrictEqual(r.j.tipo, 'MANUAL', `origen IA, responde tipo ${r.j.tipo} («${r.j.etiqueta}»)`);
  assert.strictEqual(r.j.tipo, 'IA_SIN_FUENTE');
});
test('CP-884b CA1 (DEF-171): la lista da el mismo tipo que el detalle', async () => {
  const q = await enLista(606);
  assert.deepStrictEqual([q.origen, q.fuente.tipo, q.fuente.etiqueta], ['IA', 'IA_SIN_FUENTE', 'Sin fuente registrada']);
});
test('CP-1033 CA2: regenerar una pregunta de IA sin fuente se rechaza, sin cobrar ni llamar a la IA', async () => {
  const a = filas(), s = saldoNeto(), movs = psql('select count(*) from movimientos_creditos_ia'), n = peticiones().length;
  const r = await api('sup1', 'POST', `/${id(606)}/regenerar`, { version: version() });
  console.log('respuesta:', r.s, r.t);
  assert.strictEqual(r.s, 400);
  assert.match(r.j.message, /no tiene una fuente/);
  assert.deepStrictEqual(cambiadas(a, filas()), []);
  assert.deepStrictEqual([saldoNeto(), psql('select count(*) from movimientos_creditos_ia'), peticiones().length], [s, movs, n]);
});
test('CP-1034 CA1: una pregunta escrita a mano sigue como MANUAL en lista y detalle', async () => {
  const r = await fuente(605), q = await enLista(605);
  assert.deepStrictEqual([r.j.tipo, r.j.etiqueta, q.fuente.tipo, q.origen], ['MANUAL', 'Escrita a mano', 'MANUAL', 'MANUAL']);
});
test('CP-1036a CA1: editar una pregunta de IA sin fuente no le inventa una', async () => {
  const p = await api('sup1', 'PUT', `/${id(606)}`, cuerpo('Editada sin mover', { capsulaId: null, segundo: null }));
  assert.strictEqual(p.s, 200, p.t);
  assert.strictEqual((await fuente(606)).j.tipo, 'IA_SIN_FUENTE');
});
for (const [n, capsulaId, segundo, q] of [['b', id(502), 70, 'un video'], ['c', id(504), null, 'unas diapositivas']])
  test(`CP-1036${n} CA1: ubicar una pregunta de IA sin fuente en ${q} no la muestra como salida de ahí`, async () => {
    const p = await api('sup1', 'PUT', `/${id(606)}`, cuerpo('Ubicada por el supervisor', { capsulaId, segundo }));
    assert.strictEqual(p.s, 200, p.t);
    const r = await fuente(606);
    console.log('detalle tras ubicarla:', JSON.stringify({ tipo: r.j.tipo, etiqueta: r.j.etiqueta, aproximada: r.j.aproximada, capsula: r.j.capsula?.titulo }));
    assert.strictEqual(r.j.tipo, 'IA_SIN_FUENTE', `no tiene origen registrado y ahora dice «${r.j.etiqueta}» de «${r.j.capsula?.titulo}»`);
  });

// ---- Ronda 4 · casos nuevos alrededor del arreglo c299fce3
const corto = (r) => JSON.stringify({ tipo: r.j.tipo, etiqueta: r.j.etiqueta, capsula: r.j.capsula?.titulo, material: (r.j.video?.materialId ?? r.j.diapositiva?.materialId)?.slice(-3) });
const mover = async (qid, capsulaId, segundo = null) => { const p = await api('sup1', 'PUT', `/${id(qid)}`, cuerpo('Movida por el supervisor', { capsulaId, segundo })); assert.strictEqual(p.s, 200, p.t); };
const guardada = (qid) => psql(`select coalesce(fuente::text,'null') from preguntas where id='${id(qid)}'`);
for (const [n, pasos, q] of [
  ['a', [[id(504)], [id(502), 70]], 'diapositivas y luego a un video'],
  ['b', [[id(502), 70], [id(504)]], 'un video y luego a diapositivas'],
  ['c', [[id(504)], [null]], 'diapositivas y luego a «Solo banco»'],
  ['d', [[id(502), 70], [null]], 'un video y luego a «Solo banco»'],
])
  test(`CP-1080${n} CA1 (DEF-229): mover dos veces una pregunta sin origen (${q}) no le inventa uno`, async () => {
    for (const [c, s] of pasos) await mover(606, c, s ?? null);
    const r = await fuente(606);
    console.log('fuente guardada:', guardada(606), '\n  detalle:', corto(r));
    const s = saldoNeto(), k = peticiones().length;
    const g = await api('sup1', 'POST', `/${id(606)}/regenerar`, { version: version() });
    console.log('  regenerar:', g.s, 'créditos:', Number(saldoNeto()) - Number(s), 'llamadas a la IA:', peticiones().length - k);
    assert.strictEqual(r.j.tipo, 'IA_SIN_FUENTE', `no tiene origen registrado y ahora dice «${r.j.etiqueta}» de «${r.j.capsula?.titulo}»`);
    assert.strictEqual(g.s, 400);
  });
test('CP-1080e control: mover dos veces una pregunta con origen conserva su origen', async () => {
  await mover(603, id(504)); await mover(603, null);
  const r = await fuente(603);
  assert.deepStrictEqual([r.j.tipo, r.j.diapositiva.materialId, r.j.diapositiva.numero], ['DIAPOSITIVA', id(303), 2]);
});
test('CP-1082a CA1: una pregunta de video antigua dice «sin fuente» en lista y detalle, y «Regenerar» se rechaza sin cobrar', async () => {
  const a = filas(), s = saldoNeto(), k = peticiones().length;
  const q = (await api('sup1', 'GET', '')).j.preguntas.find((x) => x.id === id(608)), r = await fuente(608);
  const g = await api('sup1', 'POST', `/${id(608)}/regenerar`, { version: version() });
  console.log('guardada:', guardada(608), '\n  regenerar:', g.s, g.j.message);
  assert.deepStrictEqual([q.fuente.tipo, r.j.tipo, g.s, saldoNeto(), peticiones().length], ['IA_SIN_FUENTE', 'IA_SIN_FUENTE', 400, s, k]);
  assert.deepStrictEqual(cambiadas(a, filas()), []);
});
test('CP-1082b CA1: una pregunta de video antigua sin cápsula, ubicada en otra y movida después, no pasa a decir que salió de esa', async () => {
  psql(`update preguntas set fuente='{"tipo":"VIDEO","inicioSeg":10,"finSeg":20}'::jsonb where id='${id(606)}'`);
  assert.strictEqual((await fuente(606)).j.tipo, 'IA_SIN_FUENTE');
  await mover(606, id(502), 70); await mover(606, id(504));
  const r = await fuente(606);
  console.log('fuente guardada:', guardada(606), '\n  detalle:', corto(r));
  assert.strictEqual(r.j.tipo, 'IA_SIN_FUENTE', `dice «${r.j.etiqueta}» del material ${r.j.video?.materialId?.slice(-3)}, donde solo se ubicó`);
});
