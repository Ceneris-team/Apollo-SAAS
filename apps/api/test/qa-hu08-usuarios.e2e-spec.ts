/**
 * QA · APO-38 · HU-08 Crear un usuario.
 * Pruebas de API contra la app real (prefijo /api, ValidationPipe global,
 * guard de sesión) y PostgreSQL local.
 *
 * Requiere: BD migrada (apps/api/.env) y el superadmin QA de .env.qa.credentials
 * (QA_EMAIL / QA_PASSWORD en la raíz del repo). Los datos usan el subdominio
 * `qa-hu08-*` y se borran en afterAll.
 *
 * Ejecutar desde apps/api:
 *   node --experimental-vm-modules node_modules/jest/bin/jest.js --config test/jest-qa.json --runInBand test/qa-hu08-usuarios.e2e-spec.ts
 */
import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { readFileSync } from 'node:fs';
import { unlink } from 'node:fs/promises';
import { join } from 'node:path';
import request from 'supertest';
import '../src/bigint-json';
import { AppModule } from '../src/app.module';
import { rucValido } from '../src/empresas/ruc';
import { LOGOS_DIR } from '../src/empresas/empresas.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { MSJ_EMAIL_DUPLICADO, MSJ_USUARIO_DUPLICADO } from '../src/usuarios/usuarios.service';

const PREFIJO_SUB = 'qa-hu08-';
const MSJ_DNI_DUP = 'El DNI ya está registrado en tu empresa';
const MSJ_CE_DUP = 'El carné de extranjería ya está registrado en tu empresa';
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

function credencialesQa() {
  const ruta = join(__dirname, '..', '..', '..', '.env.qa.credentials');
  const texto = readFileSync(ruta, 'utf8');
  const valor = (k: string) => new RegExp(`^${k}=(.*)$`, 'm').exec(texto)?.[1]?.trim() ?? '';
  return { email: valor('QA_EMAIL'), password: valor('QA_PASSWORD') };
}

let secuencia = 0;
const sello = Date.now().toString().slice(-5);
let dniSec = 0;
const nuevoDni = () =>
  String(40000000 + Number(sello) * 10 + ++dniSec)
    .padStart(8, '0')
    .slice(-8);

interface Empresa {
  id: string;
  subdominio: string;
  cookieAdmin: string;
  adminId: string;
  sedeId: string;
  areaId: string;
  puestoId: string;
}

describe('QA APO-38 HU-08 · Crear un usuario (API)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let cookieSuper: string;
  let A: Empresa;
  let B: Empresa;

  const http = () => request(app.getHttpServer());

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

  async function crearEmpresa(): Promise<Empresa> {
    secuencia++;
    const n = `${sello}${String(secuencia).padStart(4, '0')}`.slice(-9);
    const subdominio = `${PREFIJO_SUB}${sello}-${secuencia}`;
    const empresa = (
      await http()
        .post('/api/empresas')
        .set('Cookie', cookieSuper)
        .field('razonSocial', `QA HU08 Empresa ${secuencia} S.A.C.`)
        .field('ruc', [...'0123456789'].map((d) => `20${n.slice(-8)}${d}`).find(rucValido)!)
        .field('subdominio', subdominio)
        .attach('logo', PNG_1X1, { filename: 'logo.png', contentType: 'image/png' })
        .expect(201)
    ).body;
    const admin = (
      await http()
        .post(`/api/empresas/${empresa.id}/administrador`)
        .set('Cookie', cookieSuper)
        .send({
          nombres: 'Ana',
          apellidos: `Admin ${secuencia}`,
          email: `admin${secuencia}@qa-hu08.test`,
          numeroDocumento: nuevoDni(),
        })
        .expect(201)
    ).body;
    // HU-06: la contraseña temporal solo permite cambiarla.
    const temporal = await login(admin.usuario.usuario, admin.passwordTemporal, subdominio);
    expect(temporal.res.status).toBe(200);
    const nueva = `Qa-${admin.passwordTemporal}-1a`;
    await http()
      .post('/api/auth/cambiar-password')
      .set('Cookie', temporal.cookie)
      .send({ passwordActual: admin.passwordTemporal, passwordNueva: nueva })
      .expect(200);
    const { res, cookie } = await login(admin.usuario.usuario, nueva, subdominio);
    expect(res.status).toBe(200);
    const [sede, area] = await Promise.all([
      prisma.sede.create({ data: { empresaId: empresa.id, nombre: 'Sede QA' } }),
      prisma.area.create({ data: { empresaId: empresa.id, nombre: 'Área QA' } }),
    ]);
    const puesto = await prisma.puesto.create({
      data: { empresaId: empresa.id, areaId: area.id, nombre: 'Puesto QA' },
    });
    return {
      id: empresa.id,
      subdominio,
      cookieAdmin: cookie,
      adminId: admin.usuario.id,
      sedeId: sede.id,
      areaId: area.id,
      puestoId: puesto.id,
    };
  }

  type Cuerpo = Record<string, unknown> & {
    usuario: string;
    numeroDocumento: string;
    email?: string;
  };
  const cuerpo = (E: Empresa, extra: Record<string, unknown> = {}): Cuerpo => ({
    nombres: 'Luis Alberto',
    apellidos: 'Quispe Mamani',
    tipoDocumento: 'DNI',
    numeroDocumento: nuevoDni(),
    usuario: `u${sello}${++secuencia}`,
    rol: 'TRABAJADOR',
    sedeId: E.sedeId,
    areaId: E.areaId,
    puestoId: E.puestoId,
    ...extra,
  });
  const crear = (E: Empresa, body: object, cookie = E.cookieAdmin) =>
    http().post('/api/usuarios').set('Cookie', cookie).send(body);
  const sugerir = (E: Empresa, nombres: string, apellidos: string, cookie = E.cookieAdmin) =>
    http().get('/api/usuarios/sugerir').query({ nombres, apellidos }).set('Cookie', cookie);
  const filas = (empresaId: string, numeroDocumento: string) =>
    prisma.usuario.count({ where: { empresaId, numeroDocumento } });

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const nest = modulo.createNestApplication<NestExpressApplication>();
    nest.setGlobalPrefix('api');
    nest.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await nest.init();
    app = nest;
    prisma = app.get(PrismaService);

    const { email, password } = credencialesQa();
    const { res, cookie } = await login(email.split('@')[0], password);
    expect(res.status).toBe(200);
    cookieSuper = cookie;
    A = await crearEmpresa();
    B = await crearEmpresa();
  });

  afterAll(async () => {
    const empresas = await prisma.empresa.findMany({
      where: { subdominio: { startsWith: PREFIJO_SUB } },
      select: { id: true, logoUrl: true },
    });
    const ids = empresas.map((e) => e.id);
    await prisma.sesion.deleteMany({ where: { empresaId: { in: ids } } });
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        'ALTER TABLE "auditoria_empresas" DISABLE TRIGGER auditoria_empresas_sin_cambios',
      );
      await tx.auditoriaEmpresa.deleteMany({ where: { empresaId: { in: ids } } });
      await tx.$executeRawUnsafe(
        'ALTER TABLE "auditoria_empresas" ENABLE TRIGGER auditoria_empresas_sin_cambios',
      );
    });
    await prisma.usuario.deleteMany({ where: { empresaId: { in: ids } } });
    await prisma.sede.deleteMany({ where: { empresaId: { in: ids } } });
    await prisma.puesto.deleteMany({ where: { empresaId: { in: ids } } });
    await prisma.area.deleteMany({ where: { empresaId: { in: ids } } });
    await prisma.empresa.deleteMany({ where: { id: { in: ids } } });
    await prisma.intentoLogin.deleteMany({ where: { claveEmpresa: { startsWith: PREFIJO_SUB } } });
    for (const e of empresas) {
      const nombre = e.logoUrl?.split('/').pop();
      if (nombre) await unlink(join(LOGOS_DIR, nombre)).catch(() => undefined);
    }
    expect(await prisma.empresa.count({ where: { subdominio: { startsWith: PREFIJO_SUB } } })).toBe(
      0,
    );
    await app.close();
  });

  describe('CP-039 CA1 · alta con DNI válido', () => {
    it('201, contraseña temporal, debe cambiarla, solo hash en BD y empresa de la sesión', async () => {
      const body = cuerpo(A);
      const res = await crear(A, body);
      expect({ status: res.status, message: res.body.message }).toMatchObject({ status: 201 });
      const { usuario, passwordTemporal } = res.body;
      expect(typeof passwordTemporal).toBe('string');
      expect(passwordTemporal.length).toBeGreaterThanOrEqual(8);
      expect(usuario).toMatchObject({
        usuario: body.usuario,
        numeroDocumento: body.numeroDocumento,
        tipoDocumento: 'DNI',
        rol: 'TRABAJADOR',
        activo: true,
        debeCambiarPassword: true,
        sede: { id: A.sedeId },
        area: { id: A.areaId },
        puesto: { id: A.puestoId },
      });
      expect(usuario.passwordHash).toBeUndefined();
      const bd = await prisma.usuario.findUniqueOrThrow({ where: { id: usuario.id } });
      expect(bd.empresaId).toBe(A.id);
      expect(bd.passwordHash).toMatch(/^\$argon2id\$/);
      expect(bd.passwordHash).not.toContain(passwordTemporal);
    });
  });

  describe('CP-040 CA1/D1 · alta con carné de extranjería y sin correo', () => {
    it('201 con CE de 9 y de 12 caracteres; correo null', async () => {
      for (const ce of [`C${sello}123`.slice(0, 9), `X${sello}ABCDEF`.slice(0, 12)]) {
        const res = await crear(A, cuerpo(A, { tipoDocumento: 'CE', numeroDocumento: ce })).expect(
          201,
        );
        expect(res.body.usuario).toMatchObject({
          tipoDocumento: 'CE',
          numeroDocumento: ce,
          email: null,
        });
      }
    });
  });

  describe('CP-041 CA1 · el recién creado se muestra en el listado', () => {
    it('GET /usuarios lo devuelve sin hash ni contraseña', async () => {
      const body = cuerpo(A, { email: `listado${sello}@qa-hu08.test` });
      const { passwordTemporal } = (await crear(A, body).expect(201)).body;
      const lista = await http()
        .get('/api/usuarios')
        .query({ documento: body.numeroDocumento })
        .set('Cookie', A.cookieAdmin)
        .expect(200);
      expect(lista.body.total).toBe(1);
      expect(lista.body.items[0]).toMatchObject({
        usuario: body.usuario,
        numeroDocumento: body.numeroDocumento,
      });
      const texto = JSON.stringify(lista.body);
      expect(texto).not.toContain('passwordHash');
      expect(texto).not.toContain(passwordTemporal);
    });
  });

  describe('CP-042 CA1/D2 · la contraseña temporal da acceso y no se vuelve a entregar', () => {
    it('login 200 con usuario + subdominio; la clave no aparece en otras respuestas', async () => {
      const body = cuerpo(A, { rol: 'SUPERVISOR' });
      const { passwordTemporal } = (await crear(A, body).expect(201)).body;
      const { res, cookie } = await login(body.usuario, passwordTemporal, A.subdominio);
      expect(res.status).toBe(200);
      expect(res.body.user).toMatchObject({
        username: body.usuario,
        role: 'SUPERVISOR',
        debeCambiarPassword: true,
      });
      const me = await http().get('/api/auth/me').set('Cookie', cookie);
      expect(JSON.stringify(me.body)).not.toContain(passwordTemporal);
      const lista = await http()
        .get('/api/usuarios')
        .query({ nombre: 'Quispe' })
        .set('Cookie', A.cookieAdmin)
        .expect(200);
      expect(JSON.stringify(lista.body)).not.toContain(passwordTemporal);
      // Otra clave incorrecta no entra (la temporal es la única válida).
      expect((await login(body.usuario, `${passwordTemporal}x`, A.subdominio)).res.status).toBe(
        401,
      );
    });
  });

  describe('CP-043 CA1 · obligatorios', () => {
    it.each([
      ['nombres vacío', { nombres: '' }, 'Los nombres son obligatorios'],
      ['nombres solo espacios', { nombres: '   ' }, 'Los nombres son obligatorios'],
      ['apellidos vacío', { apellidos: '' }, 'Los apellidos son obligatorios'],
      ['documento vacío', { numeroDocumento: '' }, 'El número de documento es obligatorio'],
      ['tipo inválido', { tipoDocumento: 'PAS' }, 'El tipo de documento debe ser DNI o CE'],
      ['sin sede', { sedeId: undefined }, 'Selecciona una sede'],
      ['sin área', { areaId: undefined }, 'Selecciona un área'],
      ['sin puesto', { puestoId: undefined }, 'Selecciona un puesto'],
      ['sin rol', { rol: undefined }, 'El rol debe ser Supervisor o Trabajador'],
      ['correo inválido', { email: 'no-es-correo' }, 'El correo no es válido'],
    ])('%s → 400', async (_caso, extra, mensaje) => {
      const body = cuerpo(A, extra);
      const res = await crear(A, body).expect(400);
      expect(JSON.stringify(res.body.message)).toContain(mensaje);
      expect(
        await prisma.usuario.count({ where: { empresaId: A.id, usuario: body.usuario } }),
      ).toBe(0);
    });
  });

  describe('CP-044 D1 · DNI de 8 dígitos', () => {
    it.each(['1234567', '123456789', '1234567A', '1234 567', '12.34567'])(
      'DNI "%s" → 400',
      async (dni) => {
        const res = await crear(A, cuerpo(A, { numeroDocumento: dni })).expect(400);
        expect(JSON.stringify(res.body.message)).toContain('El DNI debe tener 8 dígitos');
      },
    );
    it('8 dígitos con ceros iniciales y espacios alrededor → 201 sin espacios', async () => {
      const dni = `00${sello}9`.slice(0, 8);
      const res = await crear(A, cuerpo(A, { numeroDocumento: ` ${dni} ` })).expect(201);
      expect(res.body.usuario.numeroDocumento).toBe(dni);
    });
  });

  describe('CP-045 D1 · carné de extranjería alternativo', () => {
    it.each(['C1234567', 'C123456789012', 'C1234-5678', 'C1234 5678'])(
      'CE "%s" → 400',
      async (ce) => {
        const res = await crear(A, cuerpo(A, { tipoDocumento: 'CE', numeroDocumento: ce })).expect(
          400,
        );
        expect(JSON.stringify(res.body.message)).toContain(
          'El carné de extranjería debe tener de 9 a 12 caracteres alfanuméricos',
        );
      },
    );
    it('minúsculas se guardan en mayúsculas', async () => {
      const ce = `ce${sello}xyz`.slice(0, 10);
      const res = await crear(A, cuerpo(A, { tipoDocumento: 'CE', numeroDocumento: ce })).expect(
        201,
      );
      expect(res.body.usuario.numeroDocumento).toBe(ce.toUpperCase());
    });
  });

  describe('CP-046 CA2 · DNI duplicado en la misma empresa', () => {
    it('409 con el aviso y sin crear fila; también para CE (incluso en minúsculas)', async () => {
      const dni = nuevoDni();
      await crear(A, cuerpo(A, { numeroDocumento: dni })).expect(201);
      const res = await crear(A, cuerpo(A, { numeroDocumento: dni })).expect(409);
      expect(res.body.message).toBe(MSJ_DNI_DUP);
      expect(await filas(A.id, dni)).toBe(1);

      const ce = `D${sello}777`.slice(0, 9);
      await crear(A, cuerpo(A, { tipoDocumento: 'CE', numeroDocumento: ce })).expect(201);
      const res2 = await crear(
        A,
        cuerpo(A, { tipoDocumento: 'CE', numeroDocumento: ce.toLowerCase() }),
      ).expect(409);
      expect(res2.body.message).toBe(MSJ_CE_DUP);
    });
  });

  describe('CP-047 CA2 · el mismo DNI en otra empresa sí se permite', () => {
    it('201 en B con un DNI que ya existe en A', async () => {
      const dni = nuevoDni();
      await crear(A, cuerpo(A, { numeroDocumento: dni })).expect(201);
      await crear(B, cuerpo(B, { numeroDocumento: dni })).expect(201);
      expect(await filas(A.id, dni)).toBe(1);
      expect(await filas(B.id, dni)).toBe(1);
    });
  });

  describe('CP-048 CA2 · altas simultáneas con el mismo DNI', () => {
    it('5 POST en paralelo → 1 creado y 4 × 409 con el aviso del DNI', async () => {
      const dni = nuevoDni();
      const respuestas = await Promise.all(
        Array.from({ length: 5 }, () => crear(A, cuerpo(A, { numeroDocumento: dni }))),
      );
      const estados = respuestas.map((r) => r.status).sort();
      expect(estados).toEqual([201, 409, 409, 409, 409]);
      for (const r of respuestas.filter((x) => x.status === 409))
        expect(r.body.message).toBe(MSJ_DNI_DUP);
      expect(await filas(A.id, dni)).toBe(1);
    });
    it('5 POST en paralelo con el mismo usuario → 1 creado y 4 × 409 con el aviso del usuario', async () => {
      const usuario = `carrera${sello}`;
      const respuestas = await Promise.all(
        Array.from({ length: 5 }, () => crear(A, cuerpo(A, { usuario }))),
      );
      expect(respuestas.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409]);
      for (const r of respuestas.filter((x) => x.status === 409))
        expect(r.body.message).toBe(MSJ_USUARIO_DUPLICADO);
    });
  });

  describe('CP-049 CA2 · usuario o correo duplicados en la empresa', () => {
    it('409 por usuario (sin importar mayúsculas) y por correo', async () => {
      const base = cuerpo(A, { email: `dup${sello}@qa-hu08.test` });
      await crear(A, base).expect(201);
      const r1 = await crear(A, cuerpo(A, { usuario: base.usuario.toUpperCase() })).expect(409);
      expect(r1.body.message).toBe(MSJ_USUARIO_DUPLICADO);
      const r2 = await crear(A, cuerpo(A, { email: `DUP${sello}@qa-hu08.test` })).expect(409);
      expect(r2.body.message).toBe(MSJ_EMAIL_DUPLICADO);
      // En otra empresa el mismo usuario y correo son válidos.
      await crear(B, cuerpo(B, { usuario: base.usuario, email: base.email })).expect(201);
    });
  });

  describe('CP-050 CA3 · sugerencia de usuario único', () => {
    it('jperez → jperezr → juan.perez → jperez2 según lo ocupado en la empresa', async () => {
      const E = await crearEmpresa();
      const esperado = ['jperez', 'jperezr', 'juan.perez', 'jperez2', 'jperez3'];
      for (const u of esperado) {
        const s = await sugerir(E, 'Juan Carlos', 'Pérez Rojas').expect(200);
        expect(s.body.usuario).toBe(u);
        await crear(
          E,
          cuerpo(E, { nombres: 'Juan Carlos', apellidos: 'Pérez Rojas', usuario: s.body.usuario }),
        ).expect(201);
      }
    });
    it('sin tildes ni ñ y en minúsculas', async () => {
      expect((await sugerir(A, 'Íñigo', 'Ñaupari Ávila').expect(200)).body.usuario).toBe(
        'inaupari',
      );
      expect((await sugerir(A, 'JOSÉ', 'MUÑOZ').expect(200)).body.usuario).toBe('jmunoz');
    });
    it('solo cuenta los usuarios de la propia empresa', async () => {
      const E = await crearEmpresa();
      const F = await crearEmpresa();
      await crear(E, cuerpo(E, { usuario: 'mrojas' })).expect(201);
      // Con un solo apellido no hay variante con la inicial del segundo: sigue nombre.apellido.
      expect((await sugerir(E, 'María', 'Rojas').expect(200)).body.usuario).toBe('maria.rojas');
      expect((await sugerir(F, 'María', 'Rojas').expect(200)).body.usuario).toBe('mrojas');
    });
    it('la sugerencia siempre cumple el formato de usuario', async () => {
      const casos: [string, string][] = [
        ['Li', 'O'],
        ['A', 'B'],
        ['María José', 'De la Cruz Huamán'],
        ['---', '!!!'],
        ['N'.repeat(120), 'P'.repeat(120)],
      ];
      for (const [n, a] of casos) {
        const s = (await sugerir(A, n, a).expect(200)).body.usuario as string;
        expect(s).toMatch(/^[a-z0-9](?:[a-z0-9._-]{1,48})[a-z0-9]$/);
        console.log(`[CP-050] sugerencia para "${n.slice(0, 20)}" "${a.slice(0, 20)}" → ${s}`);
      }
    });
  });

  describe('CP-051 CA3 · la sugerencia es editable', () => {
    it('se crea con un usuario distinto al sugerido y se valida su formato', async () => {
      const sugerido = (await sugerir(A, 'Rosa', 'Flores').expect(200)).body.usuario;
      const propio = `rosa.flores_${sello}`;
      expect(propio).not.toBe(sugerido);
      const res = await crear(
        A,
        cuerpo(A, { nombres: 'Rosa', apellidos: 'Flores', usuario: propio }),
      ).expect(201);
      expect(res.body.usuario.usuario).toBe(propio);
      for (const malo of [
        'ab',
        'rosa flores',
        '.rosa',
        'rosa.',
        'rosa@flores',
        'ñandu',
        'x'.repeat(51),
      ]) {
        const r = await crear(A, cuerpo(A, { usuario: malo })).expect(400);
        expect(JSON.stringify(r.body.message)).toContain(
          'El usuario debe tener de 3 a 50 caracteres',
        );
      }
    });
  });

  describe('CP-052 Seguridad · solo el Administrador de empresa', () => {
    it('sin sesión 401; Superadmin, Supervisor y Trabajador 403 en crear y sugerir', async () => {
      await http().post('/api/usuarios').send(cuerpo(A)).expect(401);
      await http().get('/api/usuarios/sugerir').query({ nombres: 'a', apellidos: 'b' }).expect(401);

      const cookies: string[] = [cookieSuper];
      for (const rol of ['SUPERVISOR', 'TRABAJADOR']) {
        const body = cuerpo(A, { rol });
        const { passwordTemporal } = (await crear(A, body).expect(201)).body;
        const { cookie } = await login(body.usuario, passwordTemporal, A.subdominio);
        expect(cookie).not.toBe('');
        cookies.push(cookie);
      }
      for (const c of cookies) {
        const antes = await prisma.usuario.count({ where: { empresaId: A.id } });
        await crear(A, cuerpo(A), c).expect(403);
        await sugerir(A, 'Juan', 'Pérez', c).expect(403);
        expect(await prisma.usuario.count({ where: { empresaId: A.id } })).toBe(antes);
      }
    });
  });

  describe('CP-053 Seguridad · sin escalar rol ni colar campos', () => {
    it.each(['ADMINISTRADOR_EMPRESA', 'SUPERADMIN', 'trabajador', ''])(
      'rol "%s" → 400',
      async (rol) => {
        const res = await crear(A, cuerpo(A, { rol })).expect(400);
        expect(JSON.stringify(res.body.message)).toContain(
          'El rol debe ser Supervisor o Trabajador',
        );
      },
    );
    it.each([
      ['empresaId', () => ({ empresaId: B.id })],
      ['activo', () => ({ activo: false })],
      ['debeCambiarPassword', () => ({ debeCambiarPassword: false })],
      ['passwordHash', () => ({ passwordHash: 'x' })],
      ['password', () => ({ password: 'Clave12345!' })],
    ])('campo extra %s → 400 y no se crea', async (_c, extra) => {
      const body = cuerpo(A, extra());
      await crear(A, body).expect(400);
      expect(await prisma.usuario.count({ where: { usuario: body.usuario } })).toBe(0);
    });
  });

  describe('CP-054 Aislamiento · catálogos de otra empresa', () => {
    it.each([
      ['sedeId', 'La sede seleccionada no existe en tu empresa'],
      ['areaId', 'El área seleccionada no existe en tu empresa'],
      ['puestoId', 'El puesto seleccionado no existe en tu empresa'],
    ] as const)('%s de B usado por el admin de A → 400 sin crear', async (campo, mensaje) => {
      const body = cuerpo(A, { [campo]: B[campo] });
      const res = await crear(A, body).expect(400);
      expect(res.body.message).toBe(mensaje);
      expect(await prisma.usuario.count({ where: { usuario: body.usuario } })).toBe(0);
    });
  });
});
