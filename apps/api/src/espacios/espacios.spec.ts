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
    capacitacion: { findMany: jest.fn().mockResolvedValue([]) },
    sede: { findFirst: jest.fn().mockResolvedValue({ nombre: 'Lima' }) },
    area: { findFirst: jest.fn().mockResolvedValue({ nombre: 'Operaciones' }) },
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

  it('HU-12: devuelve el alcance del supervisor con los nombres de su sede y área', async () => {
    const r = await controller.reportes(sesion, { pagina: 1 });
    expect(r.alcance).toEqual({ sede: 'Lima', area: 'Operaciones' });
    const admin = await controller.reportes(
      { ...sesion, rol: 'ADMINISTRADOR_EMPRESA' },
      { pagina: 1 },
    );
    expect(admin.alcance).toBeNull();
  });

  it.each([
    ['solo sede', { sedeId: 'sede', areaId: null }, { sedeId: 'sede' }],
    ['solo área', { sedeId: null, areaId: 'area' }, { areaId: 'area' }],
  ])('HU-12: un supervisor con %s ve solo a ese grupo', async (_, asignado, filtro) => {
    await controller.reportes({ ...sesion, ...asignado }, { pagina: 1 });
    expect(prisma.avanceCapacitacion.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          usuario: { empresaId: 'empresa', ...filtro, rol: 'TRABAJADOR' },
          capacitacion: { empresaId: 'empresa', estado: 'PUBLISHED' },
        },
      }),
    );
  });

  it('HU-12: sin sede ni área el supervisor no ve a nadie ni lee avances', async () => {
    const sinAlcance = { ...sesion, sedeId: null, areaId: null };
    await expect(controller.reportes(sinAlcance, { pagina: 1 })).resolves.toEqual({
      items: [],
      pagina: 1,
      siguiente: false,
      alcance: { sede: null, area: null },
    });
    await expect(controller.reportePdf(sinAlcance, { pagina: 1 })).rejects.toMatchObject({
      status: 403,
    });
    expect(prisma.avanceCapacitacion.findMany).not.toHaveBeenCalled();
  });

  it('genera el PDF solo para el alcance autorizado del reporte', async () => {
    const pdf = await controller.reportePdf(sesion, { pagina: 2 });
    expect(pdf).toBeInstanceOf(StreamableFile);
    expect(documentosPdf.reporte).toHaveBeenCalledWith([], 2, {
      sede: 'Lima',
      area: 'Operaciones',
    });
    await expect(
      controller.reportePdf(sesion, { pagina: 1, sedeId: 'otra' }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('DEF-168: incluye al trabajador asignado que aún no empezó, con 0 % y sin nota', async () => {
    prisma.avanceCapacitacion.findMany.mockResolvedValueOnce([]);
    prisma.usuario.findMany.mockResolvedValueOnce([
      {
        id: 'trab-1',
        nombres: 'Ana',
        apellidos: 'Pérez',
        puestoId: 'puesto-1',
        sede: { nombre: 'Lima' },
        area: { nombre: 'Operaciones' },
      },
    ]);
    prisma.capacitacion.findMany.mockResolvedValueOnce([
      {
        id: 'curso-1',
        titulo: 'Inducción',
        asignacionesDirectas: [],
        asignaciones: [{ puestoId: 'puesto-1' }],
      },
    ]);
    const reporte = await controller.reportes(sesion, { pagina: 1 });
    expect(reporte.items).toEqual([
      {
        id: 'trab-1:curso-1',
        trabajador: 'Ana Pérez',
        sede: 'Lima',
        area: 'Operaciones',
        capacitacion: 'Inducción',
        nota: null,
        aprobada: false,
        avance: 0,
      },
    ]);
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
