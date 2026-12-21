// QA HU-12 (APO-58): pruebas de API contra la API local y la base aislada apo58_hu12.
// Uso: node --test --test-concurrency=1 qa_hu12_api.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');

const API = process.env.QA_API ?? 'http://127.0.0.1:3112/api';
const id = (n) => `12120000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sesiones = {};

async function entrar(usuario, subdominio = 'qa12a') {
  const clave = `${subdominio}:${usuario}`;
  if (sesiones[clave]) return sesiones[clave];
  const r = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ usuario, password: 'QaHu12-Clave#2026', subdominio }),
  });
  assert.ok(r.ok, `login ${clave}: ${r.status}`);
  return (sesiones[clave] = r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; '));
}

async function api(usuario, metodo, ruta, cuerpo, subdominio) {
  const r = await fetch(API + ruta, {
    method: metodo,
    headers: {
      cookie: await entrar(usuario, subdominio),
      ...(cuerpo ? { 'content-type': 'application/json' } : {}),
    },
    body: cuerpo && JSON.stringify(cuerpo),
  });
  const tipo = r.headers.get('content-type') ?? '';
  return { status: r.status, body: tipo.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()) };
}

const esperar = (r, status, que) =>
  assert.equal(r.status, status, `${que}: ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`);

const ficha = (titulo) => ({ titulo, descripcion: 'Descripción QA', categoria: 'Seguridad', duracionMinutos: 15, intentos: 3 });
const juego = {
  templateId: 'drag_drop_blocks',
  version: '1.0',
  config: { pointsPerHit: 2, passingScore: 4, requireCompletion: true },
  data: {
    steps: ['Cortar', 'Bloquear', 'Verificar'].map((texto, i) => ({ id: `p${i}`, texto, explanation: 'Porque sí.' })),
  },
};

/** Capacitación del supervisor con una diapositiva, un juego y una pregunta. */
async function armar(sup, titulo) {
  const c = await api(sup, 'POST', '/capacitaciones', ficha(titulo));
  esperar(c, 201, 'crear');
  const base = `/capacitaciones/${c.body.id}`;
  const d = await api(sup, 'POST', `${base}/capsulas`, { tipo: 'DIAPOSITIVAS', titulo: 'Intro', pantalla: { texto: 'Hola' } });
  esperar(d, 201, 'diapositiva');
  const j = await api(sup, 'POST', `${base}/capsulas`, { tipo: 'JUEGO', titulo: 'Orden' });
  esperar(j, 201, 'cápsula juego');
  const lista = await api(sup, 'GET', `${base}/capsulas`);
  const capsulas = lista.body.capsulas ?? lista.body.items ?? lista.body;
  const [diapositiva, capsulaJuego] = ['DIAPOSITIVAS', 'JUEGO'].map((t) => capsulas.find((x) => x.tipo === t));
  const g = await api(sup, 'PUT', `${base}/capsulas/${capsulaJuego.id}/juego/borrador`, juego);
  esperar(g, 200, 'guardar juego');
  return { cursoId: c.body.id, base, diapositiva, capsulaJuego, revisionJuego: g.body.id, version: lista.body.version };
}

const rev = (curso, accion = '') => `${curso.base}/revision${accion}`;
const notificaciones = async (usuario) => {
  const r = await api(usuario, 'GET', '/notificaciones');
  esperar(r, 200, 'notificaciones');
  return r.body.items ?? r.body.notificaciones ?? r.body;
};

let principal;

test('CP-859 · CA1 · el supervisor crea una capacitación en borrador y la ve solo él', async () => {
  principal = await armar('sup.ambos', 'QA HU12 R3b principal ñandú');
  const mia = (await api('sup.ambos', 'GET', '/capacitaciones')).body;
  const creada = mia.find((c) => c.id === principal.cursoId);
  assert.equal(creada.estado, 'DRAFT');
  assert.ok(!mia.some((c) => c.id === id(301)), 'el supervisor no ve las del administrador');
});

test('CP-860 · CA1 · el supervisor edita cápsulas, preguntas y pesos en borrador', async () => {
  esperar(await api('sup.ambos', 'PATCH', `${principal.base}/capsulas/${principal.diapositiva.id}`, { titulo: 'Intro editada' }), 200, 'editar cápsula');
  const banco = await api('sup.ambos', 'GET', `${principal.base}/preguntas`);
  esperar(banco, 200, 'banco');
  const pregunta = { tipo: 'VERDADERO_FALSO', enunciado: '¿Se corta primero?', esVerdadera: true, explicacion: 'Sí.', version: banco.body.version };
  const creada = await api('sup.ambos', 'POST', `${principal.base}/preguntas`, pregunta);
  esperar(creada, 201, 'crear pregunta');
  esperar(await api('sup.ambos', 'GET', `${principal.base}/pesos-nota`), 200, 'consultar pesos');
  esperar(await api('sup.ambos', 'PUT', `${principal.base}/pesos-nota`, { pesos: null, redondeo: 'DOS_DECIMALES' }), 200, 'guardar pesos');
});

test('CP-861 · CA1 · validaciones al crear', async () => {
  for (const [caso, cuerpo] of [
    ['vacío', { ...ficha(''), titulo: '' }],
    ['solo espacios', ficha('    ')],
    ['título de 500', ficha('x'.repeat(500))],
    ['duración 0', { ...ficha('a'), duracionMinutos: 0 }],
    ['duración negativa', { ...ficha('a'), duracionMinutos: -5 }],
    ['estado impuesto', { ...ficha('a'), estado: 'PUBLISHED' }],
  ]) {
    const r = await api('sup.ambos', 'POST', '/capacitaciones', cuerpo);
    if (caso === 'estado impuesto') {
      if (r.status === 201) assert.equal(r.body.estado, 'DRAFT', 'no se puede crear publicada');
    } else esperar(r, 400, caso);
  }
});

test('CP-862 · CA1 · envía a revisión; el supervisor no ve como pendiente asignar puestos', async () => {
  principal = await armar('sup.ambos', 'QA HU12 R3b revisión sin banco');
  const antes = await api('sup.ambos', 'GET', rev(principal));
  esperar(antes, 200, 'consultar');
  assert.equal(antes.body.destinatariosPendientes, true);
  assert.ok(!antes.body.faltantes.some((f) => f.includes('puesto')), JSON.stringify(antes.body.faltantes));
  const r = await api('sup.ambos', 'POST', rev(principal, '/enviar'));
  esperar(r, 201, 'enviar');
  assert.equal(r.body.curso.estado, 'IN_REVIEW');
  assert.ok(r.body.enviadaRevisionEn);
});

test('CP-863 · CA1 · en revisión no se puede editar por ninguna ruta', async () => {
  const b = principal.base;
  const capsulas = (await api('sup.ambos', 'GET', `${b}/capsulas`)).body;
  const banco = (await api('sup.ambos', 'GET', `${b}/preguntas`)).body;
  const resultados = {};
  const probar = async (nombre, metodo, ruta, cuerpo) => {
    resultados[nombre] = (await api('sup.ambos', metodo, ruta, cuerpo)).status;
  };
  await probar('crear cápsula', 'POST', `${b}/capsulas`, { tipo: 'DIAPOSITIVAS', titulo: 'n', pantalla: { texto: 'n' } });
  await probar('editar cápsula', 'PATCH', `${b}/capsulas/${principal.diapositiva.id}`, { titulo: 'n' });
  await probar('reordenar', 'PUT', `${b}/capsulas/orden`, { version: capsulas.version ?? 0, ids: [principal.capsulaJuego.id, principal.diapositiva.id] });
  await probar('borrar cápsula', 'DELETE', `${b}/capsulas/${principal.diapositiva.id}?version=${capsulas.version ?? 0}`);
  await probar('crear pregunta', 'POST', `${b}/preguntas`, { tipo: 'VERDADERO_FALSO', enunciado: 'x', esVerdadera: true, explicacion: 'x', version: banco.version });
  await probar('pesos', 'PUT', `${b}/pesos-nota`, { pesos: null, redondeo: 'DOS_DECIMALES' });
  await probar('juego', 'PUT', `${b}/capsulas/${principal.capsulaJuego.id}/juego/borrador`, juego);
  await probar('paquete IA', 'POST', `${b}/paquete-ia`);
  await probar('material', 'POST', `${b}/materiales`, { clienteId: require('node:crypto').randomUUID(), nombre: 'a.pdf', bytes: 100, hashes: ['A'.repeat(43) + '='] });
  console.log('CP-863', JSON.stringify(resultados));
  assert.deepEqual(Object.entries(resultados).filter(([, s]) => s < 400), [], 'rutas que aceptaron el cambio');
});

test('CP-864/865 · CA2 · publicar como supervisor envía a revisión; repetido 409', async () => {
  const curso = await armar('sup.ambos', 'QA HU12 R3b intento de publicar');
  const r = await api('sup.ambos', 'POST', rev(curso, '/publicar'));
  esperar(r, 201, 'publicar como supervisor');
  assert.equal(r.body.curso.estado, 'IN_REVIEW');
  assert.equal(r.body.publicadaEn, null);
  esperar(await api('sup.ambos', 'POST', rev(curso, '/publicar')), 409, 'repetido');
  esperar(await api('sup.ambos', 'POST', rev(curso, '/enviar')), 409, 'enviar repetido');
});

test('CP-865b · CA2 · doble envío simultáneo: un solo cambio y un solo aviso', async () => {
  const curso = await armar('sup.ambos', 'QA HU12 R3b concurrencia');
  const [a, b] = await Promise.all([
    api('sup.ambos', 'POST', rev(curso, '/publicar')),
    api('sup.ambos', 'POST', rev(curso, '/enviar')),
  ]);
  console.log('CP-865b', a.status, b.status);
  assert.deepEqual([a.status, b.status].sort(), [201, 409]);
  const avisos = (await notificaciones('admin')).filter((n) => n.titulo.includes('QA HU12 R3b concurrencia'));
  assert.equal(avisos.length, 1, 'un aviso');
});

test('CP-866 · CA2 · el supervisor no devuelve, no cambia modo, no asigna ni publica juegos', async () => {
  const estados = {};
  for (const [nombre, metodo, ruta, cuerpo] of [
    ['devolver', 'POST', rev(principal, '/devolver'), { observaciones: 'x' }],
    ['modo demo', 'POST', rev(principal, '/modo'), { modo: 'demo' }],
    ['reproductor', 'PUT', rev(principal, '/reproductor'), { permitirRetroceder: false, permitirRepetirJuegos: false }],
    ['listar trabajadores', 'GET', rev(principal, '/trabajadores')],
    ['asignar trabajador', 'PUT', rev(principal, `/trabajadores/${id(111)}`)],
    ['publicar juego', 'POST', `${principal.base}/capsulas/${principal.capsulaJuego.id}/juego/${principal.revisionJuego}/publicar`],
    ['evaluación', 'PATCH', `${principal.base}/evaluacion`, { notaMinima: 1 }],
    ['resultados', 'GET', `${principal.base}/intentos/resultados`],
  ])
    estados[nombre] = (await api('sup.ambos', metodo, ruta, cuerpo)).status;
  console.log('CP-866', JSON.stringify(estados));
  assert.ok(Object.values(estados).every((s) => s === 403), JSON.stringify(estados));
});

test('CP-867/868 · CA2 · el admin devuelve (Observada), se reenvía y se publica, con avisos', async () => {
  const titulo = 'QA HU12 R3b revisión sin banco';
  const alAdmin = (await notificaciones('admin')).filter((n) => n.titulo.includes(titulo));
  assert.equal(alAdmin.length, 1);
  assert.equal(alAdmin[0].capacitacionId, principal.cursoId);
  esperar(await api('admin', 'POST', rev(principal, '/devolver'), { observaciones: '   ' }), 400, 'sin observaciones');
  const d = await api('admin', 'POST', rev(principal, '/devolver'), { observaciones: 'Corrige la portada.' });
  esperar(d, 201, 'devolver');
  assert.equal(d.body.curso.estado, 'OBSERVED');
  let mios = (await notificaciones('sup.ambos')).filter((n) => n.titulo.includes(titulo));
  assert.equal(mios[0].tipo, 'CAPACITACION_OBSERVADA');
  assert.ok(mios[0].mensaje.includes('Corrige la portada.'));
  const visto = await api('sup.ambos', 'GET', rev(principal));
  assert.equal(visto.body.observaciones, 'Corrige la portada.');
  esperar(await api('sup.ambos', 'PATCH', `${principal.base}/capsulas/${principal.diapositiva.id}`, { titulo: 'Corregida' }), 200, 'editar observada');
  esperar(await api('sup.ambos', 'POST', rev(principal, '/enviar')), 201, 'reenviar');
  esperar(await api('admin', 'PUT', rev(principal, `/trabajadores/${id(111)}`)), 200, 'asignar');
  const p = await api('admin', 'POST', rev(principal, '/publicar'));
  esperar(p, 201, 'publicar');
  assert.equal(p.body.curso.estado, 'PUBLISHED');
  mios = (await notificaciones('sup.ambos')).filter((n) => n.titulo.includes(titulo));
  assert.ok(mios.some((n) => n.tipo === 'CAPACITACION_PUBLICADA'));
  esperar(await api('sup.ambos', 'POST', rev(principal, '/publicar')), 403, 'publicar una publicada');
});

test('CP-866b · CA2 · sobre una publicada el supervisor no cambia contenido ni crea borradores de juego', async () => {
  const b = principal.base;
  const estados = {
    cápsula: (await api('sup.ambos', 'PATCH', `${b}/capsulas/${principal.diapositiva.id}`, { titulo: 'n' })).status,
    pesos: (await api('sup.ambos', 'PUT', `${b}/pesos-nota`, { pesos: null, redondeo: 'DOS_DECIMALES' })).status,
    'borrador de juego': (await api('sup.ambos', 'PUT', `${b}/capsulas/${principal.capsulaJuego.id}/juego/borrador`, juego)).status,
  };
  console.log('CP-866b', JSON.stringify(estados));
  assert.ok(estados.cápsula >= 400 && estados.pesos >= 400 && estados['borrador de juego'] === 409, JSON.stringify(estados));
});

test('CP-866c · CA2 · un borrador de juego del supervisor no llega al trabajador sin publicar', async () => {
  const ruta = `/mis-capacitaciones/${principal.cursoId}/capsulas/${principal.capsulaJuego.id}/juego`;
  const antes = await api('t.lima.ops', 'GET', ruta);
  esperar(antes, 200, 'juego del trabajador');
  const cambiado = structuredClone(juego);
  cambiado.data.steps[0].texto = 'CAMBIO SIN APROBAR';
  esperar(await api('sup.ambos', 'PUT', `${principal.base}/capsulas/${principal.capsulaJuego.id}/juego/borrador`, cambiado), 409, 'borrador publicado rechazado');
  const despues = await api('t.lima.ops', 'GET', ruta);
  assert.ok(!JSON.stringify(despues.body).includes('CAMBIO SIN APROBAR'), 'el trabajador ve el borrador');
});

const nombres = (r) => r.body.items.filter((i) => i.capacitacion === 'Reporte QA publicado').map((i) => i.trabajador).sort();
const reporte = async (usuario, query = '') => {
  const r = await api(usuario, 'GET', `/espacios/reportes${query}`);
  esperar(r, 200, `reporte ${usuario}`);
  return r;
};

test('CP-869 · CA3 · supervisor con sede y área ve solo a su sede y área', async () => {
  const r = await reporte('sup.ambos');
  assert.deepEqual(nombres(r), ['Teresa LimaOps', 'Tito LimaOps', 'Tulio SinAvance']);
  assert.deepEqual(r.body.alcance, { sede: 'Lima', area: 'Operaciones' });
});

test('CP-870 · CA3 · supervisor con solo sede o solo área', async () => {
  assert.deepEqual(nombres(await reporte('sup.sede')), ['Teresa LimaOps', 'Tito LimaOps', 'Tomas LimaCalidad', 'Tulio SinAvance']);
  assert.deepEqual(nombres(await reporte('sup.area')), ['Tania AqpOps', 'Teresa LimaOps', 'Tito LimaOps', 'Tulio SinAvance']);
});

test('CP-871 · CA3 · supervisor sin sede ni área: vacío; PDF rechazado', async () => {
  const r = await reporte('sup.nada');
  assert.deepEqual(r.body.items, []);
  esperar(await api('sup.nada', 'GET', '/espacios/reportes/pdf'), 403, 'pdf');
});

test('CP-872 · CA3 · filtros de otra sede o área y parámetros inyectados', async () => {
  for (const q of [`?sedeId=${id(12)}`, `?areaId=${id(22)}`, `?sedeId=${id(13)}`]) {
    esperar(await api('sup.ambos', 'GET', `/espacios/reportes${q}`), 403, q);
    esperar(await api('sup.ambos', 'GET', `/espacios/reportes/pdf${q}`), 403, `pdf ${q}`);
  }
  for (const q of [`?empresaId=${id(2)}`, '?sedeId=abc']) esperar(await api('sup.ambos', 'GET', `/espacios/reportes${q}`), 400, q);
  const pdf = await api('sup.ambos', 'GET', '/espacios/reportes/pdf');
  esperar(pdf, 200, 'pdf propio');
  assert.equal(pdf.body.subarray(0, 4).toString(), '%PDF');
  require('node:fs').writeFileSync(process.env.QA_PDF ?? 'reporte-supervisor.pdf', pdf.body);
  const admin = await reporte('admin');
  assert.equal(nombres(admin).length, 7, 'el administrador ve a todos');
});

test('CP-873 · CA1/CA3 · otro supervisor y otra empresa no ven ni tocan la capacitación', async () => {
  const estados = {};
  for (const [quien, sub] of [['sup.otro'], ['sup.b', 'qa12b'], ['admin', 'qa12b']]) {
    for (const [metodo, ruta, cuerpo] of [
      ['GET', rev(principal)], ['GET', `${principal.base}/capsulas`], ['GET', `${principal.base}/preguntas`],
      ['POST', rev(principal, '/enviar')], ['POST', rev(principal, '/publicar')],
    ])
      estados[`${quien}${sub ? '@B' : ''} ${metodo} ${ruta.split(principal.cursoId)[1]}`] = (await api(quien, metodo, ruta, cuerpo, sub)).status;
  }
  console.log('CP-873', JSON.stringify(estados));
  assert.ok(Object.values(estados).every((s) => s === 404), JSON.stringify(estados));
  const b = await api('sup.b', 'GET', '/espacios/reportes', null, 'qa12b');
  assert.deepEqual(b.body.items.map((i) => i.trabajador), ['Beto TrabB']);
  esperar(await api('t.lima.ops', 'GET', '/espacios/reportes'), 403, 'trabajador');
});

test('CP-877 · CA1 · el supervisor edita los datos generales de su capacitación', async () => {
  const curso = await armar('sup.ambos', 'QA HU12 R3b con errata');
  const r = await api('sup.ambos', 'PATCH', curso.base, { titulo: 'QA HU12 R3b corregida' });
  esperar(r, 200, 'PATCH de título, descripción, categoría o duración');
});

