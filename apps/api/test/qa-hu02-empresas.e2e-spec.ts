/**
 * QA · APO-7 · HU-02 Suspender o reactivar una empresa.
 * Pruebas de API contra la app real (prefijo /api, ValidationPipe global,
 * guard de sesión) y PostgreSQL local.
 *
 * Requiere: BD migrada (apps/api/.env) y el superadmin QA de .env.qa.credentials
 * (QA_EMAIL / QA_PASSWORD en la raíz del repo). Los datos usan el subdominio
 * `qa-hu02-*` y se borran en afterAll.
 *
 * Ejecutar desde apps/api (mismo entorno que qa-hu01):
 *   node --experimental-vm-modules node_modules/jest/bin/jest.js --config test/jest-qa.json --runInBand test/qa-hu02-empresas.e2e-spec.ts
 */
import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { unlink } from 'node:fs/promises';
import { join } from 'node:path';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { MSJ_CREDENCIALES, MSJ_EMPRESA_SUSPENDIDA } from '../src/auth/mensajes';
import {
  LOGOS_DIR,
  MSJ_YA_ACTIVA,
  MSJ_YA_SUSPENDIDA,
} from '../src/empresas/empresas.service';
import { PrismaService } from '../src/prisma/prisma.service';

const PREFIJO_SUB = 'qa-hu02-';
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

function credencialesQa() {
  const ruta = join(__dirname, '..', '..', '..', '.env.qa.credentials');
  const texto = readFileSync(ruta, 'utf8');
  const valor = (k: string) =>
    new RegExp(`^${k}=(.*)$`, 'm').exec(texto)?.[1]?.trim() ?? '';
  return { email: valor('QA_EMAIL'), password: valor('QA_PASSWORD') };
}

let secuencia = 0;
const sello = Date.now().toString().slice(-5);
function datosEmpresa() {
  secuencia++;
  const n = `${sello}${String(secuencia).padStart(4, '0')}`.slice(-9);
  return {
    razonSocial: `QA HU02 Empresa ${secuencia} S.A.C.`,
    ruc: `20${n}`,
    subdominio: `${PREFIJO_SUB}${sello}-${secuencia}`,
  };
}

describe('QA APO-7 HU-02 · Suspender o reactivar empresa (API)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let cookieSuper: string;
  let superId: string;

  const http = () => request(app.getHttpServer());

  async function login(usuario: string, password: string, subdominio?: string) {
    const res = await http()
      .post('/api/auth/login')
      .send(
        subdominio ? { usuario, password, subdominio } : { usuario, password },
      );
    const cookie = ([] as string[])
      .concat(res.headers['set-cookie'] ?? [])
      .map((c) => c.split(';')[0])
      .find((c) => c.startsWith('apollo_session='));
    return { res, cookie: cookie ?? '' };
  }

  /** Empresa con logo, administrador y un trabajador (catálogos sembrados por Prisma). */
  async function crearEmpresaCompleta() {
    const datos = datosEmpresa();
    const empresa = (
      await http()
        .post('/api/empresas')
        .set('Cookie', cookieSuper)
        .field('razonSocial', datos.razonSocial)
        .field('ruc', datos.ruc)
        .field('subdominio', datos.subdominio)
        .attach('logo', PNG_1X1, {
          filename: 'logo.png',
          contentType: 'image/png',
        })
        .expect(201)
    ).body;
    const admin = (
      await http()
        .post(`/api/empresas/${empresa.id}/administrador`)
        .set('Cookie', cookieSuper)
        .send({
          nombres: 'Ana',
          apellidos: `Prueba ${secuencia}`,
          email: `admin${secuencia}@qa-hu02.test`,
        })
        .expect(201)
    ).body;
    const adminLogin = await login(
      admin.usuario.usuario,
      admin.passwordTemporal,
      datos.subdominio,
    );
    expect(adminLogin.res.status).toBe(200);

    const [sede, area, puesto] = await Promise.all([
      prisma.sede.create({
        data: { empresaId: empresa.id, nombre: 'Sede QA' },
      }),
      prisma.area.create({
        data: { empresaId: empresa.id, nombre: 'Área QA' },
      }),
      prisma.puesto.create({
        data: { empresaId: empresa.id, nombre: 'Puesto QA' },
      }),
    ]);
    const trabajador = (
      await http()
        .post('/api/usuarios')
        .set('Cookie', adminLogin.cookie)
        .send({
          nombres: 'Luis',
          apellidos: `Trabajador ${secuencia}`,
          tipoDocumento: 'DNI',
          numeroDocumento: String(70000000 + secuencia),
          usuario: `trab.qa${secuencia}`,
          rol: 'TRABAJADOR',
          sedeId: sede.id,
          areaId: area.id,
          puestoId: puesto.id,
        })
        .expect(201)
    ).body;
    return {
      datos,
      empresa,
      admin: {
        usuario: admin.usuario.usuario as string,
        password: admin.passwordTemporal as string,
        id: admin.usuario.id as string,
        cookie: adminLogin.cookie,
      },
      trabajador: {
        usuario: trabajador.usuario.usuario as string,
        password: trabajador.passwordTemporal as string,
        id: trabajador.usuario.id as string,
      },
    };
  }

  const suspender = (id: string, body: object = {}, cookie = cookieSuper) =>
    http()
      .patch(`/api/empresas/${id}/suspender`)
      .set('Cookie', cookie)
      .send(body);
  const reactivar = (id: string, body: object = {}, cookie = cookieSuper) =>
    http()
      .patch(`/api/empresas/${id}/reactivar`)
      .set('Cookie', cookie)
      .send(body);
  const auditoria = (id: string) =>
    prisma.auditoriaEmpresa.findMany({ where: { empresaId: id } });

  /** Huella de todo lo que cuelga de la empresa, para comprobar que nada se pierde. */
  async function huella(empresaId: string) {
    const [empresa, usuarios, sedes, areas, puestos] = await Promise.all([
      prisma.empresa.findUnique({ where: { id: empresaId } }),
      prisma.usuario.findMany({
        where: { empresaId },
        orderBy: { id: 'asc' },
        select: {
          id: true,
          usuario: true,
          nombres: true,
          apellidos: true,
          email: true,
          rol: true,
          activo: true,
          passwordHash: true,
          sedeId: true,
          areaId: true,
          puestoId: true,
        },
      }),
      prisma.sede.count({ where: { empresaId } }),
      prisma.area.count({ where: { empresaId } }),
      prisma.puesto.count({ where: { empresaId } }),
    ]);
    // actualizadoEn cambia de forma legítima con el estado; el resto debe ser idéntico.
    const { estado: _estado, actualizadoEn: _act, ...datosEmpresa } = empresa!;
    return { datosEmpresa, usuarios, sedes, areas, puestos };
  }

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    const nest = modulo.createNestApplication<NestExpressApplication>();
    nest.setGlobalPrefix('api');
    nest.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await nest.init();
    app = nest;
    prisma = app.get(PrismaService);

    const { email, password } = credencialesQa();
    const { res, cookie } = await login(email.split('@')[0], password);
    expect(res.status).toBe(200);
    cookieSuper = cookie;
    superId = res.body.user.id;
  });

  afterAll(async () => {
    const empresas = await prisma.empresa.findMany({
      where: { subdominio: { startsWith: PREFIJO_SUB } },
      select: { id: true, logoUrl: true },
    });
    const ids = empresas.map((e) => e.id);
    await prisma.sesion.deleteMany({ where: { empresaId: { in: ids } } });
    // auditoria_empresas es de solo inserción (trigger): en la BD QA local se desactiva
    // solo dentro de esta transacción para borrar los datos qa-hu02 y se reactiva.
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        'ALTER TABLE "auditoria_empresas" DISABLE TRIGGER auditoria_empresas_sin_cambios',
      );
      await tx.auditoriaEmpresa.deleteMany({
        where: { empresaId: { in: ids } },
      });
      await tx.$executeRawUnsafe(
        'ALTER TABLE "auditoria_empresas" ENABLE TRIGGER auditoria_empresas_sin_cambios',
      );
    });
    await prisma.usuario.deleteMany({ where: { empresaId: { in: ids } } });
    await prisma.sede.deleteMany({ where: { empresaId: { in: ids } } });
    await prisma.area.deleteMany({ where: { empresaId: { in: ids } } });
    await prisma.puesto.deleteMany({ where: { empresaId: { in: ids } } });
    await prisma.empresa.deleteMany({ where: { id: { in: ids } } });
    await prisma.intentoLogin.deleteMany({
      where: { claveEmpresa: { startsWith: PREFIJO_SUB } },
    });
    for (const e of empresas) {
      const nombre = e.logoUrl?.split('/').pop();
      if (nombre) await unlink(join(LOGOS_DIR, nombre)).catch(() => undefined);
    }
    expect(
      await prisma.empresa.count({
        where: { subdominio: { startsWith: PREFIJO_SUB } },
      }),
    ).toBe(0);
    await app.close();
  });

  describe('CP-021 CA1 · suspender una empresa activa', () => {
    it('200, estado SUSPENDIDA en respuesta, BD y listado', async () => {
      const E = await crearEmpresaCompleta();
      const res = await suspender(E.empresa.id, {
        motivo: 'Falta de pago',
      }).expect(200);
      expect(res.body.estado).toBe('SUSPENDIDA');
      expect(
        (await prisma.empresa.findUnique({ where: { id: E.empresa.id } }))
          ?.estado,
      ).toBe('SUSPENDIDA');
      const lista = await http()
        .get('/api/empresas')
        .set('Cookie', cookieSuper)
        .expect(200);
      expect(
        lista.body.find((e: { id: string }) => e.id === E.empresa.id).estado,
      ).toBe('SUSPENDIDA');
    });
  });

  describe('CP-022 CA1 · los usuarios de la empresa suspendida no pueden iniciar sesión', () => {
    it('admin y trabajador reciben 403 con el mensaje claro; sin cookie de sesión', async () => {
      const E = await crearEmpresaCompleta();
      await suspender(E.empresa.id).expect(200);
      for (const u of [E.admin, E.trabajador]) {
        const { res, cookie } = await login(
          u.usuario,
          u.password,
          E.datos.subdominio,
        );
        expect(res.status).toBe(403);
        expect(res.body.message).toBe(MSJ_EMPRESA_SUSPENDIDA);
        expect(cookie).toBe('');
      }
      // Clave incorrecta: no revela el estado de la empresa
      const malo = await login(
        E.trabajador.usuario,
        'ClaveIncorrecta99',
        E.datos.subdominio,
      );
      expect(malo.res.status).toBe(401);
      expect(malo.res.body.message).toBe(MSJ_CREDENCIALES);
    });
  });

  describe('CP-023 CA1 · una sesión abierta pierde el acceso al suspender', () => {
    it('la siguiente petición del admin responde 403 con el mensaje de suspensión', async () => {
      const E = await crearEmpresaCompleta();
      await http()
        .get('/api/auth/me')
        .set('Cookie', E.admin.cookie)
        .expect(200);
      await suspender(E.empresa.id).expect(200);
      const me = await http().get('/api/auth/me').set('Cookie', E.admin.cookie);
      expect(me.status).toBe(403);
      expect(me.body.message).toBe(MSJ_EMPRESA_SUSPENDIDA);
      const usuarios = await http()
        .get('/api/usuarios?nombre=Luis')
        .set('Cookie', E.admin.cookie);
      expect(usuarios.status).toBe(403);
    });
  });

  describe('CP-024 CA1 · suspender una empresa ya suspendida', () => {
    it('409 «La empresa ya está suspendida» y no agrega auditoría', async () => {
      const E = await crearEmpresaCompleta();
      await suspender(E.empresa.id).expect(200);
      const res = await suspender(E.empresa.id).expect(409);
      expect(res.body.message).toBe(MSJ_YA_SUSPENDIDA);
      expect(await auditoria(E.empresa.id)).toHaveLength(1);
    });
  });

  describe('CP-025 CA2 · reactivar devuelve el acceso', () => {
    it('200, estado ACTIVA y admin y trabajador vuelven a iniciar sesión', async () => {
      const E = await crearEmpresaCompleta();
      await suspender(E.empresa.id).expect(200);
      const res = await reactivar(E.empresa.id).expect(200);
      expect(res.body.estado).toBe('ACTIVA');
      for (const u of [E.admin, E.trabajador]) {
        const { res: r, cookie } = await login(
          u.usuario,
          u.password,
          E.datos.subdominio,
        );
        expect(r.status).toBe(200);
        expect(cookie).not.toBe('');
        await http().get('/api/auth/me').set('Cookie', cookie).expect(200);
      }
    });
  });

  describe('CP-026 CA2 · la información queda intacta tras suspender y reactivar', () => {
    it('empresa, usuarios (clave, rol, catálogos), sedes, áreas, puestos y logo idénticos', async () => {
      const E = await crearEmpresaCompleta();
      const antes = await huella(E.empresa.id);
      await suspender(E.empresa.id, { motivo: 'Revisión' }).expect(200);
      await reactivar(E.empresa.id, { motivo: 'Regularizado' }).expect(200);
      const despues = await huella(E.empresa.id);
      expect(despues).toEqual(antes);
      // El archivo del logo sigue en disco (la app de prueba no monta estáticos)
      expect(
        existsSync(
          join(LOGOS_DIR, String(E.empresa.logoUrl).split('/').pop()!),
        ),
      ).toBe(true);
      // El admin ve su información igual que antes
      const { cookie } = await login(
        E.admin.usuario,
        E.admin.password,
        E.datos.subdominio,
      );
      const lista = await http()
        .get('/api/usuarios?nombre=Luis')
        .set('Cookie', cookie)
        .expect(200);
      expect(lista.body.items.map((u: { id: string }) => u.id)).toContain(
        E.trabajador.id,
      );
    });
  });

  describe('CP-027 CA2 · reactivar una empresa activa', () => {
    it('409 «La empresa ya está activa» y sin auditoría', async () => {
      const E = await crearEmpresaCompleta();
      const res = await reactivar(E.empresa.id).expect(409);
      expect(res.body.message).toBe(MSJ_YA_ACTIVA);
      expect(await auditoria(E.empresa.id)).toHaveLength(0);
    });
  });

  describe('CP-028 D1 · suspender no elimina datos', () => {
    it('mismos conteos y filas mientras la empresa está suspendida', async () => {
      const E = await crearEmpresaCompleta();
      const antes = await huella(E.empresa.id);
      await suspender(E.empresa.id).expect(200);
      const durante = await huella(E.empresa.id);
      expect(durante).toEqual(antes);
      expect(durante.usuarios).toHaveLength(2);
    });
  });

  describe('CP-029 D2 · auditoría con fecha y usuario', () => {
    it('una fila por acción con fecha, superadmin, estados y motivo; GET /auditoria ordenado desc', async () => {
      const E = await crearEmpresaCompleta();
      const t0 = Date.now();
      await suspender(E.empresa.id, { motivo: 'Falta de pago' }).expect(200);
      await reactivar(E.empresa.id).expect(200);
      const filas = await http()
        .get(`/api/empresas/${E.empresa.id}/auditoria`)
        .set('Cookie', cookieSuper)
        .expect(200);
      expect(filas.body).toHaveLength(2);
      const [ultima, primera] = filas.body;
      expect(primera).toMatchObject({
        accion: 'SUSPENDER',
        estadoAnterior: 'ACTIVA',
        estadoNuevo: 'SUSPENDIDA',
        motivo: 'Falta de pago',
      });
      expect(ultima).toMatchObject({
        accion: 'REACTIVAR',
        estadoAnterior: 'SUSPENDIDA',
        estadoNuevo: 'ACTIVA',
        motivo: null,
      });
      for (const f of filas.body) {
        expect(new Date(f.realizadoEn).getTime()).toBeGreaterThanOrEqual(
          t0 - 5000,
        );
        expect(f.realizadoPor.email).toBeTruthy();
      }
      const bd = await auditoria(E.empresa.id);
      expect(bd.every((f) => f.realizadoPorId === superId)).toBe(true);
      // La bitácora no se puede modificar ni borrar (trigger de solo inserción)
      await expect(
        prisma.auditoriaEmpresa.update({
          where: { id: bd[0].id },
          data: { motivo: 'alterado' },
        }),
      ).rejects.toThrow(/solo inserción/);
      await expect(
        prisma.auditoriaEmpresa.delete({ where: { id: bd[0].id } }),
      ).rejects.toThrow(/solo inserción/);
      // La auditoría es solo para el superadmin
      await http()
        .get(`/api/empresas/${E.empresa.id}/auditoria`)
        .set('Cookie', E.admin.cookie)
        .expect(403);
    });
  });

  describe('CP-030 D2 · límites del motivo', () => {
    it('500 caracteres OK, 501 → 400, solo espacios → null, campo extra → 400', async () => {
      const E = await crearEmpresaCompleta();
      const res501 = await suspender(E.empresa.id, {
        motivo: 'x'.repeat(501),
      }).expect(400);
      expect(JSON.stringify(res501.body.message)).toContain('500 caracteres');
      await suspender(E.empresa.id, { estado: 'ACTIVA' }).expect(400);
      expect(
        (await prisma.empresa.findUnique({ where: { id: E.empresa.id } }))
          ?.estado,
      ).toBe('ACTIVA');
      await suspender(E.empresa.id, { motivo: 'x'.repeat(500) }).expect(200);
      await reactivar(E.empresa.id, { motivo: '    ' }).expect(200);
      const filas = await prisma.auditoriaEmpresa.findMany({
        where: { empresaId: E.empresa.id },
        orderBy: { realizadoEn: 'asc' },
      });
      expect(filas).toHaveLength(2);
      expect(filas[0].motivo).toHaveLength(500);
      expect(filas[1].motivo).toBeNull();
    });
  });

  describe('CP-031 · id inexistente o inválido', () => {
    it('UUID inexistente → 404; id no UUID → 400', async () => {
      const r404 = await suspender(randomUUID()).expect(404);
      expect(r404.body.message).toBe('La empresa no existe');
      await reactivar(randomUUID()).expect(404);
      await suspender('123').expect(400);
      await reactivar('no-es-uuid').expect(400);
    });
  });

  describe('CP-032 · solo el superadmin puede suspender o reactivar', () => {
    it('sin sesión 401; admin de la empresa 403 (también sobre la propia); el estado no cambia', async () => {
      const E = await crearEmpresaCompleta();
      const otra = await crearEmpresaCompleta();
      await http()
        .patch(`/api/empresas/${E.empresa.id}/suspender`)
        .send({})
        .expect(401);
      await suspender(E.empresa.id, {}, E.admin.cookie).expect(403);
      await suspender(otra.empresa.id, {}, E.admin.cookie).expect(403);
      const t = await login(
        E.trabajador.usuario,
        E.trabajador.password,
        E.datos.subdominio,
      );
      await suspender(otra.empresa.id, {}, t.cookie).expect(403);
      await suspender(otra.empresa.id).expect(200);
      await reactivar(otra.empresa.id, {}, E.admin.cookie).expect(403);
      expect(
        (await prisma.empresa.findUnique({ where: { id: E.empresa.id } }))
          ?.estado,
      ).toBe('ACTIVA');
      expect(
        (await prisma.empresa.findUnique({ where: { id: otra.empresa.id } }))
          ?.estado,
      ).toBe('SUSPENDIDA');
      expect(await auditoria(E.empresa.id)).toHaveLength(0);
    });
  });

  describe('CP-033 D2 · suspensiones simultáneas', () => {
    it('5 PATCH en paralelo → un 200, el resto 409 y una sola fila de auditoría', async () => {
      const E = await crearEmpresaCompleta();
      const res = await Promise.all(
        Array.from({ length: 5 }, () => suspender(E.empresa.id)),
      );
      const codigos = res.map((r) => r.status).sort();
      expect(codigos).toEqual([200, 409, 409, 409, 409]);
      expect(await auditoria(E.empresa.id)).toHaveLength(1);
    });
  });

  describe('CP-034 · aislamiento: suspender A no afecta a B', () => {
    it('B sigue con acceso y su sesión abierta funciona', async () => {
      const A = await crearEmpresaCompleta();
      const B = await crearEmpresaCompleta();
      await suspender(A.empresa.id).expect(200);
      await http()
        .get('/api/auth/me')
        .set('Cookie', B.admin.cookie)
        .expect(200);
      const { res } = await login(
        B.trabajador.usuario,
        B.trabajador.password,
        B.datos.subdominio,
      );
      expect(res.status).toBe(200);
      expect(
        (await prisma.empresa.findUnique({ where: { id: B.empresa.id } }))
          ?.estado,
      ).toBe('ACTIVA');
      expect(await auditoria(B.empresa.id)).toHaveLength(0);
    });
  });
});
