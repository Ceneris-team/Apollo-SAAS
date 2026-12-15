import { StreamableFile } from '@nestjs/common';
import { EspaciosController } from './espacios.module';
import type { PrismaService } from '../prisma/prisma.service';
import type { AlmacenMaterial } from '../materiales/almacen';
import type { UsuarioSesion } from '../auth/decoradores';
import type { DocumentosPdfService } from '../documentos-pdf/documentos-pdf.service';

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
    $transaction: jest.fn((ejecutar: (tx: unknown) => unknown) => ejecutar(prisma)),
    usuario: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
    avanceCapacitacion: { findMany: jest.fn().mockResolvedValue([]) },
    materialCapacitacion: {
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
    },
  };
  const almacen = {
    firmarLectura: jest.fn().mockResolvedValue('https://archivos.example/archivo'),
  };
  const documentosPdf = { reporte: jest.fn().mockResolvedValue(Buffer.from('%PDF')) };
  const controller = new EspaciosController(
    prisma as unknown as PrismaService,
    almacen as unknown as AlmacenMaterial,
    documentosPdf as unknown as DocumentosPdfService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    documentosPdf.reporte.mockResolvedValue(Buffer.from('%PDF'));
  });

  it('mantiene el tamaño de archivo como número después de migrar a BIGINT', async () => {
    prisma.materialCapacitacion.findMany.mockResolvedValueOnce([
      {
        id: 'material',
        nombre: 'video.mp4',
        bytes: 5_000_000_000n,
        capacitacion: { titulo: 'Inducción' },
      },
    ]);
    const resultado = await controller.archivos(sesion, { pagina: 1 });
    expect(resultado.items[0].bytes).toBe(5_000_000_000);
  });

  it('lista el DNI en modo consulta solo para trabajadores de la sede y el área', async () => {
    prisma.usuario.findMany.mockResolvedValueOnce([
      { id: 'con-dni', tipoDocumento: 'DNI', numeroDocumento: '01234567' },
      { id: 'con-ce', tipoDocumento: 'CE', numeroDocumento: '000123456' },
    ]);
    const resultado = await controller.equipo(sesion, { pagina: 1 });
    expect(prisma.usuario.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: equipo,
        select: {
          id: true,
          nombres: true,
          apellidos: true,
          activo: true,
          tipoDocumento: true,
          numeroDocumento: true,
          puesto: { select: { nombre: true } },
        },
      }),
    );
    expect(resultado.items).toEqual([
      { id: 'con-dni', dni: '01234567' },
      { id: 'con-ce', dni: null },
    ]);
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

  it('genera el PDF solo para el alcance autorizado del reporte', async () => {
    const pdf = await controller.reportePdf(sesion, { pagina: 2 });
    expect(pdf).toBeInstanceOf(StreamableFile);
    expect(documentosPdf.reporte).toHaveBeenCalledWith([], 2);
    await expect(
      controller.reportePdf(sesion, { pagina: 1, sedeId: 'otra' }),
    ).rejects.toMatchObject({ status: 403 });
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
