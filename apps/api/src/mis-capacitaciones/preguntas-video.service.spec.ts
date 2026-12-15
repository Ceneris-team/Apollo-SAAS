import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { MSJ_SIN_AVANCE } from './avance-video.service';
import { MSJ_SOLO_CONSULTA } from './mis-capacitaciones.service';
import { eleccionValida, esCorrecta, limitarPorPregunta } from './preguntas-video';
import { PreguntasVideoService } from './preguntas-video.service';
import { PrismaService } from '../prisma/prisma.service';
import type { UsuarioSesion } from '../auth/decoradores';

const unica = [
  { id: 'a', texto: 'Casco', correcta: true },
  { id: 'b', texto: 'Gorra', correcta: false },
];
const varias = [
  { id: 'a', texto: 'Casco', correcta: true },
  { id: 'b', texto: 'Guantes', correcta: true },
  { id: 'c', texto: 'Sandalias', correcta: false },
];

describe('HU-46: reglas de las preguntas del video', () => {
  it('valida la elección según el tipo', () => {
    expect(eleccionValida('OPCION_UNICA', unica, ['a'])).toBe(true);
    expect(eleccionValida('OPCION_UNICA', unica, ['a', 'b'])).toBe(false);
    expect(eleccionValida('OPCION_UNICA', unica, [])).toBe(false);
    expect(eleccionValida('OPCION_UNICA', unica, ['z'])).toBe(false);
    expect(eleccionValida('OPCION_MULTIPLE', varias, ['a', 'b'])).toBe(true);
    expect(eleccionValida('OPCION_MULTIPLE', varias, ['a', 'a'])).toBe(false);
  });

  it('en varias correctas exige todas y ninguna más (un acierto parcial es error)', () => {
    expect(esCorrecta(varias, ['a', 'b'])).toBe(true);
    expect(esCorrecta(varias, ['b', 'a'])).toBe(true);
    expect(esCorrecta(varias, ['a'])).toBe(false);
    expect(esCorrecta(varias, ['a', 'b', 'c'])).toBe(false);
  });

  it('limita el avance validado a la pregunta pendiente', () => {
    const avance = { segundoMaximo: 130, completada: false, cambio: true };
    expect(limitarPorPregunta(avance, 100, null)).toBe(avance);
    expect(limitarPorPregunta(avance, 100, 120)).toEqual({
      segundoMaximo: 120.5,
      completada: false,
      cambio: true,
    });
    // Nunca baja lo ya validado.
    expect(limitarPorPregunta(avance, 125, 120)).toEqual({
      segundoMaximo: 125,
      completada: false,
      cambio: false,
    });
    // Con una pendiente no se completa aunque llegue al final.
    expect(
      limitarPorPregunta({ segundoMaximo: 610, completada: true, cambio: true }, 600, 609),
    ).toEqual({ segundoMaximo: 609.5, completada: false, cambio: true });
  });
});

describe('HU-46: preguntas dentro del video del trabajador', () => {
  const sesion: UsuarioSesion = {
    id: '11111111-1111-4111-8111-111111111111',
    usuario: 'juan',
    email: null,
    rol: 'TRABAJADOR',
    empresaId: 'empresa',
  };
  const CURSO = 'curso';
  const CAPSULA = 'capsula';
  const PREGUNTA = 'p1';
  const CLAVE = '22222222-2222-4222-8222-222222222222';
  const reiniciadoEn = new Date('2026-12-14T10:00:00Z');

  let vigente: { id: string } | null;
  const tx = {
    $executeRaw: jest.fn(),
    eventoAprendizaje: { findUnique: jest.fn(), count: jest.fn(), create: jest.fn() },
  };
  const db = {
    usuario: { findFirst: jest.fn() },
    historialPuesto: { findMany: jest.fn() },
    capacitacion: { findFirst: jest.fn() },
    capsula: { findFirst: jest.fn() },
    avanceCapacitacion: { findFirst: jest.fn() },
    pregunta: { findMany: jest.fn(), findFirst: jest.fn() },
    eventoAprendizaje: { findMany: jest.fn() },
    $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  let servicio: PreguntasVideoService;
  /** Primera consulta: la capacitación visible; segunda: si está asignada hoy. */
  const armarCurso = () =>
    db.capacitacion.findFirst
      .mockReset()
      .mockResolvedValueOnce({ id: CURSO, empresaId: 'empresa', intentos: 3, versionPreguntas: 4 })
      .mockImplementationOnce(() => Promise.resolve(vigente));

  beforeEach(() => {
    jest.clearAllMocks();
    db.usuario.findFirst.mockResolvedValue({ puestoId: 'operario' });
    db.historialPuesto.findMany.mockResolvedValue([]);
    vigente = { id: CURSO };
    armarCurso();
    db.capsula.findFirst.mockResolvedValue({
      tipo: 'VIDEO',
      contenido: { inicioSeg: 0, finSeg: 300 },
      material: { estado: 'LISTO' },
    });
    db.avanceCapacitacion.findFirst.mockResolvedValue({
      aprobadoEn: null,
      completadoEn: null,
      intentosUsados: 1,
      reiniciadoEn,
    });
    db.pregunta.findMany.mockResolvedValue([
      {
        id: 'p1',
        tipo: 'OPCION_UNICA',
        enunciado: '¿Qué protege la cabeza?',
        opciones: unica,
        segundo: 40,
      },
      {
        id: 'p2',
        tipo: 'OPCION_MULTIPLE',
        enunciado: '¿Qué es EPP?',
        opciones: varias,
        segundo: 90,
      },
    ]);
    db.pregunta.findFirst.mockResolvedValue({
      id: PREGUNTA,
      tipo: 'OPCION_UNICA',
      enunciado: '¿Qué protege la cabeza?',
      opciones: unica,
      explicacion: 'El casco protege de golpes.',
      segundo: 40,
    });
    db.eventoAprendizaje.findMany.mockResolvedValue([]);
    tx.eventoAprendizaje.findUnique.mockResolvedValue(null);
    tx.eventoAprendizaje.count.mockResolvedValue(0);
    tx.eventoAprendizaje.create.mockImplementation(
      ({ data }: { data: { numeroIntento: number } }) =>
        Promise.resolve({ numeroIntento: data.numeroIntento }),
    );
    servicio = new PreguntasVideoService(db as unknown as PrismaService);
  });

  describe('listar (CA1)', () => {
    it('entrega las preguntas sin decir cuál es la correcta y marca las ya resueltas', async () => {
      db.eventoAprendizaje.findMany.mockResolvedValue([{ preguntaId: 'p1' }]);
      const r = await servicio.listar(sesion, CURSO, CAPSULA);
      expect(r).toEqual({
        registra: true,
        preguntas: [
          {
            id: 'p1',
            tipo: 'OPCION_UNICA',
            enunciado: '¿Qué protege la cabeza?',
            segundo: 40,
            opciones: [
              { id: 'a', texto: 'Casco' },
              { id: 'b', texto: 'Gorra' },
            ],
            resuelta: true,
          },
          expect.objectContaining({ id: 'p2', resuelta: false }),
        ],
      });
      expect(JSON.stringify(r)).not.toContain('correcta');
      expect(JSON.stringify(r)).not.toContain('explicacion');
      // Solo cuentan los aciertos del intento vigente.
      expect(db.eventoAprendizaje.findMany).toHaveBeenCalledWith({
        where: {
          usuarioId: sesion.id,
          capsulaId: CAPSULA,
          tipo: 'RESPUESTA_PREGUNTA_VIDEO',
          correcta: true,
          ocurridoEn: { gte: reiniciadoEn },
        },
        select: { preguntaId: true },
      });
    });

    it('D4: con el curso aprobado las preguntas no bloquean', async () => {
      db.avanceCapacitacion.findFirst.mockResolvedValue({
        aprobadoEn: new Date(),
        completadoEn: new Date(),
        intentosUsados: 1,
        reiniciadoEn: null,
      });
      await expect(servicio.listar(sesion, CURSO, CAPSULA)).resolves.toEqual({
        registra: false,
        preguntas: [],
      });
      expect(db.pregunta.findMany).not.toHaveBeenCalled();
    });
  });

  describe('responder (CA2 y CA3)', () => {
    const responder = (opciones: string[], clave = CLAVE) =>
      servicio.responder(sesion, CURSO, CAPSULA, PREGUNTA, { clave, opciones });

    it('una respuesta incorrecta devuelve la explicación sin revelar la correcta y se registra', async () => {
      const r = await responder(['b']);
      expect(r).toEqual({
        correcta: false,
        explicacion: 'El casco protege de golpes.',
        numeroIntento: 1,
      });
      expect(JSON.stringify(r)).not.toMatch(/"a"|Casco|opcionesCorrectas/);
      expect(tx.eventoAprendizaje.create).toHaveBeenCalledWith({
        data: {
          empresaId: 'empresa',
          usuarioId: sesion.id,
          capacitacionId: CURSO,
          capsulaId: CAPSULA,
          preguntaId: PREGUNTA,
          tipo: 'RESPUESTA_PREGUNTA_VIDEO',
          clave: CLAVE,
          opcionesElegidas: ['b'],
          correcta: false,
          numeroIntento: 1,
          segundoVideo: 40,
          versionPreguntas: 4,
          enunciado: '¿Qué protege la cabeza?',
        },
        select: { numeroIntento: true },
      });
      // Serializa los envíos del trabajador a esta pregunta.
      expect(tx.$executeRaw).toHaveBeenCalled();
    });

    it('el reintento suma un intento dentro del intento vigente del curso', async () => {
      tx.eventoAprendizaje.count.mockResolvedValue(2);
      await expect(responder(['a'])).resolves.toEqual({
        correcta: true,
        explicacion: 'El casco protege de golpes.',
        numeroIntento: 3,
      });
      expect(tx.eventoAprendizaje.count).toHaveBeenCalledWith({
        where: {
          usuarioId: sesion.id,
          preguntaId: PREGUNTA,
          tipo: 'RESPUESTA_PREGUNTA_VIDEO',
          ocurridoEn: { gte: reiniciadoEn },
        },
      });
    });

    it('el mismo envío reintentado por la red no duplica el evento', async () => {
      tx.eventoAprendizaje.findUnique.mockResolvedValue({
        preguntaId: PREGUNTA,
        correcta: false,
        numeroIntento: 1,
      });
      await expect(responder(['b'])).resolves.toEqual({
        correcta: false,
        explicacion: 'El casco protege de golpes.',
        numeroIntento: 1,
      });
      expect(tx.eventoAprendizaje.create).not.toHaveBeenCalled();
    });

    it('una clave ya usada en otra pregunta se rechaza', async () => {
      tx.eventoAprendizaje.findUnique.mockResolvedValue({
        preguntaId: 'otra',
        correcta: true,
        numeroIntento: 1,
      });
      await expect(responder(['a'])).rejects.toBeInstanceOf(ConflictException);
      expect(tx.eventoAprendizaje.create).not.toHaveBeenCalled();
    });

    it('opciones inválidas responden 400 y no registran nada', async () => {
      await expect(responder(['a', 'b'])).rejects.toBeInstanceOf(BadRequestException);
      armarCurso();
      await expect(responder(['z'])).rejects.toBeInstanceOf(BadRequestException);
      expect(db.$transaction).not.toHaveBeenCalled();
    });

    it('una pregunta que no está anclada a este video responde 404', async () => {
      db.pregunta.findFirst.mockResolvedValue(null);
      await expect(responder(['a'])).rejects.toBeInstanceOf(NotFoundException);
      expect(db.pregunta.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: PREGUNTA,
            capsulaId: CAPSULA,
            capacitacionId: CURSO,
            segundo: { not: null },
          },
        }),
      );
    });

    it('D4: sin intentos o de un puesto anterior no se registra', async () => {
      db.avanceCapacitacion.findFirst.mockResolvedValue({
        aprobadoEn: null,
        completadoEn: new Date(),
        intentosUsados: 3,
        reiniciadoEn: null,
      });
      await expect(responder(['a'])).rejects.toThrow(new ForbiddenException(MSJ_SIN_AVANCE));
      vigente = null;
      armarCurso();
      await expect(responder(['a'])).rejects.toThrow(new ForbiddenException(MSJ_SOLO_CONSULTA));
      expect(tx.eventoAprendizaje.create).not.toHaveBeenCalled();
    });

    it('otro rol no puede responder como trabajador', async () => {
      await expect(
        servicio.responder({ ...sesion, rol: 'SUPERVISOR' }, CURSO, CAPSULA, PREGUNTA, {
          clave: CLAVE,
          opciones: ['a'],
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });
});
