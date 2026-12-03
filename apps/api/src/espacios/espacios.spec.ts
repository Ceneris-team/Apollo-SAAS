import { EspaciosController } from './espacios.module';
import type { PrismaService } from '../prisma/prisma.service';
import type { AlmacenMaterial } from '../materiales/almacen';
import type { UsuarioSesion } from '../auth/decoradores';

describe('Alcance de los espacios por rol', () => {
  const sesion: UsuarioSesion = {
    id: 'supervisor',
    usuario: 'supervisor',
    email: null,
    rol: 'SUPERVISOR',
    empresaId: 'empresa',
    sedeId: 'sede',
    areaId: 'area',
  };
  const equipo = { empresaId: 'empresa', sedeId: 'sede', areaId: 'area', rol: 'TRABAJADOR' };
  const prisma = {
    $transaction: jest.fn((operaciones: Promise<unknown>[]) => Promise.all(operaciones)),
    usuario: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
    avanceCapacitacion: { findMany: jest.fn().mockResolvedValue([]) },
    materialCapacitacion: { findFirst: jest.fn().mockResolvedValue(null) },
  };
  const almacen = {
    firmarLectura: jest.fn().mockResolvedValue('https://archivos.example/archivo'),
  };
  const controller = new EspaciosController(
    prisma as unknown as PrismaService,
    almacen as unknown as AlmacenMaterial,
  );

  beforeEach(() => jest.clearAllMocks());

  it('lista solo trabajadores del equipo y evita devolver claves o documentos', async () => {
    await controller.equipo(sesion, { pagina: 1 });
    expect(prisma.usuario.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: equipo,
        select: {
          id: true,
          nombres: true,
          apellidos: true,
          activo: true,
          puesto: { select: { nombre: true } },
        },
      }),
    );
  });

  it('rechaza un filtro fuera de la sede o área del supervisor sin leer avances', async () => {
    await expect(controller.reportes(sesion, { pagina: 1, sedeId: 'otra' })).rejects.toMatchObject({
      status: 403,
    });
    expect(prisma.avanceCapacitacion.findMany).not.toHaveBeenCalled();
    await controller.reportes(sesion, { pagina: 1 });
    expect(prisma.avanceCapacitacion.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { usuario: equipo, capacitacion: { empresaId: 'empresa', estado: 'PUBLISHED' } },
      }),
    );
  });

  it('solo firma un archivo listo de una capacitación asignada al equipo', async () => {
    await expect(controller.abrirArchivo(sesion, 'ajeno')).rejects.toMatchObject({ status: 404 });
    expect(almacen.firmarLectura).not.toHaveBeenCalled();
    expect(prisma.materialCapacitacion.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'ajeno',
        empresaId: 'empresa',
        estado: 'LISTO',
        capacitacion: {
          empresaId: 'empresa',
          estado: 'PUBLISHED',
          asignaciones: {
            some: {
              puesto: { empresaId: 'empresa', usuarios: { some: { ...equipo, activo: true } } },
            },
          },
        },
      },
      select: { claveS3: true },
    });
  });
});
