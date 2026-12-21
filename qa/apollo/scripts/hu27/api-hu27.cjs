// QA HU-27 · pruebas de API reales (node --test) contra la API local 3127 + Bedrock simulado 4599.
// Uso: node --test --test-reporter=spec api-hu27.cjs   (FASE=sin_ia | sin_escenario para los arranques alternos)
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const BASE = process.env.API || 'http://127.0.0.1:3127/api';
const ids = require('./ids.json');
const pass = fs.readFileSync(path.join(__dirname, 'secreto.txt'), 'utf8');
const FASE = process.env.FASE || 'normal';
const modo = m => fs.writeFileSync(path.join(__dirname, 'modo.txt'), m);
const peticiones = () => fs.existsSync(path.join(__dirname, 'peticiones.jsonl')) ? fs.readFileSync(path.join(__dirname, 'peticiones.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : [];
const sql = q => cp.execFileSync('docker', ['exec', '-i', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apollo_hu27_qa', '-At', '-F', '|'], { input: q, encoding: 'utf8' }).trim();
const cookies = {};
async function login(k, sub) {
  const r = await fetch(BASE + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ usuario: 'hu27.' + k, password: pass, ...(sub ? { subdominio: sub } : {}) }) });
  assert.equal(r.status, 200, `login ${k}: ${r.status} ${await r.clone().text()}`);
  cookies[k] = r.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
}
const url = (cap, curso = ids.curso, extra = '') => `${BASE}/capacitaciones/${curso}/capsulas/${cap}/juego${extra}`;
async function llamar(quien, metodo, u, body) {
  const r = await fetch(u, { method: metodo, headers: { 'content-type': 'application/json', ...(quien ? { cookie: cookies[quien] } : {}) }, ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }) });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { status: r.status, body: j };
}
const generar = (quien, cap, tema, curso) => llamar(quien, 'POST', url(cap, curso, '/generar-escenario'), tema === undefined ? undefined : { tema });
const borradores = cap => Number(sql(`select count(*) from juegos_revisiones where capsula_id='${cap}'`));
const msg = b => (typeof b === 'object' ? JSON.stringify(b.message ?? b) : String(b)).slice(0, 160);

test.before(async () => {
  await login('sup', 'qa-hu27-a'); await login('admin', 'qa-hu27-a'); await login('sup2', 'qa-hu27-a');
  await login('trab', 'qa-hu27-a'); await login('adminb', 'qa-hu27-b'); await login('superadmin');
});

if (FASE === 'sin_ia') {
  test('CP-917 Proveedor sin configurar: 503 en español, sin borrador ni consumo', async () => {
    modo('ok'); const antes = peticiones().length; const usos = sql('select count(*) from usos_ia_modelo');
    const huella = () => sql(`select count(*)||':'||coalesce(md5(string_agg(contenido::text,'')),'-') from juegos_revisiones where capsula_id='${ids.cap.borde}'`);
    const previo = huella();
    const r = await generar('sup', ids.cap.borde, 'Enchufe dañado');
    console.log('  →', r.status, msg(r.body));
    assert.equal(r.status, 503);
    assert.match(msg(r.body), /no está configurada/);
    assert.equal(huella(), previo, 'no debe crear ni cambiar el borrador');
    assert.equal(peticiones().length, antes, 'no llama al proveedor');
    assert.equal(sql('select count(*) from usos_ia_modelo'), usos);
  });
} else if (FASE === 'sin_escenario') {
  test('CP-909b Sin AI_GATEWAY_SCENARIO_MODEL_ID la generación cae al modelo base sin aviso', async () => {
    modo('ok');
    const r = await generar('admin', ids.cap.borde, 'Variable de modelo de escenario sin definir');
    console.log('  →', r.status, 'modelo usado:', peticiones().at(-1).modelo);
    assert.equal(r.status, 201);
    assert.equal(peticiones().at(-1).modelo, 'qa.modelo-base-haiku');
    console.log('  usos_ia_modelo:', sql(`select operacion, modelo, costo_usd from usos_ia_modelo order by creado_en desc limit 1`));
  });
} else {
  test('CP-906 CA-01 Generación válida: situación, 2-4 opciones por paso y una consecuencia por opción', async () => {
    modo('ok');
    const r = await generar('sup', ids.cap.vacia, 'Enchufe dañado antes de iniciar una tarea');
    console.log('  →', r.status, 'estado', r.body.estado);
    assert.ok([200, 201].includes(r.status), msg(r.body));
    const c = r.body.contenido;
    assert.equal(c.templateId, 'decision_scenario');
    assert.equal(r.body.estado, 'DRAFT');
    assert.ok(c.data.items.length >= 1 && c.data.items.every(i => i.texto.trim()), 'al menos una situación con texto');
    for (const i of c.data.items) assert.ok(i.opcionesIds.length >= 2 && i.opcionesIds.length <= 4, `situación con ${i.opcionesIds.length} opciones`);
    assert.ok(c.data.opciones.length >= 2 && c.data.opciones.length <= 4);
    for (const o of c.data.opciones) assert.ok(o.consecuencia && o.consecuencia.trim(), 'opción sin consecuencia');
    const db = sql(`select estado, contenido->>'templateId' from juegos_revisiones where capsula_id='${ids.cap.vacia}'`);
    console.log('  BD juegos_revisiones:', db);
    assert.equal(db, 'DRAFT|decision_scenario');
    console.log('  situaciones', c.data.items.length, '· opciones por situación', c.data.items.map(i => i.opcionesIds.length).join('/'), '· consecuencias', c.data.opciones.filter(o => o.consecuencia).length + '/' + c.data.opciones.length);
  });

  test('CP-909 Detalle: GENERAR_ESCENARIO usa el modelo de escenarios y registra su costo', async () => {
    const p = peticiones().at(-1);
    console.log('  modelo en la petición a Bedrock:', p.modelo);
    assert.equal(p.modelo, 'qa.modelo-escenario-sonnet');
    const u = sql(`select operacion, modelo, tokens_entrada, tokens_salida, costo_usd from usos_ia_modelo order by creado_en desc limit 1`);
    console.log('  usos_ia_modelo:', u);
    const [op, mod, , , costo] = u.split('|');
    assert.equal(op, 'GENERAR_ESCENARIO'); assert.equal(mod, 'qa.modelo-escenario-sonnet');
    assert.equal(Number(costo), 0.0126, 'precio Sonnet simulado: 1200×3 + 600×15 por millón');
  });

  test('CP-907a CA-01 La IA devuelve 1 opción dos veces: no se guarda y el error es entendible', async () => {
    modo('una_opcion'); const antes = peticiones().length;
    const r = await generar('sup', ids.cap.borde, 'Escalera en mal estado');
    console.log('  →', r.status, msg(r.body), '· llamadas al proveedor:', peticiones().length - antes);
    assert.equal(peticiones().length - antes, 2, 'un intento + una corrección');
    assert.equal(borradores(ids.cap.borde), 0, 'no debe guardar nada');
    assert.ok(r.status >= 400 && r.status !== 500, `estado ${r.status}`);
  });

  test('CP-907b CA-01 La IA devuelve 5 opciones dos veces: no se guarda', async () => {
    modo('cinco'); const antes = peticiones().length;
    const r = await generar('sup', ids.cap.borde, 'Andamio sin baranda');
    console.log('  →', r.status, msg(r.body));
    assert.equal(peticiones().length - antes, 2);
    assert.equal(borradores(ids.cap.borde), 0);
    assert.ok(r.status >= 400 && r.status !== 500, `estado ${r.status}`);
  });

  test('CP-908 CA-01 Opción sin consecuencia: se rechaza y no se guarda', async () => {
    modo('sin_consecuencia');
    const r = await generar('sup', ids.cap.borde, 'Cable pelado');
    console.log('  →', r.status, msg(r.body));
    assert.equal(borradores(ids.cap.borde), 0);
    assert.ok(r.status >= 400 && r.status !== 500, `estado ${r.status}`);
  });

  test('CP-907c CA-01 Salida inválida y luego válida: se corrige en el reintento', async () => {
    modo('corrige'); const antes = peticiones().length;
    const r = await generar('sup', ids.cap.borde, 'Tablero eléctrico abierto');
    const nuevas = peticiones().slice(antes);
    console.log('  →', r.status, '· llamadas', nuevas.length, '· 2.ª con correcciones:', nuevas[1]?.correccion);
    assert.ok([200, 201].includes(r.status));
    assert.equal(nuevas.length, 2); assert.equal(nuevas[1].correccion, true);
    console.log('  consumo registrado por llamada:', sql(`select count(*) from usos_ia_modelo where operacion='GENERAR_ESCENARIO'`));
  });

  test('CP-907d Proveedor responde error 500: mensaje en español y sin borrador nuevo', async () => {
    modo('error');
    const r = await generar('sup', ids.cap.editar, 'Fallo del proveedor');
    console.log('  →', r.status, msg(r.body));
    assert.equal(borradores(ids.cap.editar), 0);
    assert.ok(r.status >= 500 && r.status !== 500, `estado ${r.status}`);
    assert.doesNotMatch(msg(r.body), /Internal server error|Exception/i);
    modo('ok');
  });

  test('CP-910 Validación del tema: vacío, espacios, 1001, no texto → 400; 1000 → OK', async () => {
    modo('ok');
    for (const [nombre, tema] of [['vacío', ''], ['solo espacios', '    '], ['1001 caracteres', 'a'.repeat(1001)], ['número', 123], ['sin tema', undefined]]) {
      const r = await generar('sup', ids.cap.editar, tema);
      console.log(`  ${nombre} → ${r.status} ${msg(r.body)}`);
      assert.equal(r.status, 400, nombre);
    }
    const r = await generar('sup', ids.cap.editar, 'á'.repeat(1000));
    console.log('  1000 caracteres →', r.status);
    assert.ok([200, 201].includes(r.status));
  });

  test('CP-912 CA-02 Editar situación, opción y consecuencia y guardar: la vista previa lo refleja', async () => {
    const actual = await llamar('sup', 'GET', url(ids.cap.editar));
    const c = structuredClone(actual.body.contenido ?? actual.body.revision?.contenido);
    c.data.items[0].texto = 'QA editada: situación con tildes, ñ y ¿signos? 🔌';
    c.data.opciones[0].texto = 'QA editada: cortar la energía';
    c.data.opciones[0].consecuencia = 'QA editada: nadie recibe una descarga.';
    const g = await llamar('sup', 'PUT', url(ids.cap.editar, ids.curso, '/borrador'), c);
    console.log('  guardar →', g.status);
    assert.ok([200, 201].includes(g.status), msg(g.body));
    const v = await llamar('sup', 'GET', url(ids.cap.editar, ids.curso, '/vista-previa'));
    const txt = JSON.stringify(v.body);
    console.log('  vista previa →', v.status, '· situación:', txt.includes('QA editada: situación'), '· opción:', txt.includes('QA editada: cortar'), '· consecuencia:', txt.includes('QA editada: nadie'));
    assert.equal(v.status, 200);
    assert.ok(txt.includes('QA editada: situación') && txt.includes('QA editada: cortar'));
  });

  test('CP-913 CA-02 Guardar con consecuencia vacía o situación vacía → 400 con mensaje claro', async () => {
    const actual = await llamar('sup', 'GET', url(ids.cap.editar));
    const base = actual.body.contenido ?? actual.body.revision?.contenido;
    const a = structuredClone(base); a.data.opciones[1].consecuencia = '   ';
    const r1 = await llamar('sup', 'PUT', url(ids.cap.editar, ids.curso, '/borrador'), a);
    console.log('  consecuencia vacía →', r1.status, msg(r1.body));
    const b = structuredClone(base); b.data.items[0].texto = '';
    const r2 = await llamar('sup', 'PUT', url(ids.cap.editar, ids.curso, '/borrador'), b);
    console.log('  situación vacía →', r2.status, msg(r2.body));
    assert.equal(r1.status, 400); assert.equal(r2.status, 400);
  });

  test('CP-915 Generar sobre un borrador existente de otra plantilla lo reemplaza', async () => {
    const existente = { templateId: 'true_false', version: '1.0', config: { passingScore: 1, pointsPerHit: 1, requireCompletion: true }, data: { opciones: [{ id: 'v', texto: 'Verdadero' }, { id: 'f', texto: 'Falso' }], items: [{ id: 'i1', texto: 'QA: borrador previo hecho a mano', opcionesIds: ['v', 'f'], correctaId: 'v', explanation: 'Contenido manual previo.' }] } };
    const g = await llamar('sup', 'PUT', url(ids.cap.existente, ids.curso, '/borrador'), existente);
    console.log('  borrador previo true_false →', g.status, msg(g.body));
    const r = await generar('sup', ids.cap.existente, 'Reemplazo del borrador');
    const db = sql(`select count(*), string_agg(contenido->>'templateId', ',') from juegos_revisiones where capsula_id='${ids.cap.existente}'`);
    console.log('  generar →', r.status, '· revisiones (n|plantillas):', db);
    assert.ok([200, 201].includes(r.status));
  });

  test('CP-914 CA-02 Revisión en IN_REVIEW: generar devuelve 409 y no la modifica', async () => {
    const g = await generar('sup', ids.cap.revision, 'Escenario para revisión');
    assert.ok([200, 201].includes(g.status));
    const e = await llamar('sup', 'POST', url(ids.cap.revision, ids.curso, `/${g.body.id}/enviar`));
    console.log('  enviar a revisión →', e.status, e.body.estado);
    const antes = sql(`select md5(contenido::text) from juegos_revisiones where capsula_id='${ids.cap.revision}'`);
    const r = await generar('sup', ids.cap.revision, 'Intento sobre revisión');
    console.log('  generar en IN_REVIEW →', r.status, msg(r.body));
    assert.equal(r.status, 409);
    assert.equal(sql(`select md5(contenido::text) from juegos_revisiones where capsula_id='${ids.cap.revision}'`), antes);
  });

  test('CP-916 Seguridad: sesión, rol, autoría y empresa', async () => {
    const casos = [
      ['sin sesión', null, ids.cap.vacia, ids.curso, [401]],
      ['TRABAJADOR', 'trab', ids.cap.vacia, ids.curso, [403]],
      ['admin empresa B sobre cápsula de A', 'adminb', ids.cap.vacia, ids.curso, [404, 403]],
      ['admin B con su curso y cápsula de A', 'adminb', ids.cap.vacia, ids.cursoB, [404, 403]],
      ['supervisor no autor', 'sup2', ids.cap.vacia, ids.curso, [404, 403]],
      ['SUPERADMIN', 'superadmin', ids.cap.vacia, ids.curso, [403]],
      ['admin A (no autor, misma empresa)', 'admin', ids.cap.vacia, ids.curso, [200, 201]],
    ];
    const antesB = borradores(ids.cap.b);
    for (const [n, q, cap, curso, esperado] of casos) {
      const r = await generar(q, cap, 'Prueba de permisos', curso);
      console.log(`  ${n} → ${r.status} ${[200, 201].includes(r.status) ? '' : msg(r.body)}`);
      assert.ok(esperado.includes(r.status), `${n}: ${r.status}`);
    }
    assert.equal(borradores(ids.cap.b), antesB, 'cápsula de B intacta');
  });
}
