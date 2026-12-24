import { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AuthService } from '../src/auth/auth.service';
import { SesionGuard } from '../src/auth/sesion.guard';
import { PrismaService } from '../src/prisma/prisma.service';
import { crearValidationPipe } from '../src/validacion';
import { CapacitacionesController } from '../src/capacitaciones/capacitaciones.module';
import { CapacitacionesService } from '../src/capacitaciones/capacitaciones.service';
import { ContenidoIaService } from '../src/capacitaciones/contenido-ia.service';
import { PaqueteIaService } from '../src/capacitaciones/paquete-ia.service';
import { PesosNotaService } from '../src/capacitaciones/pesos-nota.service';

// HTTP, ValidationPipe y guard reales; autenticación y persistencia simuladas.
// No sustituye la prueba integrada contra PostgreSQL.
describe('HU-17 HTTP y autorización', () => {
  let app: INestApplication<App>;
  const create = jest.fn();
  const findMany = jest.fn();
  const sugerir = jest.fn();
  const datos = {
    titulo: 'Inducción',
    descripcion: 'Seguridad',
    categoria: 'SST',
    duracionMinutos: 60,
    intentos: 2,
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [CapacitacionesController],
      providers: [
        CapacitacionesService,
        { provide: ContenidoIaService, useValue: { sugerir } },
        { provide: PaqueteIaService, useValue: {} },
        // OBS-137 (HU-12): el controlador también inyecta los pesos de la nota (HU-52).
        { provide: PesosNotaService, useValue: {} },
        {
          provide: PrismaService,
          useValue: { capacitacion: { create, findMany } },
        },
        {
          provide: AuthService,
          useValue: {
            resolverSesion: (token?: string) => {
              if (
                !['SUPERVISOR', 'ADMINISTRADOR_EMPRESA', 'TRABAJADOR', 'SUPERADMIN'].includes(
                  token ?? '',
                )
              )
                return Promise.resolve(null);
              return Promise.resolve({
                usuario: {
                  id: 'creador',
                  username: 'qa',
                  email: null,
                  role: token,
                  tenantId: token === 'SUPERADMIN' ? null : 'empresa-a',
                },
              });
            },
          },
        },
        { provide: APP_GUARD, useClass: SesionGuard },
      ],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(crearValidationPipe());
    await app.init();
  });
  beforeEach(() => {
    jest.clearAllMocks();
    create.mockImplementation(({ data }) => Promise.resolve({ id: 'capacitacion-qa', ...data }));
    findMany.mockResolvedValue([]);
    sugerir.mockResolvedValue({ ...datos, notaMinima: 11 });
  });
  afterAll(async () => {
    await app.close();
  });

  it('genera una propuesta para la empresa de la sesión y solo guarda al confirmar el borrador', async () => {
    const api = request(app.getHttpServer());
    const propuesta = await api
      .post('/api/capacitaciones/sugerir-con-ia')
      .set('Cookie', 'apollo_access=ADMINISTRADOR_EMPRESA')
      .send({ tema: '  Inducción  ' })
      .expect(200);
    expect(sugerir).toHaveBeenCalledWith('empresa-a', 'creador', 'Inducción');
    expect(create).not.toHaveBeenCalled();

    const borrador = await api
      .post('/api/capacitaciones')
      .set('Cookie', 'apollo_access=ADMINISTRADOR_EMPRESA')
      .send(propuesta.body)
      .expect(201);
    expect(borrador.body).toMatchObject({ empresaId: 'empresa-a', estado: 'DRAFT' });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it.each(['SUPERVISOR', 'ADMINISTRADOR_EMPRESA'])(
    'POST %s: 201 con Borrador y nota 11',
    async (rol) => {
      const response = await request(app.getHttpServer())
        .post('/api/capacitaciones')
        .set('Cookie', `apollo_access=${rol}`)
        .send(datos)
        .expect(201);
      expect(response.body).toMatchObject({
        estado: 'DRAFT',
        notaMinima: 11,
        empresaId: 'empresa-a',
        creadoPorId: 'creador',
      });
      expect(create).toHaveBeenCalledTimes(1);
    },
  );
  it.each(['titulo', 'descripcion', 'categoria', 'duracionMinutos', 'intentos'])(
    'POST sin %s: 400 y ninguna escritura',
    async (campo) => {
      const body = { ...datos };
      delete body[campo];
      await request(app.getHttpServer())
        .post('/api/capacitaciones')
        .set('Cookie', 'apollo_access=SUPERVISOR')
        .send(body)
        .expect(400);
      expect(create).not.toHaveBeenCalled();
    },
  );
  it.each([
    { titulo: '  ' },
    { notaMinima: null },
    { notaMinima: -1 },
    { notaMinima: 21 },
    { estado: 'APPROVED' },
    { empresaId: 'empresa-b' },
    { creadoPorId: 'otro' },
  ])('POST inválido %j: 400', async (extra) => {
    await request(app.getHttpServer())
      .post('/api/capacitaciones')
      .set('Cookie', 'apollo_access=SUPERVISOR')
      .send({ ...datos, ...extra })
      .expect(400);
    expect(create).not.toHaveBeenCalled();
  });
  it.each([0, 20])('POST nota %s conserva el límite permitido', async (notaMinima) => {
    const response = await request(app.getHttpServer())
      .post('/api/capacitaciones')
      .set('Cookie', 'apollo_access=SUPERVISOR')
      .send({ ...datos, notaMinima })
      .expect(201);
    expect((response.body as { notaMinima: number }).notaMinima).toBe(notaMinima);
  });
  it.each(['TRABAJADOR', 'SUPERADMIN'])('%s no puede crear: 403', async (rol) => {
    await request(app.getHttpServer())
      .post('/api/capacitaciones')
      .set('Cookie', `apollo_access=${rol}`)
      .send(datos)
      .expect(403);
    expect(create).not.toHaveBeenCalled();
  });
  // Desde la integración de trabajadores (66bc444) el TRABAJADOR sí puede listar (HU-44).
  it('SUPERADMIN no puede listar: 403', async () => {
    await request(app.getHttpServer())
      .get('/api/capacitaciones')
      .set('Cookie', 'apollo_access=SUPERADMIN')
      .expect(403);
    expect(findMany).not.toHaveBeenCalled();
  });
  it('sin sesión: 401 y ninguna escritura', async () => {
    await request(app.getHttpServer()).post('/api/capacitaciones').send(datos).expect(401);
    await request(app.getHttpServer()).get('/api/capacitaciones').expect(401);
    expect(create).not.toHaveBeenCalled();
  });
  it.each(['SUPERVISOR', 'ADMINISTRADOR_EMPRESA'])('GET %s filtra en servidor', async (rol) => {
    await request(app.getHttpServer())
      .get('/api/capacitaciones')
      .set('Cookie', `apollo_access=${rol}`)
      .expect(200);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          empresaId: 'empresa-a',
          ...(rol === 'SUPERVISOR' ? { creadoPorId: 'creador' } : {}),
        },
      }),
    );
  });
});
