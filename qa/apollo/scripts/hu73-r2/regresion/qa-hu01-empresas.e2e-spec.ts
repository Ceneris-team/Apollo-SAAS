import '../src/bigint-json';
/**
 * QA · APO-2 · HU-01 Crear una empresa en la plataforma.
 * Pruebas de API contra la app real (prefijo /api, ValidationPipe global,
 * estáticos con CSP, guard de sesión) y PostgreSQL local.
 *
 * Requiere: BD migrada (apps/api/.env) y el superadmin QA de .env.qa.credentials
 * (QA_EMAIL / QA_PASSWORD en la raíz del repo). Los datos usan el subdominio
 * `qa-hu01-*` y RUC `2099…`, y se borran en afterAll.
 *
 * Ejecutar desde apps/api:
 *   node node_modules/jest/bin/jest.js --config test/jest-e2e.json --runInBand test/qa-hu01-empresas.e2e-spec.ts
 */
import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { readFileSync, existsSync } from 'node:fs';
import { unlink } from 'node:fs/promises';
import { join } from 'node:path';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { LOGOS_DIR } from '../src/empresas/empresas.service';
import { PrismaService } from '../src/prisma/prisma.service';

const PREFIJO_SUB = 'qa-hu01-';
const MB2 = 2 * 1024 * 1024;

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const SVG_LIMPIO = Buffer.from(
  '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="#c2410c"/></svg>',
);
const JPG_FALSO = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00]);

function pngDeTamano(bytes: number) {
  const b = Buffer.alloc(bytes, 0);
  PNG_1X1.copy(b, 0, 0, Math.min(PNG_1X1.length, bytes));
  return b;
}

function credencialesQa() {
  return { email: 'super.qa', password: process.env.QA_CLAVE ?? '' };
}

let secuencia = 0;
const sello = Date.now().toString().slice(-5);
/** RUC de 11 dígitos y subdominio únicos por llamada. */
function datosEmpresa() {
  secuencia++;
  const n = `${sello}${String(secuencia).padStart(4, '0')}`.slice(-9);
  return {
    razonSocial: `QA HU01 Empresa ${secuencia} S.A.C.`,
    ruc: ((d: string) => { const x = 11 - ([5, 4, 3, 2, 7, 6, 5, 4, 3, 2].reduce((a, p, i) => a + p * +d[i], 0) % 11); return d + (x === 10 ? 0 : x === 11 ? 1 : x); })(`20${n.slice(-8)}`),
    subdominio: `${PREFIJO_SUB}${sello}-${secuencia}`,
  };
}

describe('QA APO-2 HU-01 · Crear empresa (API)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let cookieSuper: string;

  const http = () => request(app.getHttpServer());

  function postEmpresa(
    datos: Record<string, string>,
    logo: { buffer: Buffer; nombre: string; tipo: string } | null = {
      buffer: PNG_1X1,
      nombre: 'logo.png',
      tipo: 'image/png',
    },
    cookie = cookieSuper,
  ) {
    let r = http().post('/api/empresas');
    if (cookie) r = r.set('Cookie', cookie);
    for (const [k, v] of Object.entries(datos)) r = r.field(k, v);
    if (logo) r = r.attach('logo', logo.buffer, { filename: logo.nombre, contentType: logo.tipo });
    return r;
  }

  async function login(usuario: string, password: string, subdominio?: string) {
    const res = await http()
      .post('/api/auth/login')
      .send(subdominio ? { usuario, password, subdominio } : { usuario, password });
    const cookie = ([] as string[])
      .concat(res.headers['set-cookie'] ?? [])
      .map((c) => c.split(';')[0])
      .find((c) => c.startsWith('apollo_access='));
    return { res, cookie: cookie ?? '' };
  }

  async function crearEmpresaConAdmin() {
    const datos = datosEmpresa();
    const empresa = await postEmpresa(datos).expect(201);
    const admin = await http()
      .post(`/api/empresas/${empresa.body.id}/administrador`)
      .set('Cookie', cookieSuper)
      .send({
        nombres: 'Ana',
        apellidos: `Prueba ${secuencia}`,
        numeroDocumento: '69999999', email: `admin${secuencia}@qa-hu01.test`,
      })
      .expect(201);
    return { datos, empresa: empresa.body, admin: admin.body };
  }

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const nest = modulo.createNestApplication<NestExpressApplication>();
    // Igual que src/main.ts
    nest.setGlobalPrefix('api');
    nest.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    nest.useStaticAssets(join(process.cwd(), 'uploads'), {
      prefix: '/api/uploads/',
      setHeaders: (res) => {
        res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    });
    await nest.init();
    app = nest;
    prisma = app.get(PrismaService);

    const { email, password } = credencialesQa();
    const { res, cookie } = await login(email.split('@')[0], password);
    expect(res.status).toBe(200);
    cookieSuper = cookie;
  });

  afterAll(async () => {
    const empresas = await prisma.empresa.findMany({
      where: { subdominio: { startsWith: PREFIJO_SUB } },
      select: { id: true, logoUrl: true },
    });
    const ids = empresas.map((e) => e.id);
    await prisma.sesion.deleteMany({ where: { empresaId: { in: ids } } });
    await prisma.auditoriaEmpresa.deleteMany({ where: { empresaId: { in: ids } } });
    await prisma.usuario.deleteMany({ where: { empresaId: { in: ids } } });
    await prisma.empresa.deleteMany({ where: { id: { in: ids } } });
    await prisma.intentoLogin.deleteMany({ where: { claveEmpresa: { startsWith: PREFIJO_SUB } } });
    for (const e of empresas) {
      const nombre = e.logoUrl?.split('/').pop();
      if (nombre) await unlink(join(LOGOS_DIR, nombre)).catch(() => undefined);
    }
    const quedan = await prisma.empresa.count({
      where: { subdominio: { startsWith: PREFIJO_SUB } },
    });
    expect(quedan).toBe(0);
    await app.close();
  });

  describe('CP-001 CA1 · alta válida con PNG queda Activa', () => {
    it('201, estado ACTIVA, logoUrl con el id y datos persistidos', async () => {
      const datos = datosEmpresa();
      const res = await postEmpresa({ ...datos, razonSocial: `  ${datos.razonSocial}  ` }).expect(
        201,
      );
      expect(res.body).toMatchObject({
        ruc: datos.ruc,
        subdominio: datos.subdominio,
        estado: 'ACTIVA',
      });
      expect(res.body.razonSocial).toBe(datos.razonSocial); // recortada
      expect(res.body.logoUrl).toBe(`/api/uploads/logos/${res.body.id}.png`);
      const bd = await prisma.empresa.findUnique({ where: { id: res.body.id } });
      expect(bd?.estado).toBe('ACTIVA');
      expect(existsSync(join(LOGOS_DIR, `${res.body.id}.png`))).toBe(true);
    });
  });

  describe('CP-002 CA1 · alta válida con SVG limpio', () => {
    it('201 y logo guardado como .svg', async () => {
      const res = await postEmpresa(datosEmpresa(), {
        buffer: SVG_LIMPIO,
        nombre: 'logo.svg',
        tipo: 'image/svg+xml',
      }).expect(201);
      expect(res.body.logoUrl).toMatch(/\.svg$/);
    });
  });

  describe('CP-003 CA1 · la empresa aparece en el listado', () => {
    it('GET /api/empresas la devuelve Activa y sin administrador', async () => {
      const datos = datosEmpresa();
      const creada = await postEmpresa(datos).expect(201);
      const lista = await http().get('/api/empresas').set('Cookie', cookieSuper).expect(200);
      const fila = (lista.body as Array<Record<string, unknown>>).find(
        (e) => e.id === creada.body.id,
      );
      expect(fila).toMatchObject({
        razonSocial: datos.razonSocial,
        ruc: datos.ruc,
        estado: 'ACTIVA',
        administrador: null,
      });
    });
  });

  describe('CP-004 CA2 · RUC repetido no se registra', () => {
    it('409 «El RUC ya está registrado» y no crea fila', async () => {
      const datos = datosEmpresa();
      await postEmpresa(datos).expect(201);
      const otro = datosEmpresa();
      const res = await postEmpresa({ ...otro, ruc: datos.ruc }).expect(409);
      expect(res.body.message).toBe('El RUC ya está registrado');
      expect(await prisma.empresa.count({ where: { ruc: datos.ruc } })).toBe(1);
      expect(await prisma.empresa.count({ where: { subdominio: otro.subdominio } })).toBe(0);
    });
    it('RUC y subdominio repetidos → prevalece el mensaje del RUC', async () => {
      const datos = datosEmpresa();
      await postEmpresa(datos).expect(201);
      const res = await postEmpresa(datos).expect(409);
      expect(res.body.message).toBe('El RUC ya está registrado');
    });
  });

  describe('CP-006 CA2 · dos altas simultáneas con el mismo RUC', () => {
    it.each([1, 2, 3])('intento %i: una 201 y una 409 con el mensaje del RUC', async () => {
      const a = datosEmpresa();
      const b = { ...datosEmpresa(), ruc: a.ruc };
      const [r1, r2] = await Promise.all([postEmpresa(a), postEmpresa(b)]);
      const codigos = [r1.status, r2.status].sort();
      expect(codigos).toEqual([201, 409]);
      const fallida = r1.status === 409 ? r1 : r2;
      expect(fallida.body.message).toBe('El RUC ya está registrado');
      expect(await prisma.empresa.count({ where: { ruc: a.ruc } })).toBe(1);
    });
    it('mismo subdominio a la vez → «El subdominio ya está registrado»', async () => {
      const a = datosEmpresa();
      const b = { ...datosEmpresa(), subdominio: a.subdominio };
      const [r1, r2] = await Promise.all([postEmpresa(a), postEmpresa(b)]);
      expect([r1.status, r2.status].sort()).toEqual([201, 409]);
      const fallida = r1.status === 409 ? r1 : r2;
      expect(fallida.body.message).toBe('El subdominio ya está registrado');
    });
  });

  describe('CP-007 APO-4 · formato del RUC', () => {
    it.each([
      '2012345678',
      '201234567890',
      '2012345678a',
      '',
      '20 12345678',
      '２０１２３４５６７８９',
    ])('RUC «%s» → 400 «El RUC debe tener 11 dígitos»', async (ruc) => {
      const res = await postEmpresa({ ...datosEmpresa(), ruc }).expect(400);
      expect(JSON.stringify(res.body.message)).toContain('El RUC debe tener 11 dígitos');
    });
    it('razón social vacía o de solo espacios → 400', async () => {
      const res = await postEmpresa({ ...datosEmpresa(), razonSocial: '   ' }).expect(400);
      expect(JSON.stringify(res.body.message)).toContain('La razón social es obligatoria');
    });
    it('razón social de 201 caracteres → 400; de 200 → 201', async () => {
      await postEmpresa({ ...datosEmpresa(), razonSocial: 'A'.repeat(201) }).expect(400);
      await postEmpresa({ ...datosEmpresa(), razonSocial: 'A'.repeat(200) }).expect(201);
    });
  });

  describe('CP-008 D1 · formato del subdominio', () => {
    it.each([
      'QA-HU01-MAYUS',
      'qa_hu01',
      'qa hu01',
      '-qa-hu01',
      'qa-hu01-',
      'qa.hu01',
      'ñandú',
      '',
    ])('subdominio «%s» → 400', async (subdominio) => {
      const res = await postEmpresa({ ...datosEmpresa(), subdominio }).expect(400);
      expect(JSON.stringify(res.body.message)).toContain(
        'El subdominio solo admite letras minúsculas, números y guiones',
      );
    });
    it('63 caracteres → 201; 64 → 400', async () => {
      const base = `${PREFIJO_SUB}${sello}-l`;
      await postEmpresa({ ...datosEmpresa(), subdominio: base.padEnd(63, 'x') }).expect(201);
      await postEmpresa({ ...datosEmpresa(), subdominio: base.padEnd(64, 'y') }).expect(400);
    });
  });

  describe('CP-009 D1 · subdominio único', () => {
    it('409 «El subdominio ya está registrado»', async () => {
      const datos = datosEmpresa();
      await postEmpresa(datos).expect(201);
      const res = await postEmpresa({ ...datosEmpresa(), subdominio: datos.subdominio }).expect(
        409,
      );
      expect(res.body.message).toBe('El subdominio ya está registrado');
    });
  });

  describe('CP-010 D3 · tamaño del logo', () => {
    it('2 MB exactos → 201', async () => {
      await postEmpresa(datosEmpresa(), {
        buffer: pngDeTamano(MB2),
        nombre: 'logo.png',
        tipo: 'image/png',
      }).expect(201);
    });
    it('2 MB + 1 byte → 400 «El logo no puede superar los 2 MB»', async () => {
      const res = await postEmpresa(datosEmpresa(), {
        buffer: pngDeTamano(MB2 + 1),
        nombre: 'logo.png',
        tipo: 'image/png',
      }).expect(400);
      expect(res.body.message).toBe('El logo no puede superar los 2 MB');
    });
    it('más de 4 MB → rechazado por multer (413) sin crear la empresa', async () => {
      const datos = datosEmpresa();
      const res = await postEmpresa(datos, {
        buffer: pngDeTamano(MB2 * 2 + 1),
        nombre: 'logo.png',
        tipo: 'image/png',
      });
      expect(res.status).toBe(413);
      // Se registra el mensaje real para el informe (no lo exige el ticket).
      console.log(`[CP-010] mensaje 413: ${JSON.stringify(res.body.message)}`);
      expect(await prisma.empresa.count({ where: { ruc: datos.ruc } })).toBe(0);
    });
  });

  describe('CP-011 D3 · tipo y contenido del logo', () => {
    it('sin logo → 400 «El logo es obligatorio»', async () => {
      const res = await postEmpresa(datosEmpresa(), null).expect(400);
      expect(res.body.message).toBe('El logo es obligatorio');
    });
    it('JPG renombrado a .png → 400 «El logo debe ser una imagen PNG o SVG»', async () => {
      const res = await postEmpresa(datosEmpresa(), {
        buffer: JPG_FALSO,
        nombre: 'logo.png',
        tipo: 'image/png',
      }).expect(400);
      expect(res.body.message).toBe('El logo debe ser una imagen PNG o SVG');
    });
    it.each([
      ['<script>', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'],
      ['onload=', '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>'],
      [
        'javascript:',
        '<svg xmlns="http://www.w3.org/2000/svg"><a href="javascript:alert(1)"><text>x</text></a></svg>',
      ],
      [
        '<foreignObject>',
        '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><iframe src="x"/></foreignObject></svg>',
      ],
    ])('SVG con %s → 400', async (_n, svg) => {
      const res = await postEmpresa(datosEmpresa(), {
        buffer: Buffer.from(svg),
        nombre: 'logo.svg',
        tipo: 'image/svg+xml',
      });
      expect(res.status).toBe(400);
      expect(res.body.message).toBe('El SVG contiene scripts o contenido activo no permitido');
    });
    it('OBS-02 · javascript: con entidades (&#106;) ahora se rechaza', async () => {
      const svg =
        '<svg xmlns="http://www.w3.org/2000/svg"><a href="&#106;avascript:alert(1)"><text>x</text></a></svg>';
      const res = await postEmpresa(datosEmpresa(), {
        buffer: Buffer.from(svg),
        nombre: 'logo.svg',
        tipo: 'image/svg+xml',
      });
      expect(res.status).toBe(400); // desde c40293af el filtro sí decodifica entidades
    });
    it('campo no permitido (estado=SUSPENDIDA) en el alta → 400', async () => {
      const res = await postEmpresa({ ...datosEmpresa(), estado: 'SUSPENDIDA' }).expect(400);
      expect(JSON.stringify(res.body.message)).toContain('estado');
    });
  });

  describe('CP-012 D3 · el logo se sirve con cabeceras de seguridad', () => {
    it('GET logoUrl → 200 image/png, CSP y nosniff; sin path traversal', async () => {
      const creada = await postEmpresa(datosEmpresa(), {
        buffer: PNG_1X1,
        nombre: '../../evil.png',
        tipo: 'image/png',
      }).expect(201);
      expect(creada.body.logoUrl).toBe(`/api/uploads/logos/${creada.body.id}.png`);
      const logo = await http().get(creada.body.logoUrl).expect(200);
      expect(logo.headers['content-type']).toContain('image/png');
      expect(logo.headers['content-security-policy']).toContain("default-src 'none'");
      expect(logo.headers['x-content-type-options']).toBe('nosniff');
    });
    it('SVG servido con CSP que bloquea scripts', async () => {
      const creada = await postEmpresa(datosEmpresa(), {
        buffer: SVG_LIMPIO,
        nombre: 'l.svg',
        tipo: 'image/svg+xml',
      }).expect(201);
      const logo = await http().get(creada.body.logoUrl).expect(200);
      expect(logo.headers['content-type']).toContain('image/svg+xml');
      expect(logo.headers['content-security-policy']).toContain("default-src 'none'");
    });
  });

  describe('CP-013 CA3 · se crea el primer administrador con contraseña temporal', () => {
    it('201: rol ADMINISTRADOR_EMPRESA, ligado a la empresa, debe cambiarla y solo el hash en BD', async () => {
      const { empresa, admin } = await crearEmpresaConAdmin();
      expect(admin.usuario).toMatchObject({
        empresaId: empresa.id,
        rol: 'ADMINISTRADOR_EMPRESA',
        debeCambiarPassword: true,
      });
      expect(admin.passwordTemporal).toMatch(/^[A-HJ-NP-Za-km-z2-9]{12}$/);
      const bd = await prisma.usuario.findUniqueOrThrow({ where: { id: admin.usuario.id } });
      expect(bd.empresaId).toBe(empresa.id);
      expect(bd.passwordHash).not.toContain(admin.passwordTemporal);
      expect(bd.passwordHash).toMatch(/^\$argon2id\$/);
      const lista = await http().get('/api/empresas').set('Cookie', cookieSuper).expect(200);
      const fila = (
        lista.body as Array<{ id: string; administrador: { email: string } | null }>
      ).find((e) => e.id === empresa.id);
      expect(fila?.administrador?.email).toBe(admin.usuario.email);
      expect(JSON.stringify(lista.body)).not.toContain(admin.passwordTemporal);
    });
    it('las contraseñas temporales no se repiten', async () => {
      const a = await crearEmpresaConAdmin();
      const b = await crearEmpresaConAdmin();
      expect(a.admin.passwordTemporal).not.toBe(b.admin.passwordTemporal);
    });
  });

  describe('CP-014 CA3 · reglas del alta del administrador', () => {
    it('segundo administrador → 409 «La empresa ya tiene un administrador»', async () => {
      const { empresa } = await crearEmpresaConAdmin();
      const res = await http()
        .post(`/api/empresas/${empresa.id}/administrador`)
        .set('Cookie', cookieSuper)
        .send({ nombres: 'Otro', numeroDocumento: '69999999', apellidos: 'Admin', email: 'otro@qa-hu01.test' })
        .expect(409);
      expect(res.body.message).toBe('La empresa ya tiene un administrador');
    });
    it('empresa inexistente → 404; id no UUID → 400; correo inválido → 400', async () => {
      const cuerpo = { nombres: 'A', numeroDocumento: '69999999', apellidos: 'B', email: 'a@qa-hu01.test' };
      await http()
        .post('/api/empresas/7b0c2f9e-1d3a-4c5b-9e8f-0a1b2c3d4e5f/administrador')
        .set('Cookie', cookieSuper)
        .send(cuerpo)
        .expect(404);
      await http()
        .post('/api/empresas/123/administrador')
        .set('Cookie', cookieSuper)
        .send(cuerpo)
        .expect(400);
      const creada = await postEmpresa(datosEmpresa()).expect(201);
      await http()
        .post(`/api/empresas/${creada.body.id}/administrador`)
        .set('Cookie', cookieSuper)
        .send({ ...cuerpo, email: 'no-es-correo' })
        .expect(400);
    });
  });

  describe('CP-015 CA3/D2 · el administrador queda solo en la empresa de la ruta', () => {
    it.each([['empresaId'], ['rol']])('%s en el body → 400 y no se crea usuario', async (campo) => {
      const otra = await postEmpresa(datosEmpresa()).expect(201);
      const creada = await postEmpresa(datosEmpresa()).expect(201);
      const valor = campo === 'empresaId' ? otra.body.id : 'SUPERADMIN';
      await http()
        .post(`/api/empresas/${creada.body.id}/administrador`)
        .set('Cookie', cookieSuper)
        .send({ nombres: 'X', numeroDocumento: '69999999', apellidos: 'Y', email: 'x@qa-hu01.test', [campo]: valor })
        .expect(400);
      expect(
        await prisma.usuario.count({
          where: { empresaId: { in: [creada.body.id, otra.body.id] } },
        }),
      ).toBe(0);
    });
  });

  describe('CP-016 D2 · aislamiento entre empresas', () => {
    it('el admin de A inicia sesión en A y no ve empresas ni usuarios de B', async () => {
      const A = await crearEmpresaConAdmin();
      const B = await crearEmpresaConAdmin();
      const { res, cookie } = await login(
        A.admin.usuario.usuario,
        A.admin.passwordTemporal,
        A.datos.subdominio,
      );
      expect(res.status).toBe(200);
      expect(res.body.user.debeCambiarPassword).toBe(true);

      // No puede usar endpoints del superadmin
      await http().get('/api/empresas').set('Cookie', cookie).expect(403);
      await http()
        .post(`/api/empresas/${B.empresa.id}/administrador`)
        .set('Cookie', cookie)
        .send({ nombres: 'X', numeroDocumento: '69999999', apellidos: 'Y', email: 'x2@qa-hu01.test' })
        .expect(403);

      // Montaje: la clave temporal bloquea el resto hasta cambiarla (db91f9ea).
      await prisma.usuario.update({ where: { id: A.admin.usuario.id }, data: { debeCambiarPassword: false } });
      // Su listado de usuarios solo trae usuarios de A
      // HU-10 exige al menos un filtro: los dos admins se llaman «Ana»
      const usuarios = await http()
        .get('/api/usuarios?nombre=Ana')
        .set('Cookie', cookie)
        .expect(200);
      const items = usuarios.body.items as Array<{ id: string }>;
      expect(items.map((u) => u.id)).toContain(A.admin.usuario.id);
      expect(items.map((u) => u.id)).not.toContain(B.admin.usuario.id);

      // La contraseña de A no abre la empresa B
      const cruzado = await login(
        A.admin.usuario.usuario,
        A.admin.passwordTemporal,
        B.datos.subdominio,
      );
      expect(cruzado.res.status).toBe(401);
    });
  });

  describe('CP-018 · solo el SUPERADMIN usa los endpoints de HU-01', () => {
    it('sin sesión → 401 en listar, crear y crear administrador', async () => {
      await http().get('/api/empresas').expect(401);
      await postEmpresa(datosEmpresa(), undefined, '').expect(401);
      await http()
        .post('/api/empresas/7b0c2f9e-1d3a-4c5b-9e8f-0a1b2c3d4e5f/administrador')
        .send({})
        .expect(401);
    });
    it('con sesión de ADMINISTRADOR_EMPRESA → 403 al crear empresa', async () => {
      const A = await crearEmpresaConAdmin();
      const { cookie } = await login(
        A.admin.usuario.usuario,
        A.admin.passwordTemporal,
        A.datos.subdominio,
      );
      await postEmpresa(datosEmpresa(), undefined, cookie).expect(403);
    });
  });
});
