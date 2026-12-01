import { ConflictException, ForbiddenException } from '@nestjs/common';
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
    capacitacion: { updateMany: jest.fn() },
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
    expect(r.pasos.map((p) => p.id)).toEqual(['a', 'b']);
  });
});
