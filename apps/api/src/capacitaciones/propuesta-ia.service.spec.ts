import type { EjemploPropuestaIa } from '@apollo/schemas';
import { JobProcessorRegistry } from '../jobs/job-processor.registry';
import type { JobsService } from '../jobs/jobs.service';
import type { PrismaService } from '../prisma/prisma.service';
import { GENERAR_EXAMEN, PropuestaIaService } from './propuesta-ia.service';
import type { ContenidoIaService } from './contenido-ia.service';
import type { UsuarioSesion } from '../auth/decoradores';
import { salidaEjemplo } from './propuesta-ia.ejemplos';
import { propuestaCursoIaSchema, validarJuegoAutor } from '@apollo/schemas';

function escenario(ejemplo: EjemploPropuestaIa) {
  const ficha = {
    titulo: 'Control de riesgos',
    descripcion: 'Ejemplo',
    categoria: 'SST',
    duracionMinutos: 15,
    notaMinima: 11,
    intentos: 1,
  };
  const json = salidaEjemplo(ficha, ejemplo, false);
  const corregirPropuesta = jest.fn().mockResolvedValue(salidaEjemplo(ficha, ejemplo, true));
  const previsualizarPropuesta = jest.fn();
  const tx = {
    trabajoAsync: { updateMany: jest.fn().mockResolvedValue({ count: 1 }), update: jest.fn() },
    usuario: { findFirst: jest.fn().mockResolvedValue({ id: 'autor' }) },
    capacitacion: { create: jest.fn().mockResolvedValue({ id: 'curso' }) },
    capsula: { createMany: jest.fn(), create: jest.fn() },
    pregunta: { createMany: jest.fn() },
    usoIaModelo: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
  };
  const db = {
    trabajoAsync: {
      create: jest.fn().mockResolvedValue({ id: 'trabajo' }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findFirst: jest.fn().mockResolvedValue({
        payload: {
          tema: 'Control de riesgos',
          json,
          propuestaId: 'c56e98ad-a2ce-4aed-bdd3-8ac7dab00003',
          transporte: 'local',
          usuarioId: 'c56e98ad-a2ce-4aed-bdd3-8ac7dab00001',
          empresaId: 'c56e98ad-a2ce-4aed-bdd3-8ac7dab00002',
        },
      }),
    },
    withTenantContext: (_empresa: string, _plataforma: boolean, accion: () => unknown) => accion(),
    $transaction: (accion: (db: typeof tx) => unknown) => accion(tx),
  };
  const registry = new JobProcessorRegistry();
  const servicio = new PropuestaIaService(
    db as unknown as PrismaService,
    {} as JobsService,
    registry,
    { corregirPropuesta, previsualizarPropuesta } as unknown as ContenidoIaService,
  );
  async function ejecutar() {
    servicio.onModuleInit();
    try {
      await registry.process(
        {
          type: GENERAR_EXAMEN,
          jobId: 'trabajo',
          payload: {},
          schemaVersion: 1,
          createdAt: new Date().toISOString(),
        },
        1,
      );
    } finally {
      servicio.onModuleDestroy();
    }
  }
  return { db, tx, ejecutar, json, corregirPropuesta, previsualizarPropuesta, servicio };
}

test('el worker guarda cápsula, pregunta y revisión de juego cuando la corrección pasa Zod', async () => {
  const { db, tx, ejecutar, json, corregirPropuesta } = escenario('recuperable');
  await ejecutar();
  expect(
    db.trabajoAsync.updateMany.mock.calls.map(([llamada]) => llamada.data.resultado.paso),
  ).toEqual(['VALIDANDO', 'REINTENTANDO', 'GUARDANDO']);
  expect(tx.capacitacion.create).toHaveBeenCalledTimes(1);
  expect(tx.capsula.createMany).toHaveBeenCalledTimes(1);
  expect(tx.capsula.create).toHaveBeenCalledTimes(1);
  expect(tx.pregunta.createMany).toHaveBeenCalledTimes(1);
  expect(corregirPropuesta).toHaveBeenCalledTimes(1);
  expect(corregirPropuesta).toHaveBeenCalledWith(
    'c56e98ad-a2ce-4aed-bdd3-8ac7dab00002',
    'c56e98ad-a2ce-4aed-bdd3-8ac7dab00001',
    'Control de riesgos',
    json,
    expect.stringContaining('capsulas.0.questions.0.correctOptionIds.0'),
    'c56e98ad-a2ce-4aed-bdd3-8ac7dab00003',
  );
  expect(tx.usoIaModelo.updateMany).toHaveBeenCalledWith({
    where: {
      empresaId: 'c56e98ad-a2ce-4aed-bdd3-8ac7dab00002',
      propuestaId: 'c56e98ad-a2ce-4aed-bdd3-8ac7dab00003',
      usuarioId: 'c56e98ad-a2ce-4aed-bdd3-8ac7dab00001',
    },
    data: { capacitacionId: 'curso' },
  });
  expect(tx.trabajoAsync.update).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        resultado: expect.objectContaining({
          paso: 'COMPLETO',
          cursoId: 'curso',
          informe: [expect.objectContaining({ intento: 1 })],
        }),
      }),
    }),
  );
});

test.each([true, false])(
  'DEF-5020: reintenta una propuesta sin reloj y solo guarda si se corrige (%s)',
  async (corregida) => {
    const { db, tx, ejecutar, servicio, previsualizarPropuesta, corregirPropuesta, json } =
      escenario('valido');
    const ficha = propuestaCursoIaSchema.parse(JSON.parse(json)).ficha;
    const valida = salidaEjemplo(ficha, 'valido', false, { todosLosMinijuegos: true });
    const propuesta = propuestaCursoIaSchema.parse(JSON.parse(valida));
    const juego = propuesta.juegos.find((j) => j.contenido.templateId === 'true_false')!;
    delete juego.contenido.data.segundos;
    const invalida = JSON.stringify({ ...propuesta, juegos: [juego] });
    previsualizarPropuesta.mockImplementationOnce((_empresa, _usuario, _tema, guardar) =>
      guardar(invalida),
    );
    corregirPropuesta.mockResolvedValueOnce(corregida ? valida : invalida);
    await servicio.vistaPrevia(
      {
        id: 'c56e98ad-a2ce-4aed-bdd3-8ac7dab00001',
        empresaId: 'c56e98ad-a2ce-4aed-bdd3-8ac7dab00002',
        rol: 'ADMINISTRADOR_EMPRESA',
        usuario: 'admin',
        email: null,
      },
      'Control de riesgos',
    );
    const { payload } = db.trabajoAsync.create.mock.calls[0][0].data;
    db.trabajoAsync.findFirst.mockResolvedValueOnce({ payload });
    await ejecutar();
    expect(previsualizarPropuesta).toHaveBeenCalledTimes(1);
    expect(corregirPropuesta).toHaveBeenCalledTimes(1);
    expect(corregirPropuesta.mock.calls[0][4]).toContain('juegos.0.contenido.data.segundos');
    expect(db.trabajoAsync.updateMany.mock.calls.map(([c]) => c.data.resultado.paso)).toEqual([
      'VALIDANDO',
      'REINTENTANDO',
      corregida ? 'GUARDANDO' : 'FALLIDO',
    ]);
    expect(tx.capacitacion.create).toHaveBeenCalledTimes(corregida ? 1 : 0);
    expect(tx.capsula.create).toHaveBeenCalledTimes(corregida ? 5 : 0);
  },
);

test('dos salidas inválidas dejan el informe y no crean contenido', async () => {
  const { db, tx, ejecutar } = escenario('invalido');
  await ejecutar();
  expect(tx.capacitacion.create).not.toHaveBeenCalled();
  expect(tx.capsula.createMany).not.toHaveBeenCalled();
  expect(tx.pregunta.createMany).not.toHaveBeenCalled();
  expect(db.trabajoAsync.updateMany).toHaveBeenLastCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        resultado: expect.objectContaining({
          paso: 'FALLIDO',
          informe: [
            expect.objectContaining({
              intento: 1,
              errores: [
                expect.objectContaining({ ruta: 'capsulas.0.questions.0.correctOptionIds.0' }),
              ],
            }),
            expect.objectContaining({
              intento: 2,
              errores: [
                expect.objectContaining({ ruta: 'capsulas.0.questions.0.correctOptionIds.0' }),
              ],
            }),
          ],
        }),
      }),
    }),
  );
});

test('permite revisar y corregir la última salida fallida sin crear el curso', async () => {
  const { db, tx, servicio, corregirPropuesta, json } = escenario('invalido');
  const sesion: UsuarioSesion = {
    id: 'c56e98ad-a2ce-4aed-bdd3-8ac7dab00001',
    empresaId: 'c56e98ad-a2ce-4aed-bdd3-8ac7dab00002',
    rol: 'ADMINISTRADOR_EMPRESA',
    usuario: 'admin',
    email: null,
  };
  const ultimaSalida = '{"ficha":null}';
  const resultado = {
    paso: 'FALLIDO',
    informe: [{ intento: 2, errores: [{ ruta: 'ficha', mensaje: 'Completa la ficha' }] }],
    json: ultimaSalida,
  };
  db.trabajoAsync.findFirst.mockResolvedValue({
    estado: 'COMPLETADO',
    resultado,
    payload: {
      tema: 'Control de riesgos',
      json,
      origen: 'IA',
      transporte: 'local',
      usuarioId: sesion.id,
      empresaId: sesion.empresaId,
      propuestaId: 'c56e98ad-a2ce-4aed-bdd3-8ac7dab00003',
    },
  } as never);
  expect(await servicio.estado(sesion, 'fallida')).toMatchObject({
    paso: 'FALLIDO',
    json: ultimaSalida,
    origen: 'IA',
  });
  await expect(servicio.corregir(sesion, 'fallida', 'Ajusta el objetivo')).resolves.toMatchObject({
    id: 'trabajo',
  });
  expect(corregirPropuesta).toHaveBeenCalledWith(
    sesion.empresaId,
    sesion.id,
    'Control de riesgos',
    ultimaSalida,
    expect.stringContaining('ficha: Completa la ficha\nAjusta el objetivo'),
    'c56e98ad-a2ce-4aed-bdd3-8ac7dab00003',
  );
  expect(tx.capacitacion.create).not.toHaveBeenCalled();
  db.trabajoAsync.findFirst.mockResolvedValueOnce(null);
  await expect(servicio.corregir(sesion, 'otra-empresa', '')).rejects.toMatchObject({
    status: 404,
  });
});

test('una salida válida crea un solo borrador sin pasar por el reintento', async () => {
  const { db, tx, ejecutar, corregirPropuesta } = escenario('valido');
  await ejecutar();
  expect(
    db.trabajoAsync.updateMany.mock.calls.map(([llamada]) => llamada.data.resultado.paso),
  ).toEqual(['VALIDANDO', 'GUARDANDO']);
  expect(tx.capacitacion.create).toHaveBeenCalledTimes(1);
  expect(corregirPropuesta).not.toHaveBeenCalled();
});

test('el examen de prueba pasa el mismo worker sin usar el proveedor', async () => {
  const { db, tx, ejecutar, servicio, previsualizarPropuesta, corregirPropuesta } =
    escenario('valido');
  const previa = await servicio.vistaPreviaEjemplo({
    id: 'c56e98ad-a2ce-4aed-bdd3-8ac7dab00001',
    empresaId: 'c56e98ad-a2ce-4aed-bdd3-8ac7dab00002',
    rol: 'ADMINISTRADOR_EMPRESA',
    usuario: 'admin',
    email: null,
  });
  const { payload } = db.trabajoAsync.create.mock.calls[0][0].data;
  expect(payload).toMatchObject({ origen: 'EJEMPLO', json: previa.json });
  const propuesta = propuestaCursoIaSchema.parse(JSON.parse(previa.json));
  expect(propuesta.juegos.map(({ contenido }) => contenido.templateId)).toEqual([
    'drag_drop_blocks',
    'classify_blocks',
    'match_pairs',
    'true_false',
    'decision_scenario',
  ]);
  for (const { contenido } of propuesta.juegos) {
    expect(() => validarJuegoAutor(contenido)).not.toThrow();
  }
  expect(
    JSON.parse(previa.json).juegos.find(
      ({ contenido }) => contenido.templateId === 'decision_scenario',
    ).contenido.version,
  ).toBe('1.1');
  expect(propuesta.juegos[0]?.contenido.espaciosImagen).toEqual([
    { id: 'foto-1', descripcion: expect.stringContaining('inspección inicial') },
  ]);
  expect(tx.capacitacion.create).not.toHaveBeenCalled();
  db.trabajoAsync.findFirst.mockResolvedValue({ payload });
  await ejecutar();
  expect(previsualizarPropuesta).not.toHaveBeenCalled();
  expect(corregirPropuesta).not.toHaveBeenCalled();
  expect(tx.capacitacion.create).toHaveBeenCalledTimes(1);
  expect(tx.pregunta.createMany).toHaveBeenCalledTimes(1);
  expect(tx.capsula.create).toHaveBeenCalledTimes(5);
  for (const [indice, juego] of propuesta.juegos.entries()) {
    expect(tx.capsula.create).toHaveBeenNthCalledWith(indice + 1, {
      data: expect.objectContaining({
        tipo: 'JUEGO',
        titulo: juego.titulo,
        revisionesJuego: { create: { empresaId: payload.empresaId, contenido: juego.contenido } },
      }),
    });
  }
});

test('confirma la misma vista previa una sola vez y no acepta una de otra empresa', async () => {
  const { json } = escenario('valido');
  const sesion = {
    id: 'c56e98ad-a2ce-4aed-bdd3-8ac7dab00001',
    empresaId: 'c56e98ad-a2ce-4aed-bdd3-8ac7dab00002',
    rol: 'ADMINISTRADOR_EMPRESA',
    usuario: 'admin',
    email: null,
  } satisfies UsuarioSesion;
  const previa = {
    tipo: 'PREVIA_PROPUESTA_IA',
    estado: 'COMPLETADO',
    creadoEn: new Date(),
    sqsMessageId: null,
    payload: {
      empresaId: sesion.empresaId,
      usuarioId: sesion.id,
      tema: 'Control de riesgos',
      json,
      transporte: 'local',
    },
  };
  const findFirst = jest
    .fn()
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce(previa)
    .mockResolvedValueOnce({ ...previa, tipo: GENERAR_EXAMEN, estado: 'PENDIENTE' });
  const updateMany = jest.fn().mockResolvedValue({ count: 1 });
  const servicio = new PropuestaIaService(
    { trabajoAsync: { findFirst, updateMany } } as unknown as PrismaService,
    {} as JobsService,
    new JobProcessorRegistry(),
    {} as ContenidoIaService,
  );
  await expect(
    servicio.iniciar({ ...sesion, empresaId: 'otra-empresa' }, 'previa'),
  ).rejects.toMatchObject({ status: 404 });
  expect(updateMany).not.toHaveBeenCalled();
  await expect(servicio.iniciar(sesion, 'previa')).resolves.toEqual({ id: 'previa' });
  await expect(servicio.iniciar(sesion, 'previa')).resolves.toEqual({ id: 'previa' });
  expect(updateMany).toHaveBeenCalledTimes(1);
  expect(updateMany).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({ tipo: GENERAR_EXAMEN, estado: 'PENDIENTE' }),
    }),
  );
  expect(findFirst).toHaveBeenLastCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({
        AND: [
          { payload: { path: ['empresaId'], equals: sesion.empresaId } },
          { payload: { path: ['usuarioId'], equals: sesion.id } },
        ],
      }),
    }),
  );
});
