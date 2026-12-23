import { LimiteAlcanzadoException } from '../limites/politica';
import { MaterialesService } from './materiales.service';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AlmacenMaterial } from './almacen';
import type { UsuarioSesion } from '../auth/decoradores';

/** HU-03: límites sin tope; ejecuta la acción con el mismo mock de BD. */
const limitesLibres = (db: unknown) => ({
  verificar: jest.fn(),
  conLimite: jest.fn((_e: string, _r: string, _n: unknown, accion: (tx: unknown) => unknown) =>
    accion(db),
  ),
});

describe('HU18: autorización y reanudación', () => {
  const sesion: UsuarioSesion = {
    id: 'supervisor',
    usuario: 'test',
    email: null,
    rol: 'SUPERVISOR',
    empresaId: 'empresa',
  };
  const hash = Buffer.alloc(32, 1).toString('base64');
  let servicio: MaterialesService;
  const material = {
    id: 'material',
    clienteId: 'cliente',
    capacitacionId: 'curso',
    nombre: 'a.pdf',
    bytes: 10,
    hashes: [hash],
    estado: 'SUBIENDO',
    uploadId: 'upload',
    claveS3: 'privado',
  };
  const db = {
    capacitacion: { findFirst: jest.fn() },
    materialCapacitacion: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  };
  const almacen = { iniciar: jest.fn(), partes: jest.fn(), cancelar: jest.fn(), firmar: jest.fn() };
  beforeEach(() => {
    jest.resetAllMocks();
    db.capacitacion.findFirst.mockResolvedValue({
      id: 'curso',
      estado: 'DRAFT',
      empresa: { maxArchivoBytes: 100 },
    });
    db.materialCapacitacion.findFirst.mockResolvedValue(material);
    db.materialCapacitacion.findUnique.mockResolvedValue(material);
    db.materialCapacitacion.findUniqueOrThrow.mockResolvedValue({
      ...material,
      estado: 'COMPLETANDO',
    });
    db.materialCapacitacion.updateMany.mockResolvedValue({ count: 1 });
    almacen.partes.mockResolvedValue([{ numero: 1, bytes: 10, etag: 'etag', checksum: hash }]);
    servicio = new MaterialesService(
      db as unknown as PrismaService,
      almacen as unknown as AlmacenMaterial,
      limitesLibres(db) as never,
    );
  });
  it('limita al supervisor a su empresa y sus cursos', async () => {
    await servicio.curso(sesion, 'curso');
    expect(db.capacitacion.findFirst.mock.calls[0][0].where).toEqual({
      id: 'curso',
      empresaId: 'empresa',
      creadoPorId: 'supervisor',
    });
  });
  it('rechaza al trabajador antes de consultar la base', async () => {
    await expect(servicio.curso({ ...sesion, rol: 'TRABAJADOR' }, 'curso')).rejects.toThrow();
    expect(db.capacitacion.findFirst).not.toHaveBeenCalled();
  });
  it('rechaza un curso inaccesible sin contactar S3', async () => {
    db.capacitacion.findFirst.mockResolvedValue(null);
    await expect(servicio.estado(sesion, 'otro', 'material')).rejects.toThrow();
    expect(almacen.partes).not.toHaveBeenCalled();
  });
  it('bloquea modificaciones de cursos en revisión', async () => {
    db.capacitacion.findFirst.mockResolvedValue({ estado: 'IN_REVIEW' });
    await expect(servicio.completar(sesion, 'curso', 'material')).rejects.toThrow();
    expect(almacen.partes).not.toHaveBeenCalled();
  });
  it('devuelve partes persistidas para reanudar sin reiniciar S3', async () => {
    expect((await servicio.estado(sesion, 'curso', 'material')).partes).toEqual([
      { numero: 1, bytes: 10 },
    ]);
    expect(almacen.iniciar).not.toHaveBeenCalled();
  });
  it('reutiliza la misma carga ante reintentos de inicio', async () => {
    await servicio.iniciar(sesion, 'curso', {
      clienteId: 'cliente',
      nombre: 'a.pdf',
      bytes: 10,
      hashes: [hash],
    });
    expect(db.materialCapacitacion.create).not.toHaveBeenCalled();
    expect(almacen.iniciar).not.toHaveBeenCalled();
  });
  it('HU-24: guarda segmentos temporizados de un video listo', async () => {
    db.capacitacion.findFirst.mockResolvedValue({
      id: 'curso',
      empresaId: 'empresa',
      estado: 'DRAFT',
      empresa: { maxArchivoBytes: 100 },
    });
    db.materialCapacitacion.findFirst.mockResolvedValue({
      id: 'material',
      extension: 'mp4',
      estado: 'LISTO',
      metadatos: { duracionSegundos: 600 },
    });
    const segmentos = [
      { inicioSeg: 0, finSeg: 5.2, texto: 'Introducción' },
      { inicioSeg: 5.2, finSeg: 10, texto: 'Seguridad laboral' },
    ];
    await servicio.guardarTranscripcion(sesion, 'curso', 'material', { segmentos });
    expect(db.materialCapacitacion.update).toHaveBeenCalledWith({
      where: { id: 'material' },
      data: {
        transcripcion: segmentos,
        transcripcionDisponible: true,
        transcripcionEstado: 'LISTO',
        transcripcionMotivo: null,
        transcripcionJobName: null,
        transcripcionLeaseHasta: null,
        transcripcionLeaseToken: null,
      },
    });
  });
  it('HU-24: rechaza segmentos fuera de orden antes de guardarlos', async () => {
    db.capacitacion.findFirst.mockResolvedValue({
      id: 'curso',
      empresaId: 'empresa',
      estado: 'DRAFT',
      empresa: { maxArchivoBytes: 100 },
    });
    db.materialCapacitacion.findFirst.mockResolvedValue({
      id: 'material',
      extension: 'mp4',
      estado: 'LISTO',
      metadatos: { duracionSegundos: 600 },
    });
    await expect(
      servicio.guardarTranscripcion(sesion, 'curso', 'material', {
        segmentos: [
          { inicioSeg: 5, finSeg: 8, texto: 'Segundo' },
          { inicioSeg: 4, finSeg: 7, texto: 'Primero' },
        ],
      }),
    ).rejects.toThrow('tiempos o texto inválidos');
    expect(db.materialCapacitacion.update).not.toHaveBeenCalled();
  });
  it('HT-13: permite reintentar una transcripción marcada en error', async () => {
    db.capacitacion.findFirst.mockResolvedValueOnce({
      id: 'curso',
      empresaId: 'empresa',
      estado: 'DRAFT',
      empresa: { maxArchivoBytes: 100 },
    });
    db.materialCapacitacion.findFirst.mockResolvedValueOnce({
      id: 'material',
      extension: 'mp4',
      estado: 'LISTO',
      transcripcionEstado: 'ERROR',
      transcripcionAudioKey: null,
    });

    await servicio.reintentarTranscripcion(sesion, 'curso', 'material');

    expect(db.materialCapacitacion.updateMany).toHaveBeenCalledWith({
      where: { id: 'material', transcripcionEstado: 'ERROR' },
      data: expect.objectContaining({
        transcripcionEstado: 'PENDIENTE',
        transcripcionIntentos: 0,
        transcripcionDisponible: false,
        transcripcion: Prisma.DbNull,
      }),
    });
  });
  it('HT-12: permite reintentar solo una conversión de video marcada en error', async () => {
    db.capacitacion.findFirst.mockResolvedValueOnce({
      id: 'curso',
      empresaId: 'empresa',
      estado: 'DRAFT',
      empresa: { maxArchivoBytes: 100 },
    });
    db.materialCapacitacion.findFirst.mockResolvedValueOnce({
      id: 'material',
      extension: 'mp4',
      estado: 'LISTO',
      videoEstado: 'ERROR',
    });
    db.materialCapacitacion.findUniqueOrThrow.mockResolvedValueOnce({
      ...material,
      extension: 'mp4',
      estado: 'LISTO',
      videoEstado: 'PENDIENTE',
    });

    await expect(servicio.reintentarVideo(sesion, 'curso', 'material')).resolves.toBeDefined();

    expect(db.materialCapacitacion.updateMany).toHaveBeenCalledWith({
      where: { id: 'material', videoEstado: 'ERROR' },
      data: expect.objectContaining({
        videoEstado: 'PENDIENTE',
        videoIntentos: 0,
        videoJobId: null,
      }),
    });
  });
  it('DEF-103: no reconvierte un video que ya está listo', async () => {
    db.capacitacion.findFirst.mockResolvedValueOnce({
      id: 'curso',
      empresaId: 'empresa',
      estado: 'DRAFT',
      empresa: { maxArchivoBytes: 100 },
    });
    db.materialCapacitacion.findFirst.mockResolvedValueOnce({
      id: 'material',
      extension: 'mp4',
      estado: 'LISTO',
      videoEstado: 'LISTO',
      videoManifestKey: 'media/empresa/material/v1/index.m3u8',
    });
    db.materialCapacitacion.findUniqueOrThrow.mockResolvedValueOnce({
      ...material,
      extension: 'mp4',
      estado: 'LISTO',
      videoEstado: 'LISTO',
      videoManifestKey: 'media/empresa/material/v1/index.m3u8',
    });

    await expect(servicio.reintentarVideo(sesion, 'curso', 'material')).resolves.toBeDefined();
    expect(db.materialCapacitacion.updateMany).not.toHaveBeenCalled();
  });
  it('HU-03: un archivo nuevo que no cabe en el almacenamiento no se registra', async () => {
    db.capacitacion.findFirst.mockResolvedValue({
      id: 'curso',
      empresaId: 'empresa',
      estado: 'DRAFT',
      empresa: { maxArchivoBytes: 100 },
    });
    db.materialCapacitacion.findUnique.mockResolvedValue(null);
    const limites = {
      conLimite: jest
        .fn()
        .mockRejectedValue(
          new LimiteAlcanzadoException(
            { recurso: 'ALMACENAMIENTO', uso: 95n, limite: 100n, ciclo: '100', plan: 'Básico' },
            10n,
          ),
        ),
    };
    servicio = new MaterialesService(
      db as unknown as PrismaService,
      almacen as unknown as AlmacenMaterial,
      limites as never,
    );
    await expect(
      servicio.iniciar(sesion, 'curso', {
        clienteId: 'cliente',
        nombre: 'a.pdf',
        bytes: 10,
        hashes: [hash],
      }),
    ).rejects.toThrow(LimiteAlcanzadoException);
    expect(limites.conLimite).toHaveBeenCalledWith(
      'empresa',
      'ALMACENAMIENTO',
      10,
      expect.any(Function),
    );
    expect(db.materialCapacitacion.create).not.toHaveBeenCalled();
    expect(almacen.iniciar).not.toHaveBeenCalled();
  });
  it('no permite cambiar el archivo de una carga existente', async () => {
    await expect(
      servicio.iniciar(sesion, 'curso', {
        clienteId: 'cliente',
        nombre: 'b.pdf',
        bytes: 10,
        hashes: [hash],
      }),
    ).rejects.toThrow();
  });
  it('no encola una carga incompleta', async () => {
    almacen.partes.mockResolvedValue([]);
    await expect(servicio.completar(sesion, 'curso', 'material')).rejects.toThrow();
    expect(db.materialCapacitacion.updateMany).not.toHaveBeenCalled();
  });
  it('encola solamente después de validar las partes reales', async () => {
    await servicio.completar(sesion, 'curso', 'material');
    expect(db.materialCapacitacion.updateMany).toHaveBeenCalledWith({
      where: { id: 'material', estado: 'SUBIENDO' },
      data: { estado: 'COMPLETANDO', motivo: null },
    });
  });
  it('no aborta S3 cuando completar gana la carrera a cancelar', async () => {
    db.materialCapacitacion.updateMany.mockResolvedValue({ count: 0 });
    await expect(servicio.cancelar(sesion, 'curso', 'material')).rejects.toThrow();
    expect(almacen.cancelar).not.toHaveBeenCalled();
  });
  it('rechaza la firma de una parte fuera del archivo', async () => {
    await expect(servicio.firmar(sesion, 'curso', 'material', 2)).rejects.toThrow();
    expect(almacen.firmar).not.toHaveBeenCalled();
  });
});
