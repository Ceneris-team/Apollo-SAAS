import { Logger } from '@nestjs/common';
import { writeFile } from 'node:fs/promises';
import type { JobProcessor, JobProcessorRegistry } from '../jobs/job-processor.registry';
import type { PrismaService } from '../prisma/prisma.service';
import type { AlmacenMaterial } from '../materiales/almacen';
import type { AiGatewayService } from '../ai-gateway/ai-gateway.service';
import type { CreditosIaService } from '../limites/creditos-ia.service';
import type { JobsService } from '../jobs/jobs.service';
import type { UsuarioSesion } from '../auth/decoradores';
import { PaqueteIaService } from './paquete-ia.service';

const EMPRESA_ID = '8be0b8d5-b013-40d0-9721-3a65b055db90';
const CURSO_ID = 'e4722386-659e-4524-8fd3-a01a3dab6cf6';
const USUARIO_ID = '8af6a45e-93f6-4bdb-af13-9606543463e3';
const GENERACION_ID = '79529f41-ef58-437d-aef4-e853f3c1dc34';
const MATERIAL_ID = 'f960ace8-2c60-43ea-b779-a6ef09f110da';
const supervisor = {
  id: USUARIO_ID,
  email: null,
  usuario: 'supervisor',
  empresaId: EMPRESA_ID,
  rol: 'SUPERVISOR',
} satisfies UsuarioSesion;

function crearServicio() {
  const curso = { id: CURSO_ID, empresaId: EMPRESA_ID, estado: 'DRAFT' };
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([curso]),
    capacitacion: {
      findFirst: jest
        .fn()
        .mockResolvedValue({ id: CURSO_ID, versionCapsulas: 0, versionPreguntas: 0 }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    materialCapacitacion: {
      findFirst: jest.fn().mockResolvedValue({
        extension: 'mp4',
        metadatos: { duracionSegundos: 600 },
      }),
    },
    capsula: {
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({ id: 'capsula-id' }),
    },
    pregunta: {
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({ id: 'pregunta-id' }),
    },
    juegoRevision: { create: jest.fn().mockResolvedValue({ id: 'juego-id' }) },
    generacionPaqueteIa: {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: GENERACION_ID }),
      update: jest.fn().mockResolvedValue({}),
    },
  };
  const db = {
    capsula: tx.capsula,
    pregunta: tx.pregunta,
    capacitacion: { findFirst: jest.fn().mockResolvedValue(curso) },
    materialCapacitacion: {
      findMany: jest.fn().mockResolvedValue([
        {
          extension: 'pdf',
          estado: 'LISTO',
          renderEstado: 'LISTO',
          transcripcionEstado: 'NO_APLICA',
        },
      ]),
    },
    generacionPaqueteIa: {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: GENERACION_ID }),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    $transaction: jest.fn(async (action: (transaction: typeof tx) => Promise<unknown>) =>
      action(tx),
    ),
    withTenantContext: jest.fn(
      async (_empresaId: string, _plataforma: boolean, action: () => Promise<unknown>) => action(),
    ),
  };
  const jobs = { encolar: jest.fn().mockResolvedValue({ id: 'trabajo-id' }) };
  const processors = { register: jest.fn() };
  const ai = { completar: jest.fn().mockResolvedValue('esto no es json') };
  const creditos = {
    consumir: jest.fn().mockResolvedValue({ id: 'movimiento-id' }),
    devolver: jest.fn().mockResolvedValue(undefined),
  };
  const almacen = { existe: jest.fn(), descargar: jest.fn() };
  const servicio = new PaqueteIaService(
    db as unknown as PrismaService,
    jobs as unknown as JobsService,
    processors as unknown as JobProcessorRegistry,
    ai as unknown as AiGatewayService,
    creditos as unknown as CreditosIaService,
    almacen as unknown as AlmacenMaterial,
  );
  return { servicio, db, tx, jobs, processors, ai, creditos, almacen };
}

describe('PaqueteIaService', () => {
  it('encola la generación después de verificar materiales procesados', async () => {
    const { servicio, db, jobs } = crearServicio();

    await expect(servicio.iniciar(supervisor, CURSO_ID)).resolves.toEqual({
      id: GENERACION_ID,
      estado: 'PENDIENTE',
    });

    expect(db.materialCapacitacion.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { capacitacionId: CURSO_ID, empresaId: EMPRESA_ID } }),
    );
    expect(jobs.encolar).toHaveBeenCalledWith(
      'GENERAR_PAQUETE_CAPACITACION',
      expect.objectContaining({ capacitacionId: CURSO_ID, empresaId: EMPRESA_ID }),
    );
  });

  it('DEF-95: traduce el fallo al intentar enviar la generación a la cola', async () => {
    const { servicio, db, jobs } = crearServicio();
    jobs.encolar.mockRejectedValueOnce(
      new Error(
        'No hay una cola de trabajos configurada. Configura SQS_QUEUE_URL y vuelve a intentarlo.',
      ),
    );

    await expect(servicio.iniciar(supervisor, CURSO_ID)).rejects.toThrow(
      'No hay una cola de trabajos configurada',
    );
    expect(db.generacionPaqueteIa.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          estado: 'ERROR',
          motivo: expect.stringContaining('No se pudo encolar'),
        }),
      }),
    );
  });

  it.each(['PENDIENTE', 'PROCESANDO', 'COMPLETADO'])(
    'bloquea otra generación si el curso tiene un paquete en estado %s',
    async (estado) => {
      const { servicio, tx, jobs } = crearServicio();
      tx.generacionPaqueteIa.findFirst.mockResolvedValue({ estado });

      await expect(servicio.iniciar(supervisor, CURSO_ID)).rejects.toMatchObject({ status: 409 });
      expect(tx.generacionPaqueteIa.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ capacitacionId: CURSO_ID, empresaId: EMPRESA_ID }),
        }),
      );
      expect(tx.generacionPaqueteIa.create).not.toHaveBeenCalled();
      expect(jobs.encolar).not.toHaveBeenCalled();
    },
  );

  it.each(['PREGUNTAS', 'CAPSULAS'] as const)(
    'permite ampliar con %s después de completar el paquete',
    async (modo) => {
      const { servicio, tx, jobs } = crearServicio();
      await servicio.iniciar(supervisor, CURSO_ID, modo);
      expect(tx.generacionPaqueteIa.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ estado: { in: ['PENDIENTE', 'PROCESANDO'] } }),
        }),
      );
      expect(jobs.encolar).toHaveBeenCalledWith(
        'GENERAR_PAQUETE_CAPACITACION',
        expect.objectContaining({ modo }),
      );
    },
  );

  it('rechaza una ampliación concurrente', async () => {
    const { servicio, tx, jobs } = crearServicio();
    tx.generacionPaqueteIa.findFirst.mockResolvedValue({ estado: 'PROCESANDO' });
    await expect(servicio.iniciar(supervisor, CURSO_ID, 'PREGUNTAS')).rejects.toMatchObject({
      status: 409,
    });
    expect(jobs.encolar).not.toHaveBeenCalled();
  });

  it('rechaza el documento sin texto antes de consumir créditos o llamar a la IA', async () => {
    const { servicio, db, processors, ai, creditos, almacen } = crearServicio();
    db.materialCapacitacion.findMany.mockResolvedValue([
      {
        id: MATERIAL_ID,
        nombre: 'escaneado.pdf',
        estado: 'LISTO',
        extension: 'pdf',
        renderEstado: 'LISTO',
        render: { prefijo: 'documentos/demo/' },
      },
    ]);
    almacen.existe.mockResolvedValue(100);
    almacen.descargar.mockImplementation((_clave: string, ruta: string) =>
      writeFile(ruta, JSON.stringify({ paginas: ['', '   ', null] })),
    );
    servicio.onModuleInit();
    const [, procesar] = processors.register.mock.calls[0] as [string, JobProcessor];

    await procesar(
      {
        generacionId: GENERACION_ID,
        capacitacionId: CURSO_ID,
        empresaId: EMPRESA_ID,
        usuarioId: USUARIO_ID,
      },
      { jobId: GENERACION_ID, attempt: 1 },
    );

    expect(creditos.consumir).not.toHaveBeenCalled();
    expect(ai.completar).not.toHaveBeenCalled();
    expect(db.generacionPaqueteIa.update).toHaveBeenLastCalledWith({
      where: { id: GENERACION_ID },
      data: {
        estado: 'ERROR',
        motivo:
          'El PDF no contiene texto extraíble. Convierte las páginas a texto o sube una versión con contenido legible.',
      },
    });
  });

  it('intenta una vez más ante salida inválida y deja la generación para revisión manual', async () => {
    const registro = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { servicio, db, processors, ai, creditos } = crearServicio();
    let procesador: JobProcessor | undefined;
    (processors.register as jest.Mock).mockImplementation(
      (_tipo: string, handler: JobProcessor) => {
        procesador = handler;
      },
    );
    servicio.onModuleInit();
    db.materialCapacitacion.findMany.mockResolvedValueOnce([]);

    await procesador?.(
      {
        generacionId: GENERACION_ID,
        empresaId: EMPRESA_ID,
        capacitacionId: CURSO_ID,
        usuarioId: USUARIO_ID,
      },
      { jobId: GENERACION_ID, attempt: 1 },
    );

    expect(ai.completar).toHaveBeenCalledTimes(2);
    expect(creditos.devolver).toHaveBeenCalledWith('movimiento-id');
    expect(db.generacionPaqueteIa.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { id: GENERACION_ID },
        data: { estado: 'REVISION_MANUAL', motivo: expect.any(String) },
      }),
    );
    const avisos = registro.mock.calls.map(([aviso]) => String(aviso));
    registro.mockRestore();
    expect(avisos).toHaveLength(2);
    expect(avisos[0]).toContain(GENERACION_ID);
    expect(avisos[0]).toContain('contenido: La salida debe ser JSON válido');
    expect(avisos.join()).not.toContain('esto no es json');
  });

  it.each(['COMPLETO', 'PREGUNTAS', 'CAPSULAS'] as const)(
    'guarda la generación %s en borrador y avanza las versiones correspondientes',
    async (modo) => {
      const { servicio, db, tx, processors, ai } = crearServicio();
      db.materialCapacitacion.findMany.mockResolvedValue([
        {
          id: MATERIAL_ID,
          extension: 'mp4',
          nombre: 'prevencion.mp4',
          estado: 'LISTO',
          renderEstado: 'NO_APLICA',
          render: null,
          transcripcionEstado: 'LISTO',
          transcripcion: [{ inicioSeg: 0, finSeg: 600, texto: 'Revisa el área antes de iniciar.' }],
          metadatos: { duracionSegundos: 600 },
        },
      ]);
      ai.completar.mockResolvedValue(
        JSON.stringify({
          resumen: 'Resumen del material.',
          capsulas: [
            {
              materialId: MATERIAL_ID,
              titulo: 'Revisión del área',
              resumen: 'Identifica peligros antes de iniciar.',
              video: { inicioSeg: 0, finSeg: 180 },
              preguntas: [
                {
                  id: 'pregunta-ia-1',
                  type: 'OPCION_UNICA',
                  questionText: '¿Qué se hace primero?',
                  options: [
                    { id: 'opcion-a', text: 'Revisar el área' },
                    { id: 'opcion-b', text: 'Iniciar inmediatamente' },
                  ],
                  correctOptionIds: ['opcion-a'],
                  explanation: 'La revisión permite detectar peligros.',
                  videoSecond: 60,
                  sourceReference: { videoTimestampStart: 0, videoTimestampEnd: 120 },
                },
              ],
            },
          ],
          escenarios: [
            {
              situacion: 'Se detecta un peligro en el área.',
              opciones: [
                { eleccion: 'Detener la tarea', consecuencia: 'Se evita la exposición.' },
                { eleccion: 'Continuar', consecuencia: 'Aumenta el riesgo.' },
              ],
            },
          ],
          juegos: [
            {
              titulo: 'Orden de inspección',
              descripcion: 'Ordena la secuencia de inspección.',
              espaciosImagen: [
                {
                  id: 'foto-1',
                  descripcion: '  Foto de un área de trabajo para el paso Observar.  ',
                },
              ],
              pasos: [
                { texto: 'Observar', icono: 'eye', explicacion: 'Identifica condiciones.' },
                { texto: 'Señalizar', explicacion: 'Avisa sobre el peligro.' },
                { texto: 'Reportar', explicacion: 'Solicita corrección.' },
              ],
            },
          ],
        }),
      );
      let procesador: JobProcessor | undefined;
      (processors.register as jest.Mock).mockImplementation(
        (_tipo: string, handler: JobProcessor) => {
          procesador = handler;
        },
      );
      servicio.onModuleInit();

      await procesador?.(
        {
          generacionId: GENERACION_ID,
          empresaId: EMPRESA_ID,
          capacitacionId: CURSO_ID,
          usuarioId: USUARIO_ID,
          modo,
        },
        { jobId: GENERACION_ID, attempt: 1 },
      );

      expect(ai.completar.mock.calls[0]?.[0].messages[1].content).toContain('[0-600s]');
      expect(ai.completar).toHaveBeenCalledTimes(1);
      expect(ai.completar.mock.calls[0]?.[0].messages[0].content).toContain('No generes imágenes');
      expect(tx.capacitacion.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            versionCapsulas: 0,
            versionPreguntas: 0,
          }),
          data: {
            ...(modo === 'COMPLETO' ? { descripcion: 'Resumen del material.' } : {}),
            ...(modo !== 'PREGUNTAS' ? { versionCapsulas: { increment: 1 } } : {}),
            versionPreguntas: { increment: 1 },
          },
        }),
      );
      if (modo === 'PREGUNTAS') {
        expect(tx.capsula.create).not.toHaveBeenCalled();
        expect(tx.juegoRevision.create).not.toHaveBeenCalled();
        expect(tx.pregunta.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({ capsulaId: null, segundo: null, origen: 'IA' }),
          }),
        );
      } else {
        expect(tx.capsula.create.mock.calls[0]?.[0]).toEqual(
          expect.objectContaining({
            data: expect.objectContaining({
              tipo: 'VIDEO',
              generadaPorIa: true,
              contenido: { inicioSeg: 0, finSeg: 180 },
            }),
          }),
        );
        expect(tx.pregunta.create.mock.calls[0]?.[0]).toEqual(
          expect.objectContaining({
            data: expect.objectContaining({ segundo: 60, origen: 'IA' }),
          }),
        );
        expect(tx.juegoRevision.create).toHaveBeenCalledWith({
          data: expect.objectContaining({
            capsulaId: 'capsula-id',
            estado: 'DRAFT',
            contenido: expect.objectContaining({
              espaciosImagen: [
                { id: 'foto-1', descripcion: 'Foto de un área de trabajo para el paso Observar.' },
              ],
            }),
          }),
        });
        expect(tx.juegoRevision.create.mock.calls[0]?.[0].data.contenido.data.steps[0].icono).toBe(
          'eye',
        );
        expect(tx.juegoRevision.create.mock.calls[0]?.[0].data.contenido.assets).toBeUndefined();
        expect(tx.capsula.create).toHaveBeenLastCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({ tipo: 'JUEGO', generadaPorIa: true }),
          }),
        );
      }
      expect(tx.generacionPaqueteIa.update).toHaveBeenLastCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            estado: 'COMPLETADO',
            resultado: expect.objectContaining({
              escenarios:
                modo === 'PREGUNTAS'
                  ? []
                  : [
                      expect.objectContaining({
                        situacion: 'Se detecta un peligro en el área.',
                      }),
                    ],
            }),
          }),
        }),
      );
    },
  );

  it('DEF-228: guarda el materialId de cada pregunta de video al ampliar el banco', async () => {
    const materialVideo2 = 'c4bd0085-d10b-4021-9ced-790db9150c86';
    const materialSlide = '81debe35-a18c-40ee-b916-138d7bec1a84';
    const materiales = [
      {
        id: MATERIAL_ID,
        extension: 'mp4',
        nombre: 'Altura.mp4',
        estado: 'LISTO',
        renderEstado: 'NO_APLICA',
        render: null,
        transcripcionEstado: 'LISTO',
        transcripcion: [{ inicioSeg: 0, finSeg: 30, texto: 'Revisa el arnés de altura.' }],
        metadatos: { duracionSegundos: 300 },
      },
      {
        id: materialVideo2,
        extension: 'mp4',
        nombre: 'Escaleras.mp4',
        estado: 'LISTO',
        renderEstado: 'NO_APLICA',
        render: null,
        transcripcionEstado: 'LISTO',
        transcripcion: [{ inicioSeg: 60, finSeg: 90, texto: 'Asegura la escalera.' }],
        metadatos: { duracionSegundos: 300 },
      },
      {
        id: materialSlide,
        extension: 'pdf',
        nombre: 'Anclajes.pdf',
        estado: 'LISTO',
        renderEstado: 'LISTO',
        render: { prefijo: 'empresa/material/anclajes/', paginas: 2 },
        transcripcionEstado: 'NO_APLICA',
        transcripcion: null,
        metadatos: { paginas: 2 },
      },
    ];
    const porMaterial = new Map(materiales.map((material) => [material.id, material]));
    const { servicio, db, tx, processors, ai, almacen } = crearServicio();
    db.materialCapacitacion.findMany.mockResolvedValue(materiales);
    tx.materialCapacitacion.findFirst.mockImplementation(
      async ({ where }) => porMaterial.get(where.id) ?? null,
    );
    almacen.existe.mockResolvedValue(100);
    almacen.descargar.mockImplementation(async (_key, ruta) => {
      await writeFile(ruta, JSON.stringify({ paginas: ['Tema inicial.', 'Punto de anclaje.'] }));
    });
    const question = (id: string, sourceReference: object, videoSecond?: number) => ({
      id,
      type: 'OPCION_UNICA',
      questionText: `Pregunta ${id}`,
      options: [
        { id: 'a', text: 'Primera opción' },
        { id: 'b', text: 'Segunda opción' },
      ],
      correctOptionIds: ['a'],
      explanation: 'La fuente confirma la respuesta.',
      ...(videoSecond === undefined ? {} : { videoSecond }),
      sourceReference,
    });
    ai.completar.mockResolvedValue(
      JSON.stringify({
        resumen: 'Resumen del material.',
        capsulas: [
          {
            materialId: MATERIAL_ID,
            titulo: 'Altura',
            resumen: 'Uso del arnés.',
            video: { inicioSeg: 0, finSeg: 180 },
            preguntas: [
              question('p-altura', { videoTimestampStart: 0, videoTimestampEnd: 30 }, 10),
            ],
          },
          {
            materialId: materialVideo2,
            titulo: 'Escaleras',
            resumen: 'Aseguramiento de la escalera.',
            video: { inicioSeg: 60, finSeg: 240 },
            preguntas: [
              question('p-escaleras', { videoTimestampStart: 60, videoTimestampEnd: 90 }, 70),
            ],
          },
          {
            materialId: materialSlide,
            titulo: 'Anclajes',
            resumen: 'Puntos de anclaje.',
            diapositivas: { desde: 1, hasta: 2 },
            preguntas: [question('p-anclajes', { slideNumber: 2 })],
          },
        ],
        escenarios: [],
        juegos: [],
      }),
    );

    let procesador: JobProcessor | undefined;
    (processors.register as jest.Mock).mockImplementation(
      (_tipo: string, handler: JobProcessor) => {
        procesador = handler;
      },
    );
    servicio.onModuleInit();
    await procesador?.(
      {
        generacionId: GENERACION_ID,
        empresaId: EMPRESA_ID,
        capacitacionId: CURSO_ID,
        usuarioId: USUARIO_ID,
        modo: 'PREGUNTAS',
      },
      { jobId: GENERACION_ID, attempt: 1 },
    );

    expect(tx.pregunta.create.mock.calls.map(([entrada]) => entrada.data.fuente)).toEqual([
      {
        tipo: 'VIDEO',
        materialId: MATERIAL_ID,
        inicioSeg: 0,
        finSeg: 30,
        texto: 'Revisa el arnés de altura.',
      },
      {
        tipo: 'VIDEO',
        materialId: materialVideo2,
        inicioSeg: 60,
        finSeg: 90,
        texto: 'Asegura la escalera.',
      },
      { tipo: 'DIAPOSITIVA', materialId: materialSlide, numero: 2 },
    ]);
  });
});
