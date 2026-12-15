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

function crearServicio() {
  const curso = { id: CURSO_ID, empresaId: EMPRESA_ID, estado: 'DRAFT' };
  const tx = {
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
      create: jest.fn().mockResolvedValue({ id: 'capsula-id' }),
    },
    pregunta: {
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn().mockResolvedValue({ id: 'pregunta-id' }),
    },
    juegoRevision: { create: jest.fn().mockResolvedValue({ id: 'juego-id' }) },
    generacionPaqueteIa: { update: jest.fn().mockResolvedValue({}) },
  };
  const db = {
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
  return { servicio, db, tx, jobs, processors, ai, creditos };
}

describe('PaqueteIaService', () => {
  it('encola la generación después de verificar materiales procesados', async () => {
    const { servicio, db, jobs } = crearServicio();

    await expect(
      servicio.iniciar(
        {
          id: USUARIO_ID,
          email: null,
          usuario: 'supervisor',
          empresaId: EMPRESA_ID,
          rol: 'SUPERVISOR',
        } satisfies UsuarioSesion,
        CURSO_ID,
      ),
    ).resolves.toEqual({ id: GENERACION_ID, estado: 'PENDIENTE' });

    expect(db.materialCapacitacion.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { capacitacionId: CURSO_ID, empresaId: EMPRESA_ID } }),
    );
    expect(jobs.encolar).toHaveBeenCalledWith(
      'GENERAR_PAQUETE_CAPACITACION',
      expect.objectContaining({ capacitacionId: CURSO_ID, empresaId: EMPRESA_ID }),
    );
  });

  it('intenta una vez más ante salida inválida y deja la generación para revisión manual', async () => {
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
  });

  it('guarda el paquete en borrador y avanza las versiones de cápsulas y preguntas', async () => {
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
            pasos: [
              { texto: 'Observar', explicacion: 'Identifica condiciones.' },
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
      },
      { jobId: GENERACION_ID, attempt: 1 },
    );

    expect(ai.completar.mock.calls[0]?.[0].messages[1].content).toContain('[0-600s]');
    expect(tx.capacitacion.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          versionCapsulas: 0,
          versionPreguntas: 0,
        }),
        data: {
          versionCapsulas: { increment: 1 },
          versionPreguntas: { increment: 1 },
        },
      }),
    );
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
    expect(tx.juegoRevision.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ estado: 'DRAFT' }) }),
    );
    expect(tx.capsula.create).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ tipo: 'JUEGO', generadaPorIa: true }),
      }),
    );
    expect(tx.generacionPaqueteIa.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          estado: 'COMPLETADO',
          resultado: expect.objectContaining({
            escenarios: [
              expect.objectContaining({
                situacion: 'Se detecta un peligro en el área.',
              }),
            ],
          }),
        }),
      }),
    );
  });
});
