import type { INestApplication } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { getPublicGameSchema, normalizeEvaluationContent } from '@apollo/schemas';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AiGatewayService } from '../ai-gateway/ai-gateway.service';
import { AuthService } from '../auth/auth.service';
import { SesionGuard } from '../auth/sesion.guard';
import { JobProcessorRegistry } from '../jobs/job-processor.registry';
import { JobsService } from '../jobs/jobs.service';
import { JuegosModule } from '../juegos/juegos.module';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';
import { TenantRlsInterceptor } from '../prisma/tenant-rls.interceptor';
import { crearValidationPipe } from '../validacion';
import { ContenidoIaService } from './contenido-ia.service';
import { salidaEjemplo } from './propuesta-ia.ejemplos';
import { PropuestaIaController } from './propuesta-ia.module';
import { PropuestaIaService } from './propuesta-ia.service';

describe('APO-384: validar una propuesta por HTTP con el worker local y Prisma', () => {
  jest.setTimeout(30_000);
  const empresaId = randomUUID();
  const usuarioId = randomUUID();
  const cookie = 'apollo_access=admin-propuesta';
  const ruta = '/api/capacitaciones/propuestas-ia';
  const corregirPropuesta = jest.fn().mockResolvedValue('{}');
  const generarSalida = jest.fn().mockReturnValue('{}');
  const completar = jest.fn();
  let app: INestApplication<App> | undefined;
  let db: PrismaService | undefined;
  let worker: PropuestaIaService;

  beforeAll(async () => {
    const databaseUrl = process.env.RLS_TEST_DATABASE_URL;
    if (!databaseUrl) throw new Error('Configura RLS_TEST_DATABASE_URL con la base de pruebas.');
    jest.replaceProperty(process, 'env', {
      ...process.env,
      DATABASE_URL: databaseUrl,
      SQS_QUEUE_URL: '',
    });
    const modulo = await Test.createTestingModule({
      imports: [PrismaModule, JuegosModule],
      controllers: [PropuestaIaController],
      providers: [
        PropuestaIaService,
        JobProcessorRegistry,
        { provide: JobsService, useValue: {} },
        {
          provide: ContenidoIaService,
          useValue: {
            previsualizarPropuesta: (
              _empresa: string,
              _usuario: string,
              _tema: string,
              guardar: (json: string) => Promise<unknown>,
            ) => guardar(generarSalida()),
            corregirPropuesta,
          },
        },
        {
          provide: AuthService,
          useValue: {
            resolverSesion: (token?: string) =>
              token === 'admin-propuesta'
                ? {
                    usuario: {
                      id: usuarioId,
                      username: 'qa',
                      email: null,
                      role: 'ADMINISTRADOR_EMPRESA',
                      tenantId: empresaId,
                    },
                  }
                : null,
          },
        },
        { provide: APP_GUARD, useClass: SesionGuard },
        { provide: APP_INTERCEPTOR, useClass: TenantRlsInterceptor },
      ],
    })
      .overrideProvider(AiGatewayService)
      .useValue({ completar })
      .compile();
    const prisma = modulo.get<PrismaService>(PrismaService);
    db = prisma;
    await prisma.withTenantContext(null, true, () =>
      prisma.empresa.create({
        data: {
          id: empresaId,
          razonSocial: 'QA Propuesta IA',
          ruc: `2${empresaId.replace(/\D/g, '').padEnd(10, '0').slice(0, 10)}`,
          subdominio: `qa-${empresaId.slice(0, 8)}`,
          usuarios: {
            create: {
              id: usuarioId,
              usuario: 'qa',
              nombres: 'QA',
              apellidos: 'Propuesta',
              rol: 'ADMINISTRADOR_EMPRESA',
              passwordHash: 'sin-login',
            },
          },
        },
      }),
    );
    app = modulo.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(crearValidationPipe());
    await app.init();
    worker = modulo.get(PropuestaIaService);
    // Se ejecuta una vuelta real de la cola por prueba, sin competir con el temporizador.
    worker.onModuleDestroy();
  });

  afterAll(async () => {
    try {
      if (db) {
        await db.withTenantContext(null, true, () =>
          db!.$transaction(async (tx) => {
            await tx.trabajoAsync.deleteMany({
              where: { payload: { path: ['empresaId'], equals: empresaId } },
            });
            await tx.juegoRevision.deleteMany({ where: { empresaId } });
            await tx.pregunta.deleteMany({ where: { empresaId } });
            await tx.capsula.deleteMany({ where: { empresaId } });
            await tx.capacitacion.deleteMany({ where: { empresaId } });
            await tx.usuario.deleteMany({ where: { id: usuarioId, empresaId } });
            await tx.empresa.deleteMany({ where: { id: empresaId } });
          }),
        );
      }
    } finally {
      await app?.close();
      await db?.$disconnect();
      jest.restoreAllMocks();
    }
  });

  async function validar(cuerpo: { ejemplo: true } | { tema: string }) {
    const api = request(app!.getHttpServer());
    const previa = await api
      .post(`${ruta}/vista-previa`)
      .set('Cookie', cookie)
      .send(cuerpo)
      .expect(200);
    expect(JSON.parse(previa.body.json)).toBeDefined();
    await api.post(ruta).set('Cookie', cookie).send({ vistaPreviaId: previa.body.id }).expect(202);
    await worker.tomarTrabajoLocal();
    const { body } = await api.get(`${ruta}/${previa.body.id}`).set('Cookie', cookie).expect(200);
    return body;
  }

  it('guarda el demo en borrador y abre y califica los cinco juegos guardados', async () => {
    const resultado = await validar({ ejemplo: true });
    expect(resultado.paso).toBe('COMPLETO');
    const curso = await db!.withTenantContext(empresaId, false, () =>
      db!.capacitacion.findUniqueOrThrow({
        where: { id: resultado.cursoId },
        include: { capsulas: { orderBy: { orden: 'asc' }, include: { revisionesJuego: true } } },
      }),
    );
    expect(curso.estado).toBe('DRAFT');
    const api = request(app!.getHttpServer());
    const plantillas: string[] = [];
    for (const capsula of curso.capsulas.filter(({ tipo }) => tipo === 'JUEGO')) {
      const [revision] = capsula.revisionesJuego;
      expect(revision.estado).toBe('DRAFT');
      const juego = normalizeEvaluationContent(revision.contenido);
      plantillas.push(juego.templateId);
      const previa = `/api/capacitaciones/${curso.id}/capsulas/${capsula.id}/juego`;
      const { body } = await api.get(`${previa}/vista-previa`).set('Cookie', cookie).expect(200);
      expect(body.revisionId).toBe(revision.id);
      expect(getPublicGameSchema(juego)?.safeParse(body.payload).success).toBe(true);
      expect(JSON.stringify(body.payload)).not.toMatch(/"correctaId"|"explanation"/);
      if (juego.templateId === 'document_viewer') throw new Error('Se esperaba un minijuego.');
      const respuesta =
        juego.templateId === 'drag_drop_blocks'
          ? juego.data.steps.map(({ id }) => id)
          : juego.data.items.map(({ id, correctaId }) => ({ itemId: id, opcionId: correctaId }));
      const revisado = await api
        .post(`${previa}/${revision.id}/vista-previa`)
        .set('Cookie', cookie)
        .send(respuesta)
        .expect(201);
      expect(revisado.body.resultado.passed).toBe(true);
    }
    expect(plantillas).toEqual([
      'drag_drop_blocks',
      'classify_blocks',
      'match_pairs',
      'true_false',
      'decision_scenario',
    ]);
    const juegoConFoto = curso.capsulas.find(({ revisionesJuego }) =>
      revisionesJuego.some(
        ({ contenido }) => normalizeEvaluationContent(contenido).espaciosImagen?.length,
      ),
    )!;
    const juego = normalizeEvaluationContent(juegoConFoto.revisionesJuego[0].contenido);
    const [espacio] = juego.espaciosImagen!;
    const lista = `/api/capacitaciones/${curso.id}/imagenes-juegos`;
    await api.get(lista).expect(401);
    const fila = { ...espacio, juegoId: juegoConFoto.id, juegoTitulo: juegoConFoto.titulo };
    expect((await api.get(lista).set('Cookie', cookie).expect(200)).body).toEqual({
      titulo: curso.titulo,
      imagenes: [{ ...fila, completada: false }],
    });
    await api
      .put(`/api/capacitaciones/${curso.id}/capsulas/${juegoConFoto.id}/juego/borrador`)
      .set('Cookie', cookie)
      .send({ ...juego, assets: { [espacio.id]: '/fotos/demo.png' } })
      .expect(200);
    expect((await api.get(lista).set('Cookie', cookie).expect(200)).body.imagenes).toEqual([
      { ...fila, completada: true, imagenUrl: '/fotos/demo.png' },
    ]);
    expect(
      await db!.withTenantContext(empresaId, false, () =>
        db!.intentoJuego.count({ where: { empresaId } }),
      ),
    ).toBe(0);
    expect(corregirPropuesta).not.toHaveBeenCalled();
  });

  it('DEF-5021: conserva el borrador tras dos fallos y solo escribe el escenario corregido', async () => {
    const { cursoId } = await validar({ ejemplo: true });
    const leerRevisiones = () =>
      db!.withTenantContext(empresaId, false, () =>
        db!.juegoRevision.findMany({
          where: { empresaId, capsula: { capacitacionId: cursoId } },
          orderBy: { id: 'asc' },
        }),
      );
    const antes = await leerRevisiones();
    const escenario = antes.find(
      (r) => normalizeEvaluationContent(r.contenido).templateId === 'decision_scenario',
    )!;
    const otro = antes.find(
      (r) => normalizeEvaluationContent(r.contenido).templateId === 'true_false',
    )!;
    const valido = normalizeEvaluationContent(escenario.contenido);
    const imposible = JSON.stringify({ ...valido, config: { ...valido.config, passingScore: 70 } });
    const generar = () =>
      request(app!.getHttpServer())
        .post(
          `/api/capacitaciones/${cursoId}/capsulas/${escenario.capsulaId}/juego/generar-escenario`,
        )
        .set('Cookie', cookie)
        .send({ tema: 'Control de riesgos' });
    completar
      .mockResolvedValueOnce(imposible)
      .mockResolvedValueOnce(JSON.stringify(otro.contenido));
    await generar().expect(502);
    expect(completar).toHaveBeenCalledTimes(2);
    expect(await leerRevisiones()).toEqual(antes);

    completar.mockClear();
    completar.mockResolvedValueOnce(imposible).mockResolvedValueOnce(
      JSON.stringify({
        ...valido,
        config: { ...valido.config, passingScore: 1 },
      }),
    );
    await generar().expect(201);
    expect(completar).toHaveBeenCalledTimes(2);
    const despues = await leerRevisiones();
    expect(despues).toHaveLength(antes.length);
    expect(despues.find((r) => r.id === escenario.id)?.contenido).toMatchObject({
      templateId: 'decision_scenario',
      config: { passingScore: 1 },
    });
  });

  it('informa dos salidas inválidas sin guardar otro curso', async () => {
    const contarCursos = () =>
      db!.withTenantContext(empresaId, false, () =>
        db!.capacitacion.count({ where: { empresaId } }),
      );
    const antes = await contarCursos();
    const resultado = await validar({ tema: 'Propuesta con formato inválido' });
    expect(resultado.paso).toBe('FALLIDO');
    expect(resultado.informe.map(({ intento }: { intento: number }) => intento)).toEqual([1, 2]);
    expect(corregirPropuesta).toHaveBeenCalledTimes(1);
    expect(await contarCursos()).toBe(antes);
  });

  it('DEF-5020: dos propuestas con un juego sin tiempo no crean un curso en PostgreSQL', async () => {
    const valida = salidaEjemplo(
      {
        titulo: 'Seguridad',
        descripcion: 'Prevención',
        categoria: 'SST',
        duracionMinutos: 10,
        intentos: 1,
        notaMinima: 11,
      },
      'valido',
      false,
      { todosLosMinijuegos: true },
    );
    const sinTiempo = JSON.stringify(JSON.parse(valida), (clave, valor) =>
      clave === 'segundos' ? undefined : valor,
    );
    generarSalida.mockReturnValueOnce(sinTiempo);
    corregirPropuesta.mockResolvedValueOnce(sinTiempo);
    const contarCursos = () =>
      db!.withTenantContext(empresaId, false, () =>
        db!.capacitacion.count({ where: { empresaId } }),
      );
    const antes = await contarCursos();
    const resultado = await validar({ tema: 'Juego sin tiempo' });
    expect(resultado.paso).toBe('FALLIDO');
    expect(resultado.informe).toEqual(
      [1, 2].map((intento) => ({
        intento,
        errores: [expect.objectContaining({ ruta: 'juegos.3.contenido.data.segundos' })],
      })),
    );
    expect(await contarCursos()).toBe(antes);
  });
});
