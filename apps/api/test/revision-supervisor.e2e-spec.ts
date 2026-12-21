import { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AuthService } from '../src/auth/auth.service';
import { SesionGuard } from '../src/auth/sesion.guard';
import { PrismaService } from '../src/prisma/prisma.service';
import { crearValidationPipe } from '../src/validacion';
import { RevisionCursoController } from '../src/capacitaciones/revision-curso.controller';
import { RevisionCursoService } from '../src/capacitaciones/revision-curso.service';

// HU-12: HTTP, guard y servicio reales; autenticación y persistencia simuladas.
describe('HU-12 revisión de capacitaciones del supervisor (HTTP)', () => {
  let app: INestApplication<App>;
  const CURSO = '5b8f2c1e-1c1a-4a7e-9a55-1f1f1f1f1f1f';
  let estado: string;
  let conContenido: boolean;
  const curso = () => ({
    id: CURSO,
    titulo: 'Inducción',
    intentos: 2,
    estado,
    creadoPorId: 'creador',
    permitirRetroceder: true,
    permitirRepetirJuegos: false,
    observacionesRevision: null,
    enviadaRevisionEn: null,
    publicadaEn: null,
    publicadaPor: null,
    creadoPor: {
      id: 'creador',
      nombres: 'Sara',
      apellidos: 'Quispe',
      usuario: 's',
      rol: 'SUPERVISOR',
    },
    _count: { asignaciones: 0, asignacionesDirectas: 0 },
    pesosNota: null,
    preguntas: [],
    capsulas: conContenido
      ? [
          {
            id: 'c1',
            titulo: 'Inicio',
            tipo: 'DIAPOSITIVAS',
            contenido: { texto: 'Bienvenida' },
            material: null,
            revisionesJuego: [],
          },
        ]
      : [],
  });
  const update = jest.fn();
  const db = {
    $queryRaw: jest.fn().mockResolvedValue([{ id: CURSO }]),
    capacitacion: { findFirst: jest.fn(), update },
    juegoRevision: { updateMany: jest.fn() },
    usuario: { findMany: jest.fn().mockResolvedValue([{ id: 'admin' }]) },
    notificacion: { createMany: jest.fn(), create: jest.fn() },
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [RevisionCursoController],
      providers: [
        RevisionCursoService,
        {
          provide: PrismaService,
          useValue: { ...db, $transaction: (fn: (tx: typeof db) => unknown) => fn(db) },
        },
        {
          provide: AuthService,
          useValue: {
            resolverSesion: (token?: string) =>
              Promise.resolve(
                ['SUPERVISOR', 'ADMINISTRADOR_EMPRESA', 'TRABAJADOR'].includes(token ?? '')
                  ? {
                      usuario: {
                        id: 'creador',
                        username: 'qa',
                        email: null,
                        role: token,
                        tenantId: 'empresa-a',
                      },
                    }
                  : null,
              ),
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
    estado = 'DRAFT';
    conContenido = true;
    db.capacitacion.findFirst.mockImplementation(() => Promise.resolve(curso()));
    update.mockImplementation(({ data }: { data: { estado?: string } }) => {
      if (data.estado) estado = data.estado;
      return Promise.resolve({});
    });
  });
  afterAll(async () => {
    await app.close();
  });

  const publicar = (rol: string) =>
    request(app.getHttpServer())
      .post(`/api/capacitaciones/${CURSO}/revision/publicar`)
      .set('Cookie', `apollo_access=${rol}`);

  it('CA2: si el supervisor intenta publicar, queda en revisión del administrador', async () => {
    const r = await publicar('SUPERVISOR').expect(201);
    expect(r.body.curso.estado).toBe('IN_REVIEW');
    expect(r.body.publicadaEn).toBeNull();
    expect(db.notificacion.createMany).toHaveBeenCalledTimes(1);
  });

  it('CA2: una capacitación ya en revisión no se publica desde el supervisor', async () => {
    estado = 'IN_REVIEW';
    await publicar('SUPERVISOR').expect(409);
    expect(update).not.toHaveBeenCalled();
  });

  it('CA2: el supervisor no aprueba ni devuelve; el trabajador no llega a la revisión', async () => {
    estado = 'IN_REVIEW';
    await request(app.getHttpServer())
      .post(`/api/capacitaciones/${CURSO}/revision/devolver`)
      .set('Cookie', 'apollo_access=SUPERVISOR')
      .send({ observaciones: 'x' })
      .expect(403);
    await publicar('TRABAJADOR').expect(403);
    expect(update).not.toHaveBeenCalled();
  });

  it('CA1: el supervisor envía a revisión su capacitación', async () => {
    const r = await request(app.getHttpServer())
      .post(`/api/capacitaciones/${CURSO}/revision/enviar`)
      .set('Cookie', 'apollo_access=SUPERVISOR')
      .expect(201);
    expect(r.body.curso.estado).toBe('IN_REVIEW');
    expect(db.capacitacion.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: CURSO, empresaId: 'empresa-a', creadoPorId: 'creador' },
      }),
    );
  });

  it('CA1: rechaza con 400 enviar a revisión un borrador sin cápsulas', async () => {
    conContenido = false;
    await request(app.getHttpServer())
      .post(`/api/capacitaciones/${CURSO}/revision/enviar`)
      .set('Cookie', 'apollo_access=SUPERVISOR')
      .expect(400);
    expect(update).not.toHaveBeenCalled();
    expect(db.notificacion.createMany).not.toHaveBeenCalled();
  });
});
