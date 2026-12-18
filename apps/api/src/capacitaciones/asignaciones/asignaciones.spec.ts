import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { UsuarioSesion } from '../../auth/decoradores';
import { PrismaService } from '../../prisma/prisma.service';
import { crearValidationPipe } from '../../validacion';
import { AsignarPuestosDto } from './asignaciones.dto';
import {
  AsignacionesService,
  MSJ_FECHA_PASADA,
  MSJ_PUESTO_AJENO,
  MSJ_PUESTO_NO_DISPONIBLE,
  MSJ_PUESTO_REPETIDO,
} from './asignaciones.service';

const P1 = '11111111-1111-4111-8111-111111111111';
const P2 = '22222222-2222-4222-8222-222222222222';

describe('APO-43: asignar una capacitación a puestos', () => {
  const admin: UsuarioSesion = {
    id: 'admin',
    usuario: 'admin',
    email: null,
    rol: 'ADMINISTRADOR_EMPRESA',
    empresaId: 'empresa',
  };
  // 2 de diciembre de 2026 en Lima.
  const ahora = new Date('2026-12-02T15:00:00Z');
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([{ id: 'curso' }]),
    asignacionCapacitacion: {
      deleteMany: jest.fn(),
      upsert: jest.fn(),
      createMany: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
    },
    puesto: { findMany: jest.fn() },
  };
  const db = {
    capacitacion: { findFirst: jest.fn(), findMany: jest.fn() },
    puesto: { findMany: jest.fn() },
    asignacionCapacitacion: { findMany: jest.fn() },
    $transaction: jest.fn((fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
  };
  let servicio: AsignacionesService;
  const activo = (id: string) => ({ id, activo: true, area: { activa: true } });

  beforeEach(() => {
    jest.clearAllMocks();
    db.capacitacion.findFirst.mockResolvedValue({ id: 'c', titulo: 'EPP', estado: 'DRAFT' });
    // Como Prisma: solo devuelve los puestos pedidos.
    db.puesto.findMany.mockImplementation(({ where }: { where: { id: { in: string[] } } }) =>
      Promise.resolve([activo(P1), activo(P2)].filter((p) => where.id.in.includes(p.id))),
    );
    db.asignacionCapacitacion.findMany.mockResolvedValue([]);
    servicio = new AsignacionesService(db as unknown as PrismaService);
  });

  it('agrega, actualiza y quita en una transacción dentro de la empresa', async () => {
    await servicio.guardar(
      admin,
      'c',
      { puestos: [{ puestoId: P1, fechaLimite: '2026-12-20' }, { puestoId: P2 }] },
      ahora,
    );
    expect(db.capacitacion.findFirst.mock.calls[0][0].where).toEqual({
      id: 'c',
      empresaId: 'empresa',
    });
    expect(db.puesto.findMany.mock.calls[0][0].where).toEqual({
      id: { in: [P1, P2] },
      empresaId: 'empresa',
    });
    expect(tx.asignacionCapacitacion.deleteMany).toHaveBeenCalledWith({
      where: { capacitacionId: 'c', puestoId: { notIn: [P1, P2] } },
    });
    expect(tx.asignacionCapacitacion.upsert).toHaveBeenCalledTimes(2);
    expect(tx.asignacionCapacitacion.upsert.mock.calls[0][0].create).toEqual({
      capacitacionId: 'c',
      puestoId: P1,
      fechaLimite: new Date('2026-12-20T00:00:00Z'),
      asignadoPorId: 'admin',
    });
  });

  it('una lista vacía quita todas las asignaciones', async () => {
    db.puesto.findMany.mockResolvedValue([]);
    await servicio.guardar(admin, 'c', { puestos: [] }, ahora);
    expect(tx.asignacionCapacitacion.deleteMany).toHaveBeenCalledWith({
      where: { capacitacionId: 'c', puestoId: { notIn: [] } },
    });
  });

  it('guarda solo las casillas modificadas sin sobrescribir otras asignaciones', async () => {
    tx.$queryRaw.mockResolvedValueOnce([{ id: 'curso' }]);
    tx.puesto.findMany.mockResolvedValueOnce([activo(P1), activo(P2)]);
    await servicio.guardarMatriz(admin, {
      cambios: [
        { puestoId: P1, capacitacionId: 'curso', obligatoria: true },
        { puestoId: P2, capacitacionId: 'curso', obligatoria: false },
      ],
    });
    expect(tx.asignacionCapacitacion.createMany).toHaveBeenCalledWith({
      data: [{ puestoId: P1, capacitacionId: 'curso', asignadoPorId: admin.id }],
      skipDuplicates: true,
    });
    expect(tx.asignacionCapacitacion.deleteMany).toHaveBeenCalledWith({
      where: { OR: [{ puestoId: P2, capacitacionId: 'curso' }] },
    });
  });

  it('la matriz permite crear, cambiar o quitar la fecha de un puesto sin tocar los demás', async () => {
    tx.$queryRaw.mockResolvedValueOnce([{ id: 'curso' }]);
    tx.puesto.findMany.mockResolvedValueOnce([activo(P1), activo(P2)]);
    tx.asignacionCapacitacion.findMany.mockResolvedValueOnce([
      { puestoId: P2, capacitacionId: 'curso', fechaLimite: new Date('2026-12-10') },
    ]);
    await servicio.guardarMatriz(
      admin,
      {
        cambios: [
          { puestoId: P1, capacitacionId: 'curso', obligatoria: true, fechaLimite: '2026-12-20' },
          { puestoId: P2, capacitacionId: 'curso', obligatoria: true, fechaLimite: null },
        ],
      },
      ahora,
    );
    expect(tx.asignacionCapacitacion.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { capacitacionId_puestoId: { capacitacionId: 'curso', puestoId: P1 } },
        update: { fechaLimite: new Date('2026-12-20T00:00:00Z') },
      }),
    );
    expect(tx.asignacionCapacitacion.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { capacitacionId_puestoId: { capacitacionId: 'curso', puestoId: P2 } },
        update: { fechaLimite: null },
      }),
    );
    expect(tx.asignacionCapacitacion.deleteMany).not.toHaveBeenCalled();
  });

  it('la matriz rechaza nuevas fechas vencidas antes de guardar', async () => {
    tx.$queryRaw.mockResolvedValueOnce([{ id: 'curso' }]);
    tx.puesto.findMany.mockResolvedValueOnce([activo(P1)]);
    await expect(
      servicio.guardarMatriz(
        admin,
        {
          cambios: [
            { puestoId: P1, capacitacionId: 'curso', obligatoria: true, fechaLimite: '2026-12-01' },
          ],
        },
        ahora,
      ),
    ).rejects.toThrow(MSJ_FECHA_PASADA);
    expect(tx.asignacionCapacitacion.upsert).not.toHaveBeenCalled();
  });

  it('la matriz devuelve la fecha propia almacenada de cada capacitación asignada', async () => {
    db.capacitacion.findMany.mockResolvedValueOnce([{ id: 'curso', titulo: 'EPP' }]);
    db.puesto.findMany.mockResolvedValueOnce([
      {
        ...activo(P1),
        nombre: 'Operario',
        area: { activa: true, nombre: 'SST' },
        asignaciones: [{ capacitacionId: 'curso', fechaLimite: new Date('2026-12-20T00:00:00Z') }],
      },
    ]);
    const matriz = await servicio.listarMatriz(admin);
    expect(matriz.puestos[0]).toMatchObject({
      obligatorias: ['curso'],
      fechasLimite: { curso: '2026-12-20' },
    });
  });

  it('rechaza todo el guardado si una capacitación no está publicada en la empresa', async () => {
    tx.$queryRaw.mockResolvedValueOnce([]);
    await expect(
      servicio.guardarMatriz(admin, {
        cambios: [{ puestoId: P1, capacitacionId: 'curso', obligatoria: true }],
      }),
    ).rejects.toThrow(BadRequestException);
    expect(tx.asignacionCapacitacion.createMany).not.toHaveBeenCalled();
    expect(tx.asignacionCapacitacion.deleteMany).not.toHaveBeenCalled();
  });

  it('rechaza puestos de otra empresa, repetidos o no disponibles', async () => {
    db.puesto.findMany.mockResolvedValue([activo(P1)]);
    await expect(
      servicio.guardar(admin, 'c', { puestos: [{ puestoId: P1 }, { puestoId: P2 }] }, ahora),
    ).rejects.toThrow(MSJ_PUESTO_AJENO);
    await expect(
      servicio.guardar(admin, 'c', { puestos: [{ puestoId: P1 }, { puestoId: P1 }] }, ahora),
    ).rejects.toThrow(MSJ_PUESTO_REPETIDO);
    db.puesto.findMany.mockResolvedValue([{ id: P1, activo: false, area: { activa: true } }]);
    await expect(
      servicio.guardar(admin, 'c', { puestos: [{ puestoId: P1 }] }, ahora),
    ).rejects.toThrow(MSJ_PUESTO_NO_DISPONIBLE);
    expect(tx.asignacionCapacitacion.upsert).not.toHaveBeenCalled();
  });

  it('conserva un puesto ya asignado aunque luego se haya desactivado', async () => {
    db.puesto.findMany.mockResolvedValue([{ id: P1, activo: false, area: { activa: true } }]);
    db.asignacionCapacitacion.findMany.mockResolvedValueOnce([{ puestoId: P1, fechaLimite: null }]);
    await expect(
      servicio.guardar(admin, 'c', { puestos: [{ puestoId: P1 }] }, ahora),
    ).resolves.toBeDefined();
  });

  it('no acepta una fecha límite pasada, salvo la que ya tenía', async () => {
    await expect(
      servicio.guardar(
        admin,
        'c',
        { puestos: [{ puestoId: P1, fechaLimite: '2026-12-01' }] },
        ahora,
      ),
    ).rejects.toThrow(MSJ_FECHA_PASADA);
    db.asignacionCapacitacion.findMany.mockResolvedValueOnce([
      { puestoId: P1, fechaLimite: new Date('2026-12-01T00:00:00Z') },
    ]);
    await expect(
      servicio.guardar(
        admin,
        'c',
        { puestos: [{ puestoId: P1, fechaLimite: '2026-12-01' }] },
        ahora,
      ),
    ).resolves.toBeDefined();
    await expect(
      servicio.guardar(
        admin,
        'c',
        { puestos: [{ puestoId: P1, fechaLimite: '2026-02-30' }] },
        ahora,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('capacitación de otra empresa: 404; supervisor o trabajador: 403', async () => {
    db.capacitacion.findFirst.mockResolvedValue(null);
    await expect(servicio.listar(admin, 'otra')).rejects.toThrow(NotFoundException);
    await expect(servicio.listar({ ...admin, rol: 'SUPERVISOR' }, 'c')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('valida el cuerpo con mensajes en español', async () => {
    const pipe = crearValidationPipe();
    await expect(
      pipe.transform(
        { puestos: [{ puestoId: 'x' }] },
        { type: 'body', metatype: AsignarPuestosDto },
      ),
    ).rejects.toMatchObject({ response: { message: ['El puesto no es válido.'] } });
    await expect(
      pipe.transform(
        { puestos: [{ puestoId: P1, fechaLimite: '20/12/2026' }] },
        { type: 'body', metatype: AsignarPuestosDto },
      ),
    ).rejects.toMatchObject({
      response: { message: ['La fecha límite debe tener el formato AAAA-MM-DD.'] },
    });
  });
});
