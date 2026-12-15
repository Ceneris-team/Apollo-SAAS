import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import request from 'supertest';
import { AuthModule } from '../auth/auth.module';
import { hashPassword } from '../auth/password';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';
import { TenantRlsInterceptor } from '../prisma/tenant-rls.interceptor';
import { crearValidationPipe } from '../validacion';
import { VerificacionIdentidadModule } from './verificacion-identidad.module';

describe('HU-61 | Bandeja de verificación por HTTP', () => {
  const anterior = process.env.DATABASE_URL;
  const empresaId = randomUUID();
  const subdominio = 'hu61-' + empresaId.slice(0, 8);
  const sedeId = randomUUID();
  const otraSede = randomUUID();
  const trabajadorId = randomUUID();
  const ruta = '/api/verificaciones-identidad';
  const detalle = ruta + '/' + trabajadorId;
  const consentimiento = '/api/perfil/consentimiento-biometrico';
  const password = randomUUID();
  let app: INestApplication;
  let db: PrismaService;
  let referencia: { version: string; enviadoEn: string };

  async function ingresar(usuario: string) {
    const agente = request.agent(app.getHttpServer());
    await agente.post('/api/auth/login').send({ subdominio, usuario, password }).expect(200);
    return agente;
  }

  async function enviar(usuario: string) {
    const agente = await ingresar(usuario);
    const { body } = await agente.get(consentimiento).expect(200);
    if (!body.aceptadoEn) {
      await agente.put(consentimiento).send({ acepto: true, version: body.version }).expect(200);
    }
    const foto = await sharp({
      create: { width: 16, height: 12, channels: 3, background: 'green' },
    })
      .png()
      .toBuffer();
    const respuesta = await agente
      .post('/api/perfil/identidad')
      .attach('anverso', foto, 'anverso.png')
      .attach('reverso', foto, 'reverso.png')
      .attach('selfie', foto, 'selfie.png')
      .expect(201);
    return { version: body.version, enviadoEn: respuesta.body.envio.enviadoEn };
  }

  beforeAll(async () => {
    if (!process.env.RLS_TEST_DATABASE_URL) throw new Error('Se requiere RLS_TEST_DATABASE_URL.');
    process.env.DATABASE_URL = process.env.RLS_TEST_DATABASE_URL;
    const modulo = await Test.createTestingModule({
      imports: [PrismaModule, AuthModule, VerificacionIdentidadModule],
    }).compile();
    app = modulo.createNestApplication();
    db = app.get(PrismaService);
    app.setGlobalPrefix('api');
    app.useGlobalPipes(crearValidationPipe());
    app.useGlobalInterceptors(new TenantRlsInterceptor(db));
    await app.init();
    const comunes = {
      empresaId,
      passwordHash: await hashPassword(password),
      debeCambiarPassword: false,
      apellidos: 'Pérez',
    };
    await db.withTenantContext(null, true, () =>
      db.empresa.create({
        data: {
          id: empresaId,
          subdominio,
          razonSocial: 'Prueba HU61',
          ruc: '20' + randomUUID().replace(/\D/g, '').padEnd(9, '0').slice(0, 9),
        },
      }),
    );
    await db.withTenantContext(empresaId, false, async () => {
      await db.sede.createMany({
        data: [
          { id: sedeId, empresaId, nombre: 'Centro' },
          { id: otraSede, empresaId, nombre: 'Sur' },
        ],
      });
      await db.usuario.createMany({
        data: [
          { ...comunes, usuario: 'admin', nombres: 'Administrador', rol: 'ADMINISTRADOR_EMPRESA' },
          { ...comunes, usuario: 'supervisor', nombres: 'Supervisor', rol: 'SUPERVISOR', sedeId },
          {
            ...comunes,
            id: trabajadorId,
            usuario: 'ana',
            nombres: 'Ana María',
            rol: 'TRABAJADOR',
            sedeId,
            tipoDocumento: 'DNI',
            numeroDocumento: '01234567',
          },
          {
            ...comunes,
            usuario: 'leo',
            nombres: 'Leonardo',
            rol: 'TRABAJADOR',
            sedeId: otraSede,
            tipoDocumento: 'CE',
            numeroDocumento: '998877665',
          },
        ],
      });
    });
    await enviar('leo');
  });

  beforeEach(async () => {
    // Cada caso parte de un intento pendiente propio, incluso si el anterior ya lo aprobó.
    await db.withTenantContext(empresaId, false, () =>
      db.envioIdentidad.deleteMany({ where: { empresaId, usuarioId: trabajadorId } }),
    );
    referencia = await enviar('ana');
  });

  afterAll(async () => {
    try {
      if (db) {
        await db.withTenantContext(empresaId, false, async () => {
          await db.sesion.deleteMany({ where: { empresaId } });
          await db.usuario.deleteMany({ where: { empresaId, rol: 'TRABAJADOR' } });
          await db.usuario.deleteMany({ where: { empresaId } });
          await db.sede.deleteMany({ where: { empresaId } });
        });
        await db.withTenantContext(null, true, () =>
          db.empresa.deleteMany({ where: { id: empresaId } }),
        );
      }
    } finally {
      await app?.close();
      if (anterior === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = anterior;
    }
  });

  it('pagina por empresa y encuentra nombres sin tildes y DNI con cero inicial', async () => {
    const admin = await ingresar('admin');
    const pagina = await admin.get(ruta).query({ tamano: 1 }).expect(200);
    expect(pagina.body).toMatchObject({ total: 2, paginas: 2, pagina: 1 });
    expect(pagina.body.items).toHaveLength(1);
    for (const q of ['perez MARIA', '01234567']) {
      const { body } = await admin.get(ruta).query({ q, estado: 'PENDIENTE' }).expect(200);
      expect(body.total).toBe(1);
      expect(body.items[0]).toMatchObject({
        ...referencia,
        usuarioId: trabajadorId,
        tipoDocumento: 'DNI',
        estado: 'PENDIENTE',
      });
      for (const foto of ['anverso', 'reverso', 'selfie'])
        expect(body.items[0]).not.toHaveProperty(foto);
    }
  });

  it('restringe lista, detalle, imágenes y decisión a la sede del supervisor', async () => {
    const admin = await ingresar('admin');
    const supervisor = await ingresar('supervisor');
    const lista = await supervisor.get(ruta).expect(200);
    expect(lista.body.total).toBe(1);
    const otros = await admin.get(ruta).query({ q: 'Leonardo' }).expect(200);
    const { usuarioId, version, enviadoEn } = otros.body.items[0];
    const otro = ruta + '/' + usuarioId;
    await supervisor.get(otro).query({ version, enviadoEn }).expect(404);
    await supervisor
      .get(otro + '/fotos/selfie')
      .query({ version, enviadoEn })
      .expect(404);
    await supervisor
      .post(otro + '/decision')
      .send({ version, enviadoEn, estado: 'APROBADA' })
      .expect(404);
    for (const foto of ['anverso', 'reverso', 'selfie']) {
      await supervisor
        .get(detalle + '/fotos/' + foto)
        .query(referencia)
        .expect('Cache-Control', 'private, no-store')
        .expect('Content-Type', 'image/jpeg')
        .expect(200);
    }
  });

  it('valida los filtros, la referencia, el tipo de foto y los campos de la decisión', async () => {
    const admin = await ingresar('admin');
    await request(app.getHttpServer()).get(ruta).expect(401);
    await (await ingresar('ana')).get(ruta).expect(403);
    for (const filtros of [
      { estado: 'OTRA' },
      { pagina: 0 },
      { tamano: 101 },
      { empresaId },
      { q: '!!!' },
    ]) {
      await admin.get(ruta).query(filtros).expect(400);
    }
    await admin.get(detalle).expect(400);
    await admin
      .get(detalle)
      .query({ ...referencia, enviadoEn: '2026-01-01' })
      .expect(400);
    await admin
      .get(detalle + '/fotos/otra')
      .query(referencia)
      .expect(400);
    for (const datos of [
      { estado: 'RECHAZADA' },
      { estado: 'RECHAZADA', motivoRechazo: '   ' },
      { estado: 'APROBADA', motivoRechazo: 'No corresponde' },
      { estado: 'PENDIENTE' },
      { estado: 'APROBADA', verificadoPorId: trabajadorId },
    ])
      await admin
        .post(detalle + '/decision')
        .send({ ...referencia, ...datos })
        .expect(400);
  });

  it('muestra el rechazo en HU-60 y permite aprobar únicamente las fotos del envío vigente', async () => {
    const admin = await ingresar('admin');
    const supervisor = await ingresar('supervisor');
    const motivoRechazo = 'El anverso está borroso.';
    await supervisor
      .post(detalle + '/decision')
      .send({ ...referencia, estado: 'RECHAZADA', motivoRechazo })
      .expect(201);
    const perfil = await (await ingresar('ana')).get(consentimiento).expect(200);
    expect(perfil.body.envio).toMatchObject({ estado: 'RECHAZADA', motivoRechazo });
    const nuevo = await enviar('ana');
    await admin
      .get(detalle + '/fotos/selfie')
      .query(referencia)
      .expect(404);
    await admin
      .post(detalle + '/decision')
      .send({ ...referencia, estado: 'APROBADA' })
      .expect(409);
    const pendiente = await admin.get(detalle).query(nuevo).expect(200);
    expect(pendiente.body.verificacion).toBeNull();
    const decision = await admin
      .post(detalle + '/decision')
      .send({ ...nuevo, estado: 'APROBADA' })
      .expect(201);
    const final = await admin.get(detalle).query(nuevo).expect(200);
    expect(final.body).toMatchObject({
      estado: 'APROBADA',
      motivoRechazo: null,
      verificacion: {
        verificadoEn: decision.body.verificadoEn,
        verificadoPor: { id: decision.body.verificadoPorId, nombres: 'Administrador' },
      },
    });
  });
});
