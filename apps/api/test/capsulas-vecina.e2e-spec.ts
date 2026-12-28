import type { INestApplication } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AuthService } from '../src/auth/auth.service';
import { SesionGuard } from '../src/auth/sesion.guard';
import { CapsulasController } from '../src/capsulas/capsulas.controller';
import { CapsulasService } from '../src/capsulas/capsulas.service';
import { DiapositivasService } from '../src/capsulas/diapositivas.service';
import { VideoCapsulaService } from '../src/capsulas/video.service';
import { CapsulasIaService } from '../src/capsulas/capsulas-ia.service';
import { crearValidationPipe } from '../src/validacion';
import { PrismaModule } from '../src/prisma/prisma.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { TenantRlsInterceptor } from '../src/prisma/tenant-rls.interceptor';

describe('HU-24 protección de preguntas en cápsulas vecinas (PostgreSQL y RLS)', () => {
  jest.setTimeout(30_000);
  const empresaId = randomUUID();
  const supervisorId = randomUUID();
  const token = 'hu24-qa';
  const sesion = {
    id: supervisorId,
    username: 'hu24.supervisor',
    email: null,
    role: 'SUPERVISOR',
    tenantId: empresaId,
    debeCambiarPassword: false,
  };
  let app: INestApplication<App> | undefined;
  let db: PrismaService | undefined;
  let cursoId = '';
  let materialId = '';
  let capsulaAnteriorId = '';
  let capsulaSiguienteId = '';

  beforeAll(async () => {
    const databaseUrl = process.env.RLS_TEST_DATABASE_URL;
    if (!databaseUrl) throw new Error('Configura RLS_TEST_DATABASE_URL con la base de pruebas.');
    jest.replaceProperty(process, 'env', {
      ...process.env,
      DATABASE_URL: databaseUrl,
    });

    const modulo = await Test.createTestingModule({
      imports: [PrismaModule],
      controllers: [CapsulasController],
      providers: [
        CapsulasService,
        { provide: DiapositivasService, useValue: {} },
        { provide: VideoCapsulaService, useValue: {} },
        { provide: CapsulasIaService, useValue: {} },
        {
          provide: AuthService,
          useValue: {
            resolverSesion: (valor?: string) =>
              Promise.resolve(valor === token ? { usuario: sesion } : null),
          },
        },
        { provide: APP_GUARD, useClass: SesionGuard },
        { provide: APP_INTERCEPTOR, useClass: TenantRlsInterceptor },
      ],
    }).compile();

    db = modulo.get<PrismaService>(PrismaService);
    const ruc = `20${Math.floor(100_000_000 + Math.random() * 899_999_999)}`;
    await db.withTenantContext(null, true, async () => {
      await db!.empresa.create({
        data: {
          id: empresaId,
          razonSocial: 'Empresa HU24 QA',
          ruc,
          subdominio: `hu24-${empresaId.slice(0, 8)}`,
        },
      });
      await db!.usuario.create({
        data: {
          id: supervisorId,
          empresaId,
          nombres: 'Supervisor',
          apellidos: 'HU24',
          usuario: `hu24-${supervisorId.slice(0, 8)}`,
          passwordHash: 'x',
          rol: 'SUPERVISOR',
        },
      });
    });

    app = modulo.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(crearValidationPipe());
    await app.init();
  });

  beforeEach(async () => {
    cursoId = randomUUID();
    materialId = randomUUID();
    capsulaAnteriorId = randomUUID();
    capsulaSiguienteId = randomUUID();
    await db!.withTenantContext(empresaId, false, async () => {
      await db!.capacitacion.create({
        data: {
          id: cursoId,
          empresaId,
          creadoPorId: supervisorId,
          titulo: 'Capacitación de seguridad',
          descripcion: 'Prueba de cortes de video.',
          categoria: 'SST',
          duracionMinutos: 9,
          intentos: 3,
        },
      });
      await db!.materialCapacitacion.create({
        data: {
          id: materialId,
          empresaId,
          capacitacionId: cursoId,
          creadoPorId: supervisorId,
          clienteId: randomUUID(),
          nombre: 'Video.mp4',
          extension: 'mp4',
          bytes: 1,
          hashes: [],
          claveS3: `hu24/${randomUUID()}.mp4`,
          estado: 'LISTO',
          transcripcionDisponible: true,
          transcripcion: [
            { inicioSeg: 0, finSeg: 240, texto: 'Frase inicial.' },
            { inicioSeg: 240, finSeg: 280, texto: 'Frase dos.' },
            { inicioSeg: 280, finSeg: 300, texto: 'Frase tres.' },
            { inicioSeg: 300, finSeg: 540, texto: 'Frase final.' },
          ],
          metadatos: { duracionSegundos: 540 },
        },
      });
      await db!.capsula.createMany({
        data: [
          {
            id: capsulaAnteriorId,
            empresaId,
            capacitacionId: cursoId,
            creadoPorId: supervisorId,
            tipo: 'VIDEO',
            titulo: 'Primera cápsula',
            orden: 1,
            materialId,
            generadaPorIa: true,
            descripcion: 'Resumen inicial.',
            contenido: { inicioSeg: 0, finSeg: 280 },
          },
          {
            id: capsulaSiguienteId,
            empresaId,
            capacitacionId: cursoId,
            creadoPorId: supervisorId,
            tipo: 'VIDEO',
            titulo: 'Segunda cápsula',
            orden: 2,
            materialId,
            generadaPorIa: true,
            descripcion: 'Resumen final.',
            contenido: { inicioSeg: 280, finSeg: 540 },
          },
        ],
      });
    });
  });

  afterEach(async () => {
    if (!db || !cursoId) return;
    await db.withTenantContext(empresaId, false, async () => {
      await db!.pregunta.deleteMany({ where: { capacitacionId: cursoId } });
      await db!.capsula.deleteMany({ where: { capacitacionId: cursoId } });
      await db!.materialCapacitacion.deleteMany({ where: { capacitacionId: cursoId } });
      await db!.capacitacion.deleteMany({ where: { id: cursoId } });
    });
  });

  afterAll(async () => {
    await app?.close();
    if (!db) return;
    await db.withTenantContext(null, true, async () => {
      await db!.usuario.deleteMany({ where: { id: supervisorId } });
      await db!.empresa.deleteMany({ where: { id: empresaId } });
    });
    await db.$disconnect();
  });

  async function crearPregunta(capsulaId: string, segundo: number) {
    await db!.withTenantContext(empresaId, false, async () => {
      await db!.pregunta.create({
        data: {
          empresaId,
          capacitacionId: cursoId,
          capsulaId,
          creadoPorId: supervisorId,
          tipo: 'VERDADERO_FALSO',
          enunciado: '¿Qué EPP corresponde?',
          opciones: [],
          explicacion: 'Usa el EPP indicado.',
          segundo,
          orden: 1,
        },
      });
    });
  }

  function api() {
    return request(app!.getHttpServer());
  }

  async function consultarCortes() {
    return db!.withTenantContext(empresaId, false, async () => {
      const capsulas = await db!.capsula.findMany({
        where: { capacitacionId: cursoId },
        orderBy: { orden: 'asc' },
        select: { id: true, contenido: true },
      });
      const curso = await db!.capacitacion.findUnique({
        where: { id: cursoId },
        select: { versionCapsulas: true },
      });
      return { capsulas, versionCapsulas: curso?.versionCapsulas };
    });
  }

  it('no guarda el nuevo corte si deja fuera la pregunta de la cápsula anterior', async () => {
    await crearPregunta(capsulaAnteriorId, 260);
    const respuesta = await api()
      .patch(`/api/capacitaciones/${cursoId}/capsulas/${capsulaSiguienteId}`)
      .set('Cookie', `apollo_access=${token}`)
      .send({ inicioSeg: 240, finSeg: 540, version: 0 })
      .expect(409);

    expect(respuesta.body).toMatchObject({
      codigo: 'PREGUNTAS_ANCLADAS',
      capsulaId: capsulaAnteriorId,
      capsulaTitulo: 'Primera cápsula',
      preguntas: [{ enunciado: '¿Qué EPP corresponde?', segundo: 260 }],
    });
    expect(await consultarCortes()).toEqual({
      capsulas: [
        { id: capsulaAnteriorId, contenido: { inicioSeg: 0, finSeg: 280 } },
        { id: capsulaSiguienteId, contenido: { inicioSeg: 280, finSeg: 540 } },
      ],
      versionCapsulas: 0,
    });
  });

  it.each([
    ['último segundo válido anterior al corte', 'anterior', 239, 'siguiente', 240, 540],
    [
      'pregunta exactamente al inicio de la cápsula siguiente',
      'siguiente',
      240,
      'anterior',
      0,
      240,
    ],
    ['pregunta dentro del fragmento anterior (3:20)', 'anterior', 200, 'siguiente', 240, 540],
    [
      'pregunta exactamente al nuevo inicio de la cápsula siguiente',
      'siguiente',
      300,
      'anterior',
      0,
      300,
    ],
  ])(
    'guarda el corte si la pregunta queda dentro del fragmento: %s',
    async (_caso, capsulaPregunta, segundo, capsulaEditar, inicio, fin) => {
      const idPregunta = capsulaPregunta === 'anterior' ? capsulaAnteriorId : capsulaSiguienteId;
      const idEditar = capsulaEditar === 'anterior' ? capsulaAnteriorId : capsulaSiguienteId;
      await crearPregunta(idPregunta, segundo);
      await api()
        .patch(`/api/capacitaciones/${cursoId}/capsulas/${idEditar}`)
        .set('Cookie', `apollo_access=${token}`)
        .send({ inicioSeg: inicio, finSeg: fin, version: 0 })
        .expect(200);
    },
  );

  it('no guarda el nuevo fin si deja una pregunta antes del inicio de la cápsula siguiente', async () => {
    await crearPregunta(capsulaSiguienteId, 290);
    await api()
      .patch(`/api/capacitaciones/${cursoId}/capsulas/${capsulaAnteriorId}`)
      .set('Cookie', `apollo_access=${token}`)
      .send({ inicioSeg: 0, finSeg: 300, version: 0 })
      .expect(409);
    expect(await consultarCortes()).toEqual({
      capsulas: [
        { id: capsulaAnteriorId, contenido: { inicioSeg: 0, finSeg: 280 } },
        { id: capsulaSiguienteId, contenido: { inicioSeg: 280, finSeg: 540 } },
      ],
      versionCapsulas: 0,
    });
  });
});
