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
    usuario: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
      findFirst: jest.fn(),
    },
    capacitacion: { findMany: jest.fn().mockResolvedValue([]) },
    avanceCapacitacion: { findMany: jest.fn().mockResolvedValue([]) },
    $queryRaw: jest.fn().mockResolvedValue([]),
    sede: { findFirst: jest.fn().mockResolvedValue({ nombre: 'Lima' }) },
    area: { findFirst: jest.fn().mockResolvedValue({ nombre: 'Operaciones' }) },
    empresa: { findFirst: jest.fn().mockResolvedValue({ razonSocial: 'Empresa Demo SAC' }) },
    materialCapacitacion: {
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
    },
  };
  const almacen = {
    firmarLectura: jest.fn().mockResolvedValue('https://archivos.example/archivo'),
  };
  const documentosPdf = {
    reporte: jest.fn().mockResolvedValue(Buffer.from('%PDF')),
    historialCapacitaciones: jest.fn().mockResolvedValue(Buffer.from('%PDF')),
  };
  const controller = new EspaciosController(
    prisma as unknown as PrismaService,
    almacen as unknown as AlmacenMaterial,
    documentosPdf as unknown as DocumentosPdfService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    documentosPdf.reporte.mockResolvedValue(Buffer.from('%PDF'));
  });

  it('HU-68: limita el historial al trabajador de la empresa y exporta todas las capacitaciones', async () => {
    const admin: UsuarioSesion = { ...sesion, rol: 'ADMINISTRADOR_EMPRESA' };
    const fecha = new Date('2026-12-15T12:00:00Z');
    prisma.usuario.findFirst.mockResolvedValue({
      nombres: 'Ana',
      apellidos: 'Demo',
      puestoId: 'puesto',
      sede: null,
      area: null,
      puesto: null,
    });
    const base = {
      titulo: 'Seguridad',
      notaMinima: 11,
      intentos: 3,
      _count: { capsulas: 4 },
      asignaciones: [],
      asignacionesDirectas: [],
      avances: [],
      certificados: [],
      eventosAprendizaje: [],
    };
    prisma.capacitacion.findMany.mockResolvedValueOnce([
      { ...base, id: 'pendiente', asignacionesDirectas: [{ creadoEn: fecha }] },
      {
        ...base,
        id: 'anterior',
        avances: [
          {
            capsulasCompletadas: 4,
            mejorNota: 18,
            intentosUsados: 2,
            iniciadoEn: fecha,
            aprobadoEn: fecha,
            completadoEn: fecha,
            certificadosAnteriores: [],
          },
        ],
        certificados: [
          {
            codigo: 'certificado',
            capacitacionTitulo: 'Versión anterior',
            nota: 18,
            aprobadoEn: fecha,
            emitidoEn: fecha,
            reemplazadoPor: null,
          },
        ],
      },
    ]);
    const archivo = await controller.historialPdf(admin, 'trabajador');
    expect(archivo).toBeInstanceOf(StreamableFile);
    expect(prisma.usuario.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'trabajador', empresaId: 'empresa', rol: 'TRABAJADOR' },
      }),
    );
    expect(documentosPdf.historialCapacitaciones).toHaveBeenCalledWith(
      expect.objectContaining({
        capacitaciones: [
          expect.objectContaining({ estado: 'PENDIENTE', nota: null }),
          expect.objectContaining({
            estado: 'APROBADA',
            nota: 18,
            intentosUsados: 2,
            certificados: [expect.objectContaining({ titulo: 'Versión anterior' })],
          }),
        ],
      }),
    );
    await expect(controller.historial(sesion, 'trabajador')).rejects.toMatchObject({ status: 403 });
    prisma.usuario.findFirst.mockResolvedValueOnce(null);
    await expect(controller.historial(admin, 'otra-empresa')).rejects.toMatchObject({
      status: 404,
    });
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
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
    await controller.reportes(sesion, { pagina: 1 });
    const sql = prisma.$queryRaw.mock.calls[0][0];
    expect(sql.values).toEqual(expect.arrayContaining(['empresa', 'sede', 'area']));
    expect(sql.sql).toContain('sede_id =');
    expect(sql.sql).toContain('area_id =');
    expect(sql.sql).toContain("c.estado = 'PUBLISHED'");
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
    const consulta = prisma.$queryRaw.mock.calls[0][0];
    expect(consulta.values).toEqual(expect.arrayContaining(['empresa', ...Object.values(filtro)]));
    expect(consulta.sql).toContain("rol = 'TRABAJADOR'");
    expect(consulta.sql.includes('AND sede_id =')).toBe('sedeId' in filtro);
    expect(consulta.sql.includes('AND area_id =')).toBe('areaId' in filtro);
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
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('incluye asignaciones vencidas sin avance y aplica el mismo filtro en PDF', async () => {
    const fila = {
      id: 'trabajador:curso',
      trabajador: 'Ana',
      sede: 'Lima',
      area: 'Operaciones',
      capacitacion: 'Inducción',
      tieneAvance: false,
      capsulasCompletadas: 0,
      mejorNota: null,
      intentosUsados: 0,
      iniciadoEn: null,
      notaMinima: 14,
      intentos: 3,
      totalCapsulas: 4,
      fechaLimite: '2000-01-01',
    };
    prisma.$queryRaw.mockResolvedValueOnce([fila]);
    const r = await controller.reportes(sesion, { pagina: 1, estado: 'VENCIDA' });
    expect(r.items).toEqual([
      expect.objectContaining({
        id: 'trabajador:curso',
        estado: 'PENDIENTE',
        avance: 0,
        nota: null,
        urgencia: 'VENCIDA',
        fechaLimite: '2000-01-01',
        aprobada: false,
      }),
    ]);
    const sql = prisma.$queryRaw.mock.calls[0][0].sql;
    expect(sql).toContain('JOIN asignaciones_capacitacion');
    expect(sql).toContain('JOIN asignaciones_trabajador');
    expect(sql).toContain('LEFT JOIN avances_capacitacion');
    expect(sql).toContain('GROUP BY usuario_id, capacitacion_id');
    expect(sql).toContain('WHERE f.fecha_limite <');
    prisma.$queryRaw.mockResolvedValueOnce([fila]);
    await controller.reportePdf(sesion, { pagina: 1, estado: 'VENCIDA' });
    expect(documentosPdf.reporte).toHaveBeenCalledWith(
      r.items,
      1,
      {
        sede: 'Lima',
        area: 'Operaciones',
      },
      'Empresa Demo SAC',
    );
  });

  it('genera el PDF solo para el alcance autorizado del reporte', async () => {
    const pdf = await controller.reportePdf(sesion, { pagina: 2 });
    expect(pdf).toBeInstanceOf(StreamableFile);
    expect(documentosPdf.reporte).toHaveBeenCalledWith(
      [],
      2,
      {
        sede: 'Lima',
        area: 'Operaciones',
      },
      'Empresa Demo SAC',
    );
    await expect(
      controller.reportePdf(sesion, { pagina: 1, sedeId: 'otra' }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('DEF-168: incluye al trabajador asignado que aún no empezó, con 0 % y sin nota', async () => {
    prisma.$queryRaw.mockResolvedValueOnce([
      {
        id: 'trab-1:curso-1',
        trabajador: 'Ana Pérez',
        sede: 'Lima',
        area: 'Operaciones',
        capacitacion: 'Inducción',
        tieneAvance: false,
        capsulasCompletadas: 0,
        mejorNota: null,
        intentosUsados: 0,
        iniciadoEn: null,
        notaMinima: 14,
        intentos: 3,
        totalCapsulas: 4,
        fechaLimite: null,
      },
    ]);
    const reporte = await controller.reportes(sesion, { pagina: 1 });
    expect(reporte.items).toEqual([
      expect.objectContaining({
        id: 'trab-1:curso-1',
        trabajador: 'Ana Pérez',
        sede: 'Lima',
        area: 'Operaciones',
        capacitacion: 'Inducción',
        estado: 'PENDIENTE',
        nota: null,
        aprobada: false,
        avance: 0,
      }),
    ]);
    const sql = prisma.$queryRaw.mock.calls[0][0].sql;
    expect(sql).toContain('JOIN asignaciones_capacitacion');
    expect(sql).toContain('JOIN asignaciones_trabajador');
    expect(sql).toContain('LEFT JOIN avances_capacitacion');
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
