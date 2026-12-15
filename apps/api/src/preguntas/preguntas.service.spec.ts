import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PreguntasService } from './preguntas.service';
import { PrismaService } from '../prisma/prisma.service';
import type { UsuarioSesion } from '../auth/decoradores';
import { GuardarPreguntaDto, MSJ_VERSION_PREGUNTAS, VersionPreguntasDto } from './preguntas.dto';
import { crearValidationPipe } from '../validacion';

describe('HU26: servicio de preguntas', () => {
  const sesion: UsuarioSesion = {
    id: 'supervisor',
    usuario: 'test',
    email: null,
    rol: 'SUPERVISOR',
    empresaId: 'empresa',
  };
  const curso = {
    id: 'curso',
    titulo: 'EPP',
    estado: 'DRAFT',
    versionPreguntas: 4,
  };
  const capsulaVideo = {
    id: 'cap',
    capacitacionId: 'curso',
    tipo: 'VIDEO',
    contenido: { inicioSeg: 0, finSeg: 120 },
  };
  const unica: GuardarPreguntaDto = {
    tipo: 'OPCION_UNICA',
    enunciado: '¿Cuándo se revisa el arnés?',
    opciones: [
      { texto: 'Antes de cada uso', correcta: true },
      { texto: 'Una vez al mes', correcta: false },
    ],
    explicacion: 'Se revisa antes de cada uso.',
    version: 4,
  };
  const tx = {
    capacitacion: { updateMany: jest.fn() },
    capsula: { findFirst: jest.fn() },
    pregunta: {
      count: jest.fn(),
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      delete: jest.fn(),
    },
  };
  const db = {
    capacitacion: { findFirst: jest.fn() },
    capsula: { findMany: jest.fn() },
    pregunta: { findMany: jest.fn() },
    $transaction: jest.fn((fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
  };
  /** Primer argumento de la primera llamada a un mock de Prisma. */
  const arg = (m: jest.Mock) =>
    (m.mock.calls[0] as [{ where?: unknown; data: Record<string, unknown> }])[0];
  let servicio: PreguntasService;
  beforeEach(() => {
    jest.clearAllMocks();
    db.capacitacion.findFirst.mockResolvedValue(curso);
    db.capsula.findMany.mockResolvedValue([]);
    db.pregunta.findMany.mockResolvedValue([]);
    tx.capacitacion.updateMany.mockResolvedValue({ count: 1 });
    tx.capsula.findFirst.mockResolvedValue(capsulaVideo);
    tx.pregunta.count.mockResolvedValue(3);
    tx.pregunta.findMany.mockResolvedValue([]);
    tx.pregunta.updateMany.mockResolvedValue({ count: 1 });
    servicio = new PreguntasService(db as unknown as PrismaService);
  });

  it('limita al supervisor a sus capacitaciones y rechaza al trabajador sin consultar', async () => {
    await servicio.listar(sesion, 'curso');
    expect(arg(db.capacitacion.findFirst).where).toEqual({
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

  it('el listado trae el banco, la versión y las cápsulas de video con su fragmento', async () => {
    db.capsula.findMany.mockResolvedValue([
      {
        id: 'cap',
        titulo: 'Intro',
        tipo: 'VIDEO',
        orden: 1,
        contenido: { inicioSeg: 5, finSeg: 60 },
        material: { id: 'm', nombre: 'intro.mp4' },
      },
      {
        id: 'pantalla',
        titulo: 'Lectura',
        tipo: 'DIAPOSITIVAS',
        orden: 2,
        contenido: { texto: 'Instrucciones' },
        material: null,
      },
    ]);
    const r = await servicio.listar(sesion, 'curso');
    expect(arg(db.capsula.findMany).where).toEqual({
      capacitacionId: 'curso',
      OR: [{ tipo: 'VIDEO' }, { tipo: 'DIAPOSITIVAS' }],
    });
    expect(r.version).toBe(4);
    expect(r.capsulasPantalla).toEqual([{ id: 'pantalla', titulo: 'Lectura', orden: 2 }]);
    expect(r.capsulasVideo).toEqual([
      {
        id: 'cap',
        titulo: 'Intro',
        orden: 1,
        inicioSeg: 5,
        finSeg: 60,
        material: { id: 'm', nombre: 'intro.mp4' },
      },
    ]);
  });

  it('CA1: guarda la pregunta al final del banco con opciones, respuesta y explicación', async () => {
    await servicio.crear(sesion, 'curso', { ...unica, version: 4 });
    expect(tx.capacitacion.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'curso',
        estado: { in: ['DRAFT', 'OBSERVED'] },
        versionPreguntas: 4,
      },
      data: { versionPreguntas: { increment: 1 } },
    });
    expect(tx.pregunta.create).toHaveBeenCalledWith({
      data: {
        empresaId: 'empresa',
        capacitacionId: 'curso',
        creadoPorId: 'supervisor',
        tipo: 'OPCION_UNICA',
        enunciado: unica.enunciado,
        opciones: [
          { id: 'a', texto: 'Antes de cada uso', correcta: true },
          { id: 'b', texto: 'Una vez al mes', correcta: false },
        ],
        explicacion: unica.explicacion,
        orden: 4,
        capsulaId: null,
        segundo: null,
      },
    });
  });

  it('CA1: guarda una pregunta de verdadero o falso', async () => {
    await servicio.crear(sesion, 'curso', {
      tipo: 'VERDADERO_FALSO',
      enunciado: 'El casco es opcional.',
      esVerdadera: false,
      explicacion: 'Es obligatorio.',
      version: 4,
    });
    expect(arg(tx.pregunta.create).data.opciones).toEqual([
      { id: 'v', texto: 'Verdadero', correcta: false },
      { id: 'f', texto: 'Falso', correcta: true },
    ]);
  });

  it('permite reordenar un curso publicado al administrador y rechaza IDs inválidos', async () => {
    db.capacitacion.findFirst.mockResolvedValue({ ...curso, estado: 'PUBLISHED' });
    tx.pregunta.findMany.mockResolvedValue([
      { id: 'a', orden: 1 },
      { id: 'b', orden: 2 },
    ]);
    const admin = { ...sesion, rol: 'ADMINISTRADOR_EMPRESA' as const };
    await expect(
      servicio.ordenar(sesion, 'curso', { version: 4, ids: ['b', 'a'] }),
    ).rejects.toThrow(ConflictException);
    await expect(servicio.ordenar(admin, 'curso', { version: 4, ids: ['b', 'b'] })).rejects.toThrow(
      ConflictException,
    );
    await expect(
      servicio.ordenar(admin, 'curso', { version: 4, ids: ['b', 'otra'] }),
    ).rejects.toThrow(ConflictException);
    expect(tx.pregunta.update).not.toHaveBeenCalled();
    await servicio.ordenar(admin, 'curso', { version: 4, ids: ['b', 'a'] });
    expect(tx.pregunta.update.mock.calls).toEqual([
      [{ where: { id: 'b' }, data: { orden: 1 } }],
      [{ where: { id: 'a' }, data: { orden: 2 } }],
    ]);
  });

  it('CA1: no guarda preguntas inválidas ni abre transacción', async () => {
    await expect(
      servicio.crear(sesion, 'curso', {
        ...unica,
        opciones: [
          { texto: 'A', correcta: false },
          { texto: 'B', correcta: false },
        ],
      }),
    ).rejects.toThrow(BadRequestException);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('CA1: no modifica el banco si la capacitación está en revisión', async () => {
    db.capacitacion.findFirst.mockResolvedValue({
      ...curso,
      estado: 'IN_REVIEW',
    });
    await expect(servicio.crear(sesion, 'curso', unica)).rejects.toThrow(ConflictException);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('responde 409 si el banco cambió en otra pestaña', async () => {
    tx.capacitacion.updateMany.mockResolvedValue({ count: 0 });
    await expect(servicio.crear(sesion, 'curso', { ...unica, version: 1 })).rejects.toThrow(
      ConflictException,
    );
    expect(tx.pregunta.create).not.toHaveBeenCalled();
  });

  it('respeta el máximo de preguntas', async () => {
    tx.pregunta.count.mockResolvedValue(100);
    await expect(servicio.crear(sesion, 'curso', unica)).rejects.toThrow('hasta 100');
  });

  it('CA2: ancla la pregunta al segundo elegido de la cápsula de video', async () => {
    tx.pregunta.findMany.mockResolvedValue([{ segundo: 10 }]);
    await servicio.crear(sesion, 'curso', {
      ...unica,
      capsulaId: 'cap',
      segundo: 42.04,
    });
    expect(tx.capsula.findFirst).toHaveBeenCalledWith({
      where: { id: 'cap', capacitacionId: 'curso' },
    });
    expect(arg(tx.pregunta.create).data).toEqual(
      expect.objectContaining({ capsulaId: 'cap', segundo: 42 }),
    );
  });

  it.each([
    ['cápsula sin segundo', { capsulaId: 'cap' }, 'elige la cápsula y el momento'],
    ['segundo sin cápsula', { segundo: 10 }, 'elige la cápsula y el momento'],
    ['segundo fuera del fragmento', { capsulaId: 'cap', segundo: 119.5 }, 'Elige un momento'],
  ])('CA2: rechaza %s', async (_, ancla, mensaje) => {
    await expect(servicio.crear(sesion, 'curso', { ...unica, ...ancla })).rejects.toThrow(mensaje);
    expect(tx.pregunta.create).not.toHaveBeenCalled();
  });

  it('CA2: rechaza anclar a una cápsula de diapositivas con un momento de video', async () => {
    tx.capsula.findFirst.mockResolvedValueOnce({
      ...capsulaVideo,
      tipo: 'DIAPOSITIVAS',
      materialId: 'mat',
      contenido: { desde: 1, hasta: 5 },
    });
    await expect(
      servicio.crear(sesion, 'curso', {
        ...unica,
        capsulaId: 'cap',
        segundo: 5,
      }),
    ).rejects.toThrow('no usa un momento de video');
    expect(tx.pregunta.create).not.toHaveBeenCalled();
  });

  it('CA2: rechaza anclar a una cápsula de juego o de otra capacitación', async () => {
    tx.capsula.findFirst.mockResolvedValueOnce({
      ...capsulaVideo,
      tipo: 'JUEGO',
      contenido: {},
    });
    await expect(
      servicio.crear(sesion, 'curso', {
        ...unica,
        capsulaId: 'cap',
        segundo: 5,
      }),
    ).rejects.toThrow('cápsula de video');
    tx.capsula.findFirst.mockResolvedValueOnce(null);
    await expect(
      servicio.crear(sesion, 'curso', {
        ...unica,
        capsulaId: 'ajena',
        segundo: 5,
      }),
    ).rejects.toThrow(NotFoundException);
  });

  /**
   * DEF: antes de HU-25 el anclaje solo aceptaba pantallas propias, así que una
   * pregunta que la IA ancló a una cápsula de diapositivas no se podía editar
   * (400 «Selecciona una cápsula de video o una pantalla propia»).
   */
  it('CA2: editar una pregunta anclada a una cápsula de diapositivas conserva el anclaje', async () => {
    tx.capsula.findFirst.mockResolvedValueOnce({
      ...capsulaVideo,
      tipo: 'DIAPOSITIVAS',
      materialId: 'mat',
      contenido: { desde: 1, hasta: 5 },
    });
    tx.pregunta.count.mockResolvedValueOnce(1);
    await servicio.actualizar(sesion, 'curso', 'p1', {
      ...unica,
      capsulaId: 'cap',
      segundo: null,
    });
    expect(tx.pregunta.updateMany).toHaveBeenCalledWith({
      where: { id: 'p1', capacitacionId: 'curso' },
      data: expect.objectContaining({
        capsulaId: 'cap',
        segundo: null,
        editadaPorHumano: true,
      }) as unknown,
    });
  });

  it('CA2: al editar no se compara con su propio momento', async () => {
    await servicio.actualizar(sesion, 'curso', 'p1', {
      ...unica,
      capsulaId: 'cap',
      segundo: 12,
    });
    expect(tx.pregunta.findMany).toHaveBeenCalledWith({
      where: { capsulaId: 'cap', id: { not: 'p1' } },
      select: { segundo: true },
    });
    expect(tx.pregunta.updateMany).toHaveBeenCalledWith({
      where: { id: 'p1', capacitacionId: 'curso' },
      data: expect.objectContaining({
        capsulaId: 'cap',
        segundo: 12,
      }) as unknown,
    });
  });

  it('editar sin ancla desancla la pregunta', async () => {
    await servicio.actualizar(sesion, 'curso', 'p1', {
      ...unica,
      capsulaId: null,
      segundo: null,
    });
    expect(arg(tx.pregunta.updateMany).data).toEqual(
      expect.objectContaining({ capsulaId: null, segundo: null }),
    );
  });

  it('editar una pregunta ajena responde 404', async () => {
    tx.pregunta.updateMany.mockResolvedValue({ count: 0 });
    await expect(servicio.actualizar(sesion, 'curso', 'otra', unica)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('al eliminar compacta el orden del banco', async () => {
    tx.pregunta.findFirst.mockResolvedValue({ id: 'p2', orden: 2 });
    await servicio.eliminar(sesion, 'curso', 'p2', 4);
    expect(tx.pregunta.delete).toHaveBeenCalledWith({ where: { id: 'p2' } });
    expect(tx.pregunta.updateMany).toHaveBeenCalledWith({
      where: { capacitacionId: 'curso', orden: { gt: 2 } },
      data: { orden: { decrement: 1 } },
    });
  });

  it('duplicar crea una copia manual y suelta al final del banco', async () => {
    tx.pregunta.findFirst.mockResolvedValue({
      id: 'p1',
      tipo: 'OPCION_UNICA',
      origen: 'IA',
      enunciado: 'E',
      opciones: [],
      explicacion: 'X',
      capsulaId: 'cap',
      segundo: 30,
      orden: 1,
    });
    await servicio.duplicar(sesion, 'curso', 'p1', 4);
    expect(arg(tx.pregunta.create).data).toEqual(
      expect.objectContaining({
        empresaId: 'empresa',
        origen: 'MANUAL',
        capsulaId: null,
        segundo: null,
        orden: 4,
      }),
    );
  });

  it('DEF-20: toda mutación se condiciona a la versión del banco', async () => {
    await servicio.crear(sesion, 'curso', unica);
    expect(arg(tx.capacitacion.updateMany).where).toMatchObject({ versionPreguntas: 4 });
    tx.capacitacion.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      servicio.actualizar(sesion, 'curso', 'p1', { ...unica, version: 3 }),
    ).rejects.toThrow(ConflictException);
    await expect(servicio.eliminar(sesion, 'curso', 'p1', 3)).rejects.toThrow(ConflictException);
    await expect(servicio.duplicar(sesion, 'curso', 'p1', 3)).rejects.toThrow(ConflictException);
  });

  it('DEF-20: sin «version» la API responde 400 en POST, PUT, DELETE y duplicar', async () => {
    const pipe = crearValidationPipe();
    const sinVersion = { ...unica } as Partial<GuardarPreguntaDto>;
    delete sinVersion.version;
    await expect(
      pipe.transform(sinVersion, { type: 'body', metatype: GuardarPreguntaDto }),
    ).rejects.toMatchObject({ response: { message: [MSJ_VERSION_PREGUNTAS] } });
    await expect(
      pipe.transform({}, { type: 'query', metatype: VersionPreguntasDto }),
    ).rejects.toMatchObject({ response: { message: [MSJ_VERSION_PREGUNTAS] } });
    await expect(
      pipe.transform({ version: '4' }, { type: 'query', metatype: VersionPreguntasDto }),
    ).resolves.toMatchObject({ version: 4 });
  });
});
