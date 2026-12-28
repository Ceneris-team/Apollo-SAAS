import { BadGatewayException, BadRequestException } from '@nestjs/common';
import { CapsulasIaService, corteTranscripcionValido } from './capsulas-ia.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreditosIaService } from '../limites/creditos-ia.service';
import type { UsuarioSesion } from '../auth/decoradores';
import { CapsulasService } from './capsulas.service';
import type { AiGatewayService } from '../ai-gateway/ai-gateway.service';

const propuesta = {
  capsulas: [
    {
      title: 'Introducción a la seguridad',
      sourceReference: { videoTimestampStart: 0, videoTimestampEnd: 180 },
      summaryText: 'Revisa los riesgos y controles iniciales.',
      questions: [
        {
          id: 'pregunta-1',
          type: 'OPCION_UNICA',
          questionText: '¿Qué debes revisar primero?',
          options: [
            { id: 'a', text: 'Los riesgos del área' },
            { id: 'b', text: 'La hora de salida' },
          ],
          correctOptionIds: ['a'],
          explanation: 'La transcripción identifica los riesgos como primer paso.',
          videoSecond: 100,
          sourceReference: { videoTimestampStart: 0, videoTimestampEnd: 180 },
        },
      ],
      scenarios: [],
    },
    {
      title: 'Aplicación de los controles',
      sourceReference: { videoTimestampStart: 180, videoTimestampEnd: 360 },
      summaryText: 'Aplica los controles indicados antes de iniciar la tarea.',
      questions: [
        {
          id: 'pregunta-2',
          type: 'OPCION_UNICA',
          questionText: '¿Cuándo aplicas los controles?',
          options: [
            { id: 'a', text: 'Antes de iniciar la tarea' },
            { id: 'b', text: 'Después de terminarla' },
          ],
          correctOptionIds: ['a'],
          explanation: 'La transcripción indica hacerlo antes de la tarea.',
          videoSecond: 280,
          sourceReference: { videoTimestampStart: 180, videoTimestampEnd: 360 },
        },
      ],
      scenarios: [],
    },
  ],
};

describe('HU-24: generación de cápsulas desde transcripción', () => {
  it('DEF-114: solo acepta cortes al inicio o fin de una frase', () => {
    const frases = [
      { inicioSeg: 0, finSeg: 120 },
      { inicioSeg: 120, finSeg: 240 },
    ];
    expect(corteTranscripcionValido(120, frases)).toBe(true);
    expect(corteTranscripcionValido(60, frases)).toBe(false);
  });
  const sesion: UsuarioSesion = {
    id: 'supervisor',
    usuario: 'supervisor',
    email: null,
    rol: 'SUPERVISOR',
    empresaId: 'empresa',
  };
  const tx = {
    capacitacion: { updateMany: jest.fn() },
    capsula: { count: jest.fn(), create: jest.fn() },
    pregunta: { count: jest.fn(), create: jest.fn() },
  };
  const db = {
    capacitacion: { findFirst: jest.fn() },
    materialCapacitacion: { findFirst: jest.fn(), findMany: jest.fn() },
    capsula: { count: jest.fn(), findMany: jest.fn() },
    pregunta: { count: jest.fn() },
    $transaction: jest.fn((operacion: (transaccion: typeof tx) => Promise<unknown>) =>
      operacion(tx),
    ),
  };
  const creditos = { consumir: jest.fn(), devolver: jest.fn() };
  const capsulasService = { listar: jest.fn() };
  const ai = { completar: jest.fn() };
  let servicio: CapsulasIaService;
  const material = {
    id: 'video',
    extension: 'mp4',
    estado: 'LISTO',
    metadatos: { duracionSegundos: 360 },
    transcripcion: [
      { inicioSeg: 0, finSeg: 180, texto: 'Revisa los riesgos del área.' },
      { inicioSeg: 180, finSeg: 360, texto: 'Aplica los controles antes de la tarea.' },
    ],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    ai.completar.mockReset().mockResolvedValue(JSON.stringify(propuesta));
    db.capacitacion.findFirst.mockResolvedValue({
      id: 'curso',
      empresaId: 'empresa',
      titulo: 'Seguridad laboral',
      estado: 'DRAFT',
      versionCapsulas: 4,
    });
    db.materialCapacitacion.findFirst.mockResolvedValue(material);
    db.capsula.count.mockResolvedValue(0);
    db.pregunta.count.mockResolvedValue(0);
    db.materialCapacitacion.findMany.mockResolvedValue([
      {
        id: 'video',
        nombre: 'seguridad.mp4',
        extension: 'mp4',
        metadatos: material.metadatos,
        transcripcionDisponible: true,
      },
    ]);
    db.capsula.findMany.mockResolvedValue([
      {
        id: 'capsula-1',
        tipo: 'VIDEO',
        generadaPorIa: true,
        titulo: propuesta.capsulas[0].title,
        descripcion: propuesta.capsulas[0].summaryText,
        orden: 1,
        contenido: { inicioSeg: 0, finSeg: 180 },
        material: { id: 'video', nombre: 'seguridad.mp4', extension: 'mp4' },
        actualizadoEn: new Date(),
      },
      {
        id: 'capsula-2',
        tipo: 'VIDEO',
        generadaPorIa: true,
        titulo: propuesta.capsulas[1].title,
        descripcion: propuesta.capsulas[1].summaryText,
        orden: 2,
        contenido: { inicioSeg: 180, finSeg: 360 },
        material: { id: 'video', nombre: 'seguridad.mp4', extension: 'mp4' },
        actualizadoEn: new Date(),
      },
    ]);
    tx.capacitacion.updateMany.mockResolvedValue({ count: 1 });
    tx.capsula.count.mockResolvedValue(0);
    tx.pregunta.count.mockResolvedValue(0);
    tx.capsula.create
      .mockResolvedValueOnce({ id: 'capsula-1' })
      .mockResolvedValueOnce({ id: 'capsula-2' });
    creditos.consumir.mockResolvedValue({ id: 'consumo-1' });
    creditos.devolver.mockResolvedValue(undefined);
    capsulasService.listar.mockResolvedValue({
      version: 5,
      capsulas: [{ id: 'capsula-1' }, { id: 'capsula-2' }],
    });
    servicio = new CapsulasIaService(
      db as unknown as PrismaService,
      creditos as unknown as CreditosIaService,
      capsulasService as unknown as CapsulasService,
      ai as unknown as AiGatewayService,
    );
  });

  it('guarda el recorrido completo y una pregunta anclada por cápsula en una transacción', async () => {
    const resultado = await servicio.generar(sesion, 'curso', { materialId: 'video', version: 4 });
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.capacitacion.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ versionCapsulas: 4 }),
        data: {
          versionCapsulas: { increment: 1 },
          versionPreguntas: { increment: 1 },
        },
      }),
    );
    expect(tx.capsula.create).toHaveBeenCalledTimes(2);
    expect(tx.pregunta.create).toHaveBeenCalledTimes(2);
    expect(ai.completar).toHaveBeenCalledWith(
      expect.objectContaining({
        empresaId: 'empresa',
        capacitacionId: 'curso',
        usuarioId: 'supervisor',
        operacion: 'GENERAR_CAPSULAS',
        cacheAfterMessageIndex: 0,
      }),
    );
    expect(tx.capsula.create.mock.calls[0][0].data).toEqual(
      expect.objectContaining({
        generadaPorIa: true,
        contenido: { inicioSeg: 0, finSeg: 180 },
      }),
    );
    expect(tx.pregunta.create.mock.calls[0][0].data).toEqual(
      expect.objectContaining({
        capsulaId: 'capsula-1',
        tipo: 'OPCION_UNICA',
        origen: 'IA',
        segundo: 100,
        fuente: expect.objectContaining({ tipo: 'VIDEO', materialId: 'video' }),
      }),
    );
    expect(resultado.capsulas).toHaveLength(2);
    expect(resultado.version).toBe(5);
    expect(capsulasService.listar).toHaveBeenCalledWith(sesion, 'curso');
    expect(creditos.devolver).not.toHaveBeenCalled();
  });

  it('rechaza una duración incompatible antes de llamar a IA o consumir créditos', async () => {
    db.materialCapacitacion.findFirst.mockResolvedValue({
      ...material,
      metadatos: { duracionSegundos: 301 },
      transcripcion: [{ inicioSeg: 0, finSeg: 301, texto: 'Un video sin partición válida.' }],
    });
    await expect(
      servicio.generar(sesion, 'curso', { materialId: 'video', version: 4 }),
    ).rejects.toThrow(BadRequestException);
    expect(ai.completar).not.toHaveBeenCalled();
    expect(creditos.consumir).not.toHaveBeenCalled();
  });

  it('evita duplicar una propuesta existente para el mismo video', async () => {
    db.capsula.count.mockResolvedValueOnce(1).mockResolvedValueOnce(1);
    await expect(
      servicio.generar(sesion, 'curso', { materialId: 'video', version: 4 }),
    ).rejects.toThrow('Ya existen cápsulas generadas para este video');
    expect(ai.completar).not.toHaveBeenCalled();
    expect(creditos.consumir).not.toHaveBeenCalled();
  });

  it('devuelve los créditos y no persiste cápsulas si la IA no cumple el contrato', async () => {
    const invalida = structuredClone(propuesta);
    invalida.capsulas[0].sourceReference.videoTimestampEnd = 179;
    invalida.capsulas[1].sourceReference.videoTimestampStart = 179;
    ai.completar.mockResolvedValue(JSON.stringify(invalida));
    await expect(
      servicio.generar(sesion, 'curso', { materialId: 'video', version: 4 }),
    ).rejects.toThrow(BadGatewayException);
    expect(ai.completar).toHaveBeenCalledTimes(2);
    expect(creditos.devolver).toHaveBeenCalledWith('consumo-1');
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});
