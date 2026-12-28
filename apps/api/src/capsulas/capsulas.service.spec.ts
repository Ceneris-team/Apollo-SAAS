import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { CapsulasService } from './capsulas.service';
import { PrismaService } from '../prisma/prisma.service';
import type { UsuarioSesion } from '../auth/decoradores';

describe('HU19: servicio de cápsulas', () => {
  const sesion: UsuarioSesion = {
    id: 'supervisor',
    usuario: 'test',
    email: null,
    rol: 'SUPERVISOR',
    empresaId: 'empresa',
  };
  const video = {
    id: 'video',
    capacitacionId: 'curso',
    extension: 'mp4',
    estado: 'LISTO',
    metadatos: { duracionSegundos: 60 },
  };
  const curso = { id: 'curso', titulo: 'EPP', estado: 'DRAFT', versionCapsulas: 3 };
  const tx = {
    capacitacion: { updateMany: jest.fn(), update: jest.fn() },
    pregunta: { findMany: jest.fn(), updateMany: jest.fn() },
    avanceCapsula: { deleteMany: jest.fn() },
    capsula: {
      count: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      delete: jest.fn(),
    },
  };
  const db = {
    capacitacion: { findFirst: jest.fn() },
    pregunta: { count: jest.fn().mockResolvedValue(3) },
    materialCapacitacion: { findFirst: jest.fn(), findMany: jest.fn() },
    capsula: { findMany: jest.fn(), findFirst: jest.fn() },
    $transaction: jest.fn((fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
  };
  let servicio: CapsulasService;
  beforeEach(() => {
    jest.clearAllMocks();
    db.capacitacion.findFirst.mockResolvedValue(curso);
    db.materialCapacitacion.findFirst.mockResolvedValue(video);
    db.materialCapacitacion.findMany.mockResolvedValue([]);
    db.capsula.findMany.mockResolvedValue([]);
    tx.capacitacion.updateMany.mockResolvedValue({ count: 1 });
    tx.capsula.count.mockResolvedValue(2);
    tx.pregunta.findMany.mockResolvedValue([]);
    tx.capsula.findMany.mockResolvedValue([
      { id: 'a', orden: 1 },
      { id: 'b', orden: 2 },
      { id: 'c', orden: 3 },
    ]);
    servicio = new CapsulasService(db as unknown as PrismaService);
  });

  it('limita al supervisor a sus capacitaciones y rechaza al trabajador sin consultar', async () => {
    await servicio.listar(sesion, 'curso');
    expect(db.capacitacion.findFirst.mock.calls[0][0].where).toEqual({
      id: 'curso',
      empresaId: 'empresa',
      creadoPorId: 'supervisor',
    });
    db.capacitacion.findFirst.mockClear();
    await expect(servicio.listar({ ...sesion, rol: 'TRABAJADOR' }, 'curso')).rejects.toThrow(
      ForbiddenException,
    );
    expect(db.capacitacion.findFirst).not.toHaveBeenCalled();
  });

  it('CA1: agrega la cápsula al final del recorrido', async () => {
    await servicio.crear(sesion, 'curso', {
      tipo: 'VIDEO',
      titulo: 'Intro',
      materialId: 'video',
      inicioSeg: 0,
      finSeg: 30,
    });
    expect(tx.capsula.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        empresaId: 'empresa',
        orden: 3,
        contenido: { inicioSeg: 0, finSeg: 30 },
        creadoPorId: 'supervisor',
      }),
    });
  });

  it('CA1: no crea cápsulas si la capacitación está en revisión', async () => {
    db.capacitacion.findFirst.mockResolvedValue({ ...curso, estado: 'IN_REVIEW' });
    await expect(
      servicio.crear(sesion, 'curso', { tipo: 'JUEGO', titulo: 'Juego' }),
    ).rejects.toThrow(ConflictException);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('rechaza material de otra capacitación', async () => {
    db.materialCapacitacion.findFirst.mockResolvedValue(null);
    await expect(
      servicio.crear(sesion, 'curso', { tipo: 'VIDEO', titulo: 'Intro', materialId: 'ajeno' }),
    ).rejects.toThrow('no pertenece');
    expect(db.materialCapacitacion.findFirst).toHaveBeenCalledWith({
      where: { id: 'ajeno', capacitacionId: 'curso' },
    });
    expect(tx.capsula.create).not.toHaveBeenCalled();
  });

  it('respeta el máximo de cápsulas', async () => {
    tx.capsula.count.mockResolvedValue(50);
    await expect(
      servicio.crear(sesion, 'curso', { tipo: 'JUEGO', titulo: 'Juego' }),
    ).rejects.toThrow('hasta 50');
    expect(tx.capsula.create).not.toHaveBeenCalled();
  });

  it('CA2: guarda el nuevo orden solo para las cápsulas que cambian', async () => {
    await servicio.reordenar(sesion, 'curso', { version: 3, ids: ['c', 'b', 'a'] });
    expect(tx.capacitacion.updateMany).toHaveBeenCalledWith({
      where: { id: 'curso', estado: { in: ['DRAFT', 'OBSERVED'] }, versionCapsulas: 3 },
      data: { versionCapsulas: { increment: 1 } },
    });
    expect(tx.capsula.update.mock.calls.map((c) => c[0])).toEqual([
      { where: { id: 'c' }, data: { orden: 1 } },
      { where: { id: 'a' }, data: { orden: 3 } },
    ]);
  });

  it('CA2: responde 409 si el recorrido cambió desde que el creador lo cargó', async () => {
    tx.capacitacion.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      servicio.reordenar(sesion, 'curso', { version: 2, ids: ['c', 'b', 'a'] }),
    ).rejects.toThrow(ConflictException);
    expect(tx.capsula.update).not.toHaveBeenCalled();
  });

  it('CA2: rechaza un orden incompleto', async () => {
    await expect(
      servicio.reordenar(sesion, 'curso', { version: 3, ids: ['c', 'a'] }),
    ).rejects.toThrow('no coincide');
    expect(tx.capsula.update).not.toHaveBeenCalled();
  });

  it('al eliminar compacta el orden', async () => {
    tx.capsula.findFirst.mockResolvedValue({ id: 'b', orden: 2 });
    await servicio.eliminar(sesion, 'curso', 'b');
    expect(tx.capsula.delete).toHaveBeenCalledWith({ where: { id: 'b' } });
    expect(tx.capsula.updateMany).toHaveBeenCalledWith({
      where: { capacitacionId: 'curso', orden: { gt: 2 } },
      data: { orden: { decrement: 1 } },
    });
  });

  it('al editar conserva el rango previo y aplica solo lo enviado', async () => {
    db.capsula.findFirst.mockResolvedValue({
      id: 'a',
      tipo: 'VIDEO',
      materialId: 'video',
      contenido: { inicioSeg: 10, finSeg: 50 },
    });
    tx.capsula.updateMany.mockResolvedValue({ count: 1 });
    await servicio.actualizar(sesion, 'curso', 'a', { finSeg: 30 });
    expect(tx.capsula.updateMany).toHaveBeenCalledWith({
      where: { id: 'a', capacitacionId: 'curso' },
      data: { materialId: 'video', contenido: { inicioSeg: 10, finSeg: 30 } },
    });
  });

  it('HU-24: no permite guardar un corte generado fuera de 3 a 5 minutos', async () => {
    db.materialCapacitacion.findFirst.mockResolvedValue({
      ...video,
      metadatos: { duracionSegundos: 600 },
    });
    db.capsula.findFirst.mockResolvedValue({
      id: 'a',
      tipo: 'VIDEO',
      materialId: 'video',
      generadaPorIa: true,
      contenido: { inicioSeg: 0, finSeg: 300 },
    });
    await expect(
      servicio.actualizar(sesion, 'curso', 'a', { finSeg: 179, version: 3 }),
    ).rejects.toThrow(BadRequestException);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('HU-24: guarda un nuevo corte generado dentro del rango permitido', async () => {
    db.materialCapacitacion.findFirst.mockResolvedValue({
      ...video,
      metadatos: { duracionSegundos: 600 },
    });
    db.capsula.findFirst.mockResolvedValue({
      id: 'a',
      tipo: 'VIDEO',
      materialId: 'video',
      generadaPorIa: true,
      contenido: { inicioSeg: 0, finSeg: 300 },
    });
    tx.capsula.updateMany.mockResolvedValue({ count: 1 });
    await servicio.actualizar(sesion, 'curso', 'a', {
      inicioSeg: 10,
      finSeg: 310,
      version: 3,
    });
    expect(tx.capsula.updateMany).toHaveBeenCalledWith({
      where: { id: 'a', capacitacionId: 'curso' },
      data: { materialId: 'video', contenido: { inicioSeg: 10, finSeg: 310 } },
    });
  });

  it('permite corregir solo el título de una cápsula generada de video corta', async () => {
    db.materialCapacitacion.findFirst.mockResolvedValue({
      ...video,
      metadatos: { duracionSegundos: 120 },
    });
    db.capsula.findFirst.mockResolvedValue({
      id: 'a',
      tipo: 'VIDEO',
      materialId: 'video',
      generadaPorIa: true,
      contenido: { inicioSeg: 0, finSeg: 120 },
    });
    tx.capsula.updateMany.mockResolvedValue({ count: 1 });

    await expect(
      servicio.actualizar(sesion, 'curso', 'a', { titulo: 'Nuevo título', version: 3 }),
    ).resolves.toBeDefined();
  });

  describe('DEF-114: solo valida los cortes que realmente cambian', () => {
    const materialConTranscripcion = {
      ...video,
      metadatos: { duracionSegundos: 540 },
      transcripcion: [
        { inicioSeg: 240, finSeg: 260 },
        { inicioSeg: 260, finSeg: 280 },
        { inicioSeg: 500, finSeg: 520 },
        { inicioSeg: 520, finSeg: 540 },
      ],
    };

    beforeEach(() => {
      db.materialCapacitacion.findFirst.mockResolvedValue(materialConTranscripcion);
      db.capsula.findFirst.mockResolvedValue({
        id: 'a',
        tipo: 'VIDEO',
        titulo: 'Cápsula previa',
        materialId: 'video',
        generadaPorIa: true,
        contenido: { inicioSeg: 270, finSeg: 540 },
      });
      tx.capacitacion.updateMany.mockResolvedValue({ count: 1 });
      tx.capsula.findMany.mockResolvedValue([
        {
          id: 'a',
          titulo: 'Cápsula previa',
          contenido: { inicioSeg: 270, finSeg: 540 },
        },
      ]);
      tx.capsula.updateMany.mockResolvedValue({ count: 1 });
    });

    it('permite cambiar solo el título aunque el corte histórico esté dentro de una frase', async () => {
      await expect(
        servicio.actualizar(sesion, 'curso', 'a', {
          titulo: 'Título editado',
          inicioSeg: 270,
          finSeg: 540,
          version: 3,
        }),
      ).resolves.toBeDefined();
      expect(db.materialCapacitacion.findFirst).toHaveBeenCalledTimes(1);
    });

    it('permite cambiar el otro borde sin volver a validar el corte histórico', async () => {
      await expect(
        servicio.actualizar(sesion, 'curso', 'a', {
          inicioSeg: 270,
          finSeg: 520,
          version: 3,
        }),
      ).resolves.toBeDefined();
      expect(db.materialCapacitacion.findFirst).toHaveBeenCalledTimes(2);
      expect(tx.capsula.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { materialId: 'video', contenido: { inicioSeg: 270, finSeg: 520 } },
        }),
      );
    });

    it('sigue rechazando el borde modificado cuando cae en mitad de una frase', async () => {
      await expect(
        servicio.actualizar(sesion, 'curso', 'a', {
          inicioSeg: 270,
          finSeg: 513,
          version: 3,
        }),
      ).rejects.toThrow('coincidir con el inicio o fin de una frase');
      expect(db.$transaction).not.toHaveBeenCalled();
    });
  });

  describe('DEF-221: protege las preguntas de las cápsulas vecinas', () => {
    const preguntas = new Map<string, { id: string; enunciado: string; segundo: number }[]>();

    beforeEach(() => {
      preguntas.clear();
      db.materialCapacitacion.findFirst.mockResolvedValue({
        ...video,
        metadatos: { duracionSegundos: 540 },
        transcripcion: [
          { inicioSeg: 0, finSeg: 240 },
          { inicioSeg: 240, finSeg: 280 },
          { inicioSeg: 280, finSeg: 300 },
          { inicioSeg: 300, finSeg: 540 },
        ],
      });
      db.capsula.findFirst.mockImplementation(async ({ where }) => ({
        id: where.id,
        tipo: 'VIDEO',
        titulo: where.id === 'c1' ? 'Primera cápsula' : 'Segunda cápsula',
        materialId: 'video',
        generadaPorIa: true,
        contenido:
          where.id === 'c1' ? { inicioSeg: 0, finSeg: 280 } : { inicioSeg: 280, finSeg: 540 },
      }));
      tx.capacitacion.updateMany.mockResolvedValue({ count: 1 });
      tx.capsula.findMany.mockResolvedValue([
        {
          id: 'c1',
          titulo: 'Primera cápsula',
          contenido: { inicioSeg: 0, finSeg: 280 },
        },
        {
          id: 'c2',
          titulo: 'Segunda cápsula',
          contenido: { inicioSeg: 280, finSeg: 540 },
        },
      ]);
      tx.pregunta.findMany.mockImplementation(
        async ({ where }) => preguntas.get(where.capsulaId) ?? [],
      );
      tx.capsula.update.mockResolvedValue({});
      tx.capsula.updateMany.mockResolvedValue({ count: 1 });
    });

    it('rechaza mover el inicio si la pregunta de la cápsula anterior quedaría fuera', async () => {
      preguntas.set('c1', [{ id: 'p1', enunciado: '¿Qué EPP corresponde?', segundo: 260 }]);
      const error: unknown = await servicio
        .actualizar(sesion, 'curso', 'c2', {
          inicioSeg: 240,
          finSeg: 540,
          version: 3,
        })
        .catch((e: unknown) => e);
      if (!(error instanceof ConflictException)) throw new Error('Se esperaba un conflicto 409.');
      expect(error.getResponse()).toMatchObject({
        codigo: 'PREGUNTAS_ANCLADAS',
        capsulaId: 'c1',
        capsulaTitulo: 'Primera cápsula',
        preguntas: [{ id: 'p1', segundo: 260 }],
      });
      expect(tx.capsula.update).not.toHaveBeenCalled();
      expect(tx.capsula.updateMany).not.toHaveBeenCalled();
    });

    it.each([
      [
        'el último segundo válido del tramo anterior',
        'c1',
        239,
        'c2',
        { inicioSeg: 240, finSeg: 540 },
      ],
      ['la marca exacta de inicio del nuevo tramo', 'c2', 240, 'c1', { inicioSeg: 0, finSeg: 240 }],
      ['una pregunta dentro del tramo anterior', 'c1', 200, 'c2', { inicioSeg: 240, finSeg: 540 }],
    ])(
      'permite guardar una pregunta en %s',
      async (_caso, capsulaPregunta, segundo, capsulaEditar, cambios) => {
        preguntas.set(capsulaPregunta, [{ id: 'p1', enunciado: 'Pregunta', segundo }]);
        await expect(
          servicio.actualizar(sesion, 'curso', capsulaEditar, {
            ...cambios,
            version: 3,
          }),
        ).resolves.toBeDefined();
        expect(tx.capsula.update).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { id: capsulaEditar === 'c2' ? 'c1' : 'c2' },
          }),
        );
      },
    );

    it('rechaza mover el fin si la pregunta de la cápsula siguiente quedaría antes del tramo', async () => {
      preguntas.set('c2', [{ id: 'p2', enunciado: '¿Qué debe hacerse?', segundo: 290 }]);
      await expect(
        servicio.actualizar(sesion, 'curso', 'c1', {
          inicioSeg: 0,
          finSeg: 300,
          version: 3,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({
          codigo: 'PREGUNTAS_ANCLADAS',
          capsulaId: 'c2',
          capsulaTitulo: 'Segunda cápsula',
        }),
      });
      expect(tx.capsula.update).not.toHaveBeenCalled();
      expect(tx.capsula.updateMany).not.toHaveBeenCalled();
    });
  });

  it('HU-24: no permite cambiar el video de origen de una cápsula generada', async () => {
    db.capsula.findFirst.mockResolvedValue({
      id: 'a',
      tipo: 'VIDEO',
      materialId: 'video',
      generadaPorIa: true,
      contenido: { inicioSeg: 0, finSeg: 300 },
    });
    await expect(
      servicio.actualizar(sesion, 'curso', 'a', { materialId: 'otro', version: 3 }),
    ).rejects.toThrow('conservar su video de origen');
    expect(db.materialCapacitacion.findFirst).not.toHaveBeenCalled();
  });

  describe('HU-45: avance de los trabajadores al editar el video', () => {
    beforeEach(() => {
      db.capsula.findFirst.mockResolvedValue({
        id: 'a',
        tipo: 'VIDEO',
        materialId: 'video',
        contenido: { inicioSeg: 10, finSeg: 50 },
      });
      tx.capsula.updateMany.mockResolvedValue({ count: 1 });
      tx.pregunta.findMany.mockResolvedValue([]);
    });

    it('al cambiar el tramo borra el avance: hay que volver a verlo', async () => {
      await servicio.actualizar(sesion, 'curso', 'a', { finSeg: 55 });
      expect(tx.avanceCapsula.deleteMany).toHaveBeenCalledWith({ where: { capsulaId: 'a' } });
    });

    it('al cambiar el inicio también lo borra', async () => {
      await servicio.actualizar(sesion, 'curso', 'a', { inicioSeg: 5 });
      expect(tx.avanceCapsula.deleteMany).toHaveBeenCalledWith({ where: { capsulaId: 'a' } });
    });

    it('al cambiar solo el título conserva el avance', async () => {
      await servicio.actualizar(sesion, 'curso', 'a', { titulo: 'Nuevo' });
      expect(tx.avanceCapsula.deleteMany).not.toHaveBeenCalled();
    });
  });

  it('el recorrido devuelve los pasos en el orden guardado y la duración de video', async () => {
    db.capsula.findMany.mockResolvedValue([
      {
        id: 'a',
        tipo: 'VIDEO',
        titulo: 'Intro',
        descripcion: null,
        orden: 1,
        contenido: { inicioSeg: 10, finSeg: 40 },
        material: null,
        actualizadoEn: new Date(),
      },
      {
        id: 'b',
        tipo: 'JUEGO',
        titulo: 'Juego',
        descripcion: null,
        orden: 2,
        contenido: {},
        material: null,
        actualizadoEn: new Date(),
      },
    ]);
    const r = await servicio.recorrido(sesion, 'curso');
    expect(db.capsula.findMany.mock.calls[0][0].orderBy).toEqual({ orden: 'asc' });
    expect(r.duracionVideoSeg).toBe(30);
    expect(r.preguntasSueltas).toBe(3);
    expect(r.pasos.map((p) => p.id)).toEqual(['a', 'b']);
  });

  describe('HU26: preguntas ancladas al video', () => {
    const ancladas = [
      { id: 'p1', enunciado: 'Casco', segundo: 15 },
      { id: 'p2', enunciado: 'Arnés', segundo: 45 },
    ];
    const respuesta = (e: unknown) =>
      (e as ConflictException).getResponse() as { codigo: string; preguntas: unknown[] };
    beforeEach(() => {
      db.capsula.findFirst.mockResolvedValue({
        id: 'a',
        tipo: 'VIDEO',
        materialId: 'video',
        contenido: { inicioSeg: 10, finSeg: 50 },
      });
      tx.capsula.updateMany.mockResolvedValue({ count: 1 });
      tx.pregunta.findMany.mockResolvedValue(ancladas);
    });

    it('responde 409 con las preguntas que el recorte dejaría fuera', async () => {
      const error: unknown = await servicio
        .actualizar(sesion, 'curso', 'a', { finSeg: 30 })
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ConflictException);
      expect(respuesta(error)).toEqual(
        expect.objectContaining({
          codigo: 'PREGUNTAS_ANCLADAS',
          preguntas: [{ id: 'p2', enunciado: 'Arnés', segundo: 45 }],
        }),
      );
      expect(tx.pregunta.updateMany).not.toHaveBeenCalled();
    });

    it('con desanclarPreguntas deja sueltas solo las afectadas y sube la versión del banco', async () => {
      await servicio.actualizar(sesion, 'curso', 'a', { finSeg: 30, desanclarPreguntas: true });
      expect(tx.pregunta.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['p2'] } },
        data: { capsulaId: null, segundo: null },
      });
      expect(tx.capacitacion.update).toHaveBeenCalledWith({
        where: { id: 'curso' },
        data: { versionPreguntas: { increment: 1 } },
      });
    });

    it('un cambio que las conserva no toca las preguntas', async () => {
      await servicio.actualizar(sesion, 'curso', 'a', { titulo: 'Nuevo' });
      expect(tx.pregunta.updateMany).not.toHaveBeenCalled();
    });

    it('cambiar de material afecta a todas las ancladas', async () => {
      db.materialCapacitacion.findFirst.mockResolvedValue({ ...video, id: 'otro' });
      const error: unknown = await servicio
        .actualizar(sesion, 'curso', 'a', { materialId: 'otro' })
        .catch((e: unknown) => e);
      expect(respuesta(error).preguntas).toHaveLength(2);
    });

    it('no borra una cápsula con preguntas ancladas sin permiso explícito', async () => {
      tx.capsula.findFirst.mockResolvedValue({ id: 'a', orden: 1 });
      await expect(servicio.eliminar(sesion, 'curso', 'a')).rejects.toThrow(ConflictException);
      expect(tx.capsula.delete).not.toHaveBeenCalled();
      await servicio.eliminar(sesion, 'curso', 'a', undefined, true);
      expect(tx.pregunta.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['p1', 'p2'] } },
        data: { capsulaId: null, segundo: null },
      });
      expect(tx.capsula.delete).toHaveBeenCalledWith({ where: { id: 'a' } });
    });
  });
});
