/**
 * QA HU-28 (APO-133): aprobar o devolver una capacitación antes de publicarla.
 * Caja negra contra la API local (rol con RLS) en :3133; datos del fixture 2828…
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';

const BASE = 'http://127.0.0.1:3133/api';
const clave = readFileSync(join(__dirname, '../../../qa/apollo/_local/hu28/qa.secret'), 'utf8');
const id = (n: number) => `28280000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const EMPRESA = id(1);
const P1 = id(21);
jest.setTimeout(30_000);

type Resp = { status: number; body: any };
type Sesion = (metodo: string, ruta: string, cuerpo?: unknown) => Promise<Resp>;

async function entrar(usuario: string, empresa = 'qa-hu28-a'): Promise<Sesion> {
  const r = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usuario, password: clave, subdominio: empresa }),
  });
  if (r.status !== 200) throw new Error(`login ${usuario}: ${r.status} ${await r.text()}`);
  const cookie = r.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ');
  return async (metodo, ruta, cuerpo) => {
    const res = await fetch(`${BASE}${ruta}`, {
      method: metodo,
      headers: { cookie, ...(cuerpo === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
    const texto = await res.text();
    let body: any = texto;
    try {
      body = JSON.parse(texto);
    } catch {
      /* respuesta sin JSON */
    }
    return { status: res.status, body };
  };
}

let db: Client;
let admin: Sesion, sup: Sesion, sup2: Sesion, t1: Sesion, t2: Sesion, adminB: Sesion;

const fila = async (cursoId: string) =>
  (
    await db.query(
      'SELECT estado, publicada_en, publicada_por_id, observaciones_revision FROM capacitaciones WHERE id = $1',
      [cursoId],
    )
  ).rows[0];

async function curso(autor: Sesion, titulo: string) {
  const r = await autor('POST', '/capacitaciones', {
    titulo: `QA HU28 ${titulo} ${randomUUID().slice(0, 6)}`,
    descripcion: 'Curso de prueba QA',
    categoria: 'Seguridad',
    duracionMinutos: 10,
    notaMinima: 11,
    intentos: 3,
  });
  if (r.status !== 201) throw new Error(`crear curso: ${r.status} ${JSON.stringify(r.body)}`);
  const fila = await db.query(
    'SELECT id FROM capacitaciones WHERE empresa_id = $1 ORDER BY creado_en DESC LIMIT 1',
    [EMPRESA],
  );
  return (r.body.id ?? fila.rows[0].id) as string;
}
const asignar = async (cursoId: string) =>
  expect(
    (await admin('PUT', `/capacitaciones/${cursoId}/asignaciones`, { puestos: [{ puestoId: P1 }] }))
      .status,
  ).toBe(200);
async function capsula(autor: Sesion, cursoId: string, cuerpo: Record<string, unknown>) {
  const r = await autor('POST', `/capacitaciones/${cursoId}/capsulas`, cuerpo);
  if (r.status !== 201) throw new Error(`crear cápsula: ${r.status} ${JSON.stringify(r.body)}`);
  const f = await db.query(
    'SELECT id FROM capsulas WHERE capacitacion_id = $1 ORDER BY orden DESC LIMIT 1',
    [cursoId],
  );
  return f.rows[0].id as string;
}
const pantalla = (texto: string, extra: Record<string, unknown> = {}) => ({
  tipo: 'DIAPOSITIVAS',
  titulo: 'Pantalla',
  pantalla: { texto, ...extra },
});
const juego = {
  templateId: 'drag_drop_blocks',
  version: '1.0',
  config: { pointsPerHit: 5, passingScore: 10, requireCompletion: true },
  data: {
    steps: ['Cortar energía', 'Bloquear', 'Verificar'].map((texto, i) => ({
      id: `p${i + 1}`,
      texto,
      explanation: `Paso ${i + 1}`,
    })),
  },
};
/** Curso completo: pantalla con texto y puesto asignado. */
async function listo(autor: Sesion, titulo: string) {
  const c = await curso(autor, titulo);
  await capsula(autor, c, pantalla('Contenido completo'));
  await asignar(c);
  return c;
}
async function enRevision(autor: Sesion, titulo: string) {
  const c = await listo(autor, titulo);
  expect((await autor('POST', `/capacitaciones/${c}/revision/enviar`)).status).toBe(201);
  return c;
}
const rev = (c: string, ruta = '') => `/capacitaciones/${c}/revision${ruta}`;
const cursosDe = async (t: Sesion) => JSON.stringify((await t('GET', '/mis-capacitaciones')).body);

beforeAll(async () => {
  const env = readFileSync(join(__dirname, '../.env'), 'utf8');
  const url = new URL(/^DATABASE_URL=(.*)$/m.exec(env)![1].trim().replace(/"/g, ''));
  url.pathname = '/apo133_hu28';
  url.search = '';
  db = new Client({ connectionString: url.toString() });
  await db.connect();
  [admin, sup, sup2, t1, t2] = await Promise.all(
    ['hu28.admin', 'hu28.sup', 'hu28.sup2', 'hu28.t1', 'hu28.t2'].map((u) => entrar(u)),
  );
  adminB = await entrar('hu28.admin.b', 'qa-hu28-b');
});
afterAll(async () => db.end());

describe('CA1 · Aprobar y publicar', () => {
  test('CP-440 En revisión → Publicada; la ve el trabajador del puesto asignado y no el de otro puesto', async () => {
    const c = await enRevision(sup, 'CP440');
    expect(await cursosDe(t1)).not.toContain(c);
    const r = await admin('POST', rev(c, '/publicar'));
    expect(r.status).toBe(201);
    expect(r.body.curso.estado).toBe('PUBLISHED');
    expect(await cursosDe(t1)).toContain(c);
    expect(await cursosDe(t2)).not.toContain(c);
  });
  test('CP-441 queda registrado quién aprobó y cuándo', async () => {
    const c = await enRevision(sup, 'CP441');
    const antes = Date.now();
    const r = await admin('POST', rev(c, '/publicar'));
    const f = await fila(c);
    expect(f.publicada_por_id).toBe(id(101));
    expect(r.body.publicadaPor).toBe('Ada QA HU28');
    expect(Math.abs(new Date(r.body.publicadaEn).getTime() - antes)).toBeLessThan(10_000);
  });
  test('CP-442 solo se publica desde En revisión y solo el administrador', async () => {
    const borrador = await listo(sup, 'CP442a');
    expect((await admin('POST', rev(borrador, '/publicar'))).status).toBe(409);
    const c = await enRevision(sup, 'CP442b');
    expect((await sup('POST', rev(c, '/publicar'))).status).toBe(403);
    expect((await t1('POST', rev(c, '/publicar'))).status).toBe(403);
    expect((await fila(c)).estado).toBe('IN_REVIEW');
    expect((await admin('POST', rev(c, '/publicar'))).status).toBe(201);
    expect((await admin('POST', rev(c, '/publicar'))).status).toBe(409);
  });
  test('CP-443 los juegos del curso quedan publicados junto con el curso', async () => {
    const c = await curso(sup, 'CP443');
    const k = await capsula(sup, c, { tipo: 'JUEGO', titulo: 'Juego' });
    expect(
      (await sup('PUT', `/capacitaciones/${c}/capsulas/${k}/juego/borrador`, juego)).status,
    ).toBe(200);
    await asignar(c);
    await sup('POST', rev(c, '/enviar'));
    const r = await admin('POST', rev(c, '/publicar'));
    expect(r.status).toBe(201);
    const j = await db.query(
      'SELECT estado, publicado_por_id FROM juegos_revisiones WHERE capsula_id = $1',
      [k],
    );
    expect(j.rows).toEqual([{ estado: 'PUBLISHED', publicado_por_id: id(101) }]);
    expect((await t1('GET', `/mis-capacitaciones/${c}/capsulas/${k}/juego`)).status).toBe(200);
  });
});

describe('CA2 · Devolver con observaciones', () => {
  test('CP-444 vuelve a Borrador y el creador ve las observaciones', async () => {
    const c = await enRevision(sup, 'CP444');
    const r = await admin('POST', rev(c, '/devolver'), { observaciones: 'Corrige el título' });
    expect(r.status).toBe(201);
    expect((await fila(c)).estado).toBe('DRAFT');
    const delCreador = await sup('GET', rev(c));
    expect(delCreador.body.observaciones).toBe('Corrige el título');
    expect(delCreador.body.curso.estado).toBe('DRAFT');
  });
  test('CP-445 valida las observaciones: vacías, espacios, tipo, 2000 y 2001', async () => {
    const c = await enRevision(sup, 'CP445');
    for (const observaciones of ['', '   \n  ', 123, 'x'.repeat(2001)])
      expect((await admin('POST', rev(c, '/devolver'), { observaciones })).status).toBe(400);
    expect((await admin('POST', rev(c, '/devolver'), {})).status).toBe(400);
    expect((await sup('POST', rev(c, '/devolver'), { observaciones: 'no' })).status).toBe(403);
    expect((await fila(c)).estado).toBe('IN_REVIEW');
    const texto = `Línea 1 · ñ á 🚧\nLínea 2 ${'x'.repeat(1970)}`.slice(0, 2000);
    expect((await admin('POST', rev(c, '/devolver'), { observaciones: texto })).status).toBe(201);
    expect((await fila(c)).observaciones_revision).toBe(texto.trim());
  });
  test('CP-447 al reenviar a revisión se limpian las observaciones', async () => {
    const c = await enRevision(sup, 'CP447');
    await admin('POST', rev(c, '/devolver'), { observaciones: 'Falta detalle' });
    expect((await sup('POST', rev(c, '/enviar'))).status).toBe(201);
    expect(await fila(c)).toMatchObject({ estado: 'IN_REVIEW', observaciones_revision: null });
  });
  test('CP-455 En revisión el contenido no se puede editar; devuelto, sí', async () => {
    const c = await enRevision(sup, 'CP455');
    const nueva = pantalla('Otra');
    expect((await sup('POST', `/capacitaciones/${c}/capsulas`, nueva)).status).toBe(409);
    expect((await admin('POST', `/capacitaciones/${c}/capsulas`, nueva)).status).toBe(409);
    await admin('POST', rev(c, '/devolver'), { observaciones: 'Agrega una pantalla' });
    expect((await sup('POST', `/capacitaciones/${c}/capsulas`, nueva)).status).toBe(201);
  });
});

describe('CA3 · No publicar con pendientes', () => {
  async function intentar(c: string, ...esperado: RegExp[]) {
    await sup('POST', rev(c, '/enviar'));
    const vista = await admin('GET', rev(c));
    const r = await admin('POST', rev(c, '/publicar'));
    expect(r.status).toBe(400);
    for (const e of esperado) {
      expect(JSON.stringify(r.body.message)).toMatch(e);
      expect(JSON.stringify(vista.body.faltantes)).toMatch(e);
    }
    expect(await fila(c)).toMatchObject({
      estado: 'IN_REVIEW',
      publicada_en: null,
      publicada_por_id: null,
    });
  }
  test('CP-448a sin cápsulas y sin destinatarios', async () => {
    await intentar(await curso(sup, 'CP448a'), /al menos una cápsula/, /puesto o trabajador/);
  });
  test('CP-448b juego sin configurar', async () => {
    const c = await curso(sup, 'CP448b');
    await capsula(sup, c, { tipo: 'JUEGO', titulo: 'Juego vacío' });
    await asignar(c);
    await intentar(c, /configura el juego/);
  });
  test('CP-448c pantalla sin texto ni imagen', async () => {
    const c = await curso(sup, 'CP448c');
    await capsula(sup, c, pantalla(''));
    await asignar(c);
    await intentar(c, /agrega texto o una imagen/);
  });
  test('CP-449 imagen marcada como requerida y vacía', async () => {
    const c = await curso(sup, 'CP449');
    await capsula(sup, c, pantalla('Con texto', { imagenRequerida: true }));
    await asignar(c);
    await intentar(c, /falta la imagen requerida/);
  });
  test('CP-448d video sin procesar y diapositivas sin render', async () => {
    const c = await curso(sup, 'CP448d');
    await asignar(c);
    for (const [n, tipo, ext, estado, render] of [
      [1, 'VIDEO', 'mp4', 'PROCESANDO', 'NO_APLICA'],
      [2, 'DIAPOSITIVAS', 'pdf', 'LISTO', 'PENDIENTE'],
    ] as const) {
      const m = randomUUID();
      await db.query(
        `INSERT INTO materiales_capacitacion (id, empresa_id, capacitacion_id, creado_por_id, cliente_id, nombre, extension, bytes, hashes, clave_s3, estado, render_estado, actualizado_en)
         VALUES ($1,$2,$3,$4,$5,$6,$7,1,'[]',$8,$9,$10,now())`,
        [m, EMPRESA, c, id(102), randomUUID(), `m${n}.${ext}`, ext, `qa/hu28/${m}`, estado, render],
      );
      await db.query(
        `INSERT INTO capsulas (id, empresa_id, capacitacion_id, material_id, creado_por_id, tipo, titulo, orden, contenido, actualizado_en)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,now())`,
        [
          randomUUID(),
          EMPRESA,
          c,
          m,
          id(102),
          tipo,
          `Material ${n}`,
          n,
          tipo === 'VIDEO' ? '{"inicioSeg":0,"finSeg":5}' : '{"desde":1,"hasta":1}',
        ],
      );
    }
    await intentar(c, /el material aún no está listo/, /diapositivas aún no están listas/);
  });
  test.each(['PENDIENTE', 'PROCESANDO', 'ERROR'])(
    'CP-456 video con la transcodificación en %s no se publica',
    async (videoEstado) => {
      const c = await curso(sup, 'CP456');
      await asignar(c);
      const m = randomUUID();
      await db.query(
        `INSERT INTO materiales_capacitacion (id, empresa_id, capacitacion_id, creado_por_id, cliente_id, nombre, extension, bytes, hashes, clave_s3, estado, render_estado, video_estado, actualizado_en)
       VALUES ($1,$2,$3,$4,$5,'v.mp4','mp4',1,'[]',$6,'LISTO','NO_APLICA',$7,now())`,
        [m, EMPRESA, c, id(102), randomUUID(), `qa/hu28/${m}`, videoEstado],
      );
      await db.query(
        `INSERT INTO capsulas (id, empresa_id, capacitacion_id, material_id, creado_por_id, tipo, titulo, orden, contenido, actualizado_en)
       VALUES ($1,$2,$3,$4,$5,'VIDEO','Video',1,'{"inicioSeg":0,"finSeg":5}',now())`,
        [randomUUID(), EMPRESA, c, m, id(102)],
      );
      await sup('POST', rev(c, '/enviar'));
      const r = await admin('POST', rev(c, '/publicar'));
      expect({ status: r.status, estado: (await fila(c)).estado }).toEqual({
        status: 400,
        estado: 'IN_REVIEW',
      });
    },
  );
  test('CP-450 al completar lo pendiente se puede publicar', async () => {
    const c = await curso(sup, 'CP450');
    const k = await capsula(sup, c, pantalla('Texto', { imagenRequerida: true }));
    await asignar(c);
    await intentar(c, /falta la imagen requerida/);
    await admin('POST', rev(c, '/devolver'), { observaciones: 'Sube la imagen' });
    const p = await sup('PATCH', `/capacitaciones/${c}/capsulas/${k}`, {
      pantalla: { texto: 'Texto', imagenRequerida: true, imagenUrl: 'http://localhost/imagen.png' },
    });
    expect(p.status).toBe(200);
    await sup('POST', rev(c, '/enviar'));
    expect((await admin('POST', rev(c, '/publicar'))).status).toBe(201);
  });
});

describe('Seguridad y aislamiento', () => {
  test('CP-451 otra empresa y otro supervisor no ven ni cambian el curso', async () => {
    const c = await enRevision(sup, 'CP451');
    for (const quien of [adminB, sup2]) {
      expect((await quien('GET', rev(c))).status).toBe(404);
      expect((await quien('POST', rev(c, '/enviar'))).status).toBe(404);
    }
    expect((await adminB('POST', rev(c, '/publicar'))).status).toBe(404);
    expect((await adminB('POST', rev(c, '/devolver'), { observaciones: 'x' })).status).toBe(404);
    expect((await adminB('POST', rev(c, '/modo'), { modo: 'demo' })).status).toBe(404);
    expect((await adminB('GET', rev(c, '/trabajadores'))).status).toBe(404);
    expect((await adminB('PUT', rev(c, `/trabajadores/${id(104)}`))).status).toBe(404);
    expect((await admin('PUT', rev(c, `/trabajadores/${id(108)}`))).status).toBe(404);
    expect((await fetch(`${BASE}${rev(c)}`)).status).toBe(401);
    expect((await fila(c)).estado).toBe('IN_REVIEW');
  });
  test('CP-452 en revisión y en demo el trabajador no accede; al republicar vuelve y conserva su nota', async () => {
    const c = await curso(sup, 'CP452');
    const k = await capsula(sup, c, { tipo: 'JUEGO', titulo: 'Juego' });
    await sup('PUT', `/capacitaciones/${c}/capsulas/${k}/juego/borrador`, juego);
    await asignar(c);
    await sup('POST', rev(c, '/enviar'));
    const cerrado = async () => {
      expect(await cursosDe(t1)).not.toContain(c);
      expect((await t1('GET', `/mis-capacitaciones/${c}/capsulas`)).status).toBe(404);
      expect((await t1('GET', `/mis-capacitaciones/${c}/capsulas/${k}/juego`)).status).toBe(404);
    };
    await cerrado();
    await admin('POST', rev(c, '/publicar'));
    await db.query(
      `INSERT INTO avances_capacitacion (id, capacitacion_id, usuario_id, mejor_nota, intentos_usados, aprobado_en, actualizado_en)
       VALUES ($1,$2,$3,18,1,now(),now())`,
      [randomUUID(), c, id(104)],
    );
    for (const modo of ['demo', 'revision'] as const) {
      expect((await admin('POST', rev(c, '/modo'), { modo })).status).toBe(201);
      await cerrado();
      if (modo === 'demo') await sup('POST', rev(c, '/enviar'));
      expect((await admin('POST', rev(c, '/publicar'))).status).toBe(201);
      expect((await t1('GET', `/mis-capacitaciones/${c}/capsulas`)).status).toBe(200);
    }
    const a = await db.query(
      'SELECT mejor_nota::float AS nota, intentos_usados FROM avances_capacitacion WHERE capacitacion_id = $1',
      [c],
    );
    expect(a.rows).toEqual([{ nota: 18, intentos_usados: 1 }]);
  });
});

describe('Concurrencia', () => {
  test('CP-453 dos decisiones simultáneas: una entra y la otra recibe 409', async () => {
    for (const par of [
      ['/publicar', '/publicar'],
      ['/publicar', '/devolver'],
    ]) {
      const c = await enRevision(sup, 'CP453');
      const res = await Promise.all(
        par.map((p) =>
          admin('POST', rev(c, p), p === '/devolver' ? { observaciones: 'x' } : undefined),
        ),
      );
      expect(res.map((r) => r.status).sort()).toEqual([201, 409]);
    }
  });
});
