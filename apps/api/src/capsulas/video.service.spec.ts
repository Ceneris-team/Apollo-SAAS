import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { generateKeyPairSync } from 'node:crypto';
import { VideoCapsulaService } from './video.service';
import { PrismaService } from '../prisma/prisma.service';
import { AlmacenMaterial } from '../materiales/almacen';
import type { UsuarioSesion } from '../auth/decoradores';

describe('HU26: video de una cápsula', () => {
  const { privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  const sesion: UsuarioSesion = {
    id: 'supervisor',
    usuario: 's',
    email: null,
    rol: 'SUPERVISOR',
    empresaId: 'empresa',
  };
  const capsula = (extra: object = {}, materialExtra: object = {}) => ({
    id: 'k',
    titulo: 'Intro',
    tipo: 'VIDEO',
    contenido: { inicioSeg: 10, finSeg: 70 },
    material: {
      estado: 'LISTO',
      extension: 'mp4',
      claveS3: 'videos/intro.mp4',
      videoEstado: 'LISTO',
      videoMotivo: null,
      videoManifestKey: 'media/empresa/material/v1/index.m3u8',
      videoThumbnailKey: 'media/empresa/material/v1/thumbnail_cover.0000000.jpg',
      ...materialExtra,
    },
    ...extra,
  });
  const db = {
    capacitacion: { findFirst: jest.fn() },
    capsula: { findFirst: jest.fn() },
    materialCapacitacion: { findFirst: jest.fn() },
  };
  const almacen = {
    firmarLectura: jest.fn<Promise<string>, [string, Date, number]>((clave) =>
      Promise.resolve(`https://s3/${clave}?firma`),
    ),
  };
  let servicio: VideoCapsulaService;
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.CLOUDFRONT_DOMAIN = 'd123.cloudfront.net';
    process.env.CLOUDFRONT_MEDIA_KEY_PAIR_ID = 'K123';
    process.env.CLOUDFRONT_MEDIA_PRIVATE_KEY = privateKey;
    db.capacitacion.findFirst.mockResolvedValue({ id: 'curso' });
    db.capsula.findFirst.mockResolvedValue(capsula());
    servicio = new VideoCapsulaService(
      db as unknown as PrismaService,
      almacen as unknown as AlmacenMaterial,
    );
  });

  afterAll(() => {
    delete process.env.CLOUDFRONT_DOMAIN;
    delete process.env.CLOUDFRONT_MEDIA_KEY_PAIR_ID;
    delete process.env.CLOUDFRONT_MEDIA_PRIVATE_KEY;
  });

  it('firma el acceso CloudFront y devuelve la playlist, miniatura y fragmento', async () => {
    const r = await servicio.obtener(sesion, 'curso', 'k');
    expect(r).toEqual(
      expect.objectContaining({
        estado: 'LISTO',
        url: 'https://d123.cloudfront.net/media/empresa/material/v1/index.m3u8',
        thumbnailUrl:
          'https://d123.cloudfront.net/media/empresa/material/v1/thumbnail_cover.0000000.jpg',
        tipo: 'application/vnd.apple.mpegurl',
        inicioSeg: 10,
        finSeg: 70,
        cookiePath: '/media/empresa/material/v1/',
      }),
    );
    expect(r.cookies).toEqual(
      expect.objectContaining({
        'CloudFront-Policy': expect.any(String),
        'CloudFront-Signature': expect.any(String),
        'CloudFront-Key-Pair-Id': 'K123',
      }),
    );
    expect(db.capacitacion.findFirst).toHaveBeenCalledWith({
      where: { id: 'curso', empresaId: 'empresa', creadoPorId: 'supervisor' },
      select: { id: true },
    });
  });

  it('rechaza cápsulas que no son de video o de otra capacitación', async () => {
    db.capsula.findFirst.mockResolvedValueOnce(capsula({ tipo: 'DIAPOSITIVAS' }));
    await expect(servicio.obtener(sesion, 'curso', 'k')).rejects.toThrow(BadRequestException);
    db.capsula.findFirst.mockResolvedValueOnce(null);
    await expect(servicio.obtener(sesion, 'curso', 'k')).rejects.toThrow(NotFoundException);
  });

  it('devuelve estados pendientes y errores sin emitir cookies', async () => {
    db.capsula.findFirst
      .mockResolvedValueOnce(
        capsula({}, { videoEstado: 'PENDIENTE', videoManifestKey: null, videoThumbnailKey: null }),
      )
      .mockResolvedValueOnce(capsula({}, { videoEstado: 'ERROR', videoMotivo: 'falló' }));
    await expect(servicio.obtener(sesion, 'curso', 'k')).resolves.toEqual(
      expect.objectContaining({ estado: 'PROCESANDO', url: null }),
    );
    await expect(servicio.obtener(sesion, 'curso', 'k')).resolves.toEqual(
      expect.objectContaining({ estado: 'ERROR', motivo: 'falló', url: null }),
    );
  });

  it('mantiene accesibles los videos anteriores a HT-12 con su URL S3 firmada', async () => {
    db.capsula.findFirst.mockResolvedValueOnce(
      capsula({}, { videoEstado: 'NO_APLICA', videoManifestKey: null, videoThumbnailKey: null }),
    );
    const r = await servicio.obtener(sesion, 'curso', 'k');

    expect(r).toEqual(
      expect.objectContaining({
        estado: 'LISTO',
        url: 'https://s3/videos/intro.mp4?firma',
        tipo: 'video/mp4',
      }),
    );
    expect(almacen.firmarLectura).toHaveBeenCalledTimes(1);
  });

  it('DEF-242: obtiene el video fuente por material aunque la pregunta no tenga cápsula', async () => {
    db.materialCapacitacion.findFirst.mockResolvedValue({
      estado: 'LISTO',
      extension: 'mp4',
      claveS3: 'videos/intro.mp4',
      videoEstado: 'LISTO',
      videoMotivo: null,
      videoManifestKey: 'media/empresa/material/v1/index.m3u8',
      videoThumbnailKey: 'media/empresa/material/v1/thumbnail_cover.0000000.jpg',
    });
    const r = await servicio.obtenerPorMaterial(sesion, 'curso', 'material-1');
    expect(r).toEqual(expect.objectContaining({ capsula: null, estado: 'LISTO', inicioSeg: 0 }));
    expect(r.url).toContain('index.m3u8');
    expect(db.materialCapacitacion.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'material-1', capacitacionId: 'curso' },
      }),
    );
  });

  it('no deja una nueva reproducción en espera si falta configurar CloudFront', async () => {
    delete process.env.CLOUDFRONT_DOMAIN;
    await expect(servicio.obtener(sesion, 'curso', 'k')).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it('no firma si la capacitación no es accesible', async () => {
    db.capacitacion.findFirst.mockResolvedValue(null);
    await expect(servicio.obtener(sesion, 'curso', 'k')).rejects.toThrow(NotFoundException);
    expect(db.capsula.findFirst).not.toHaveBeenCalled();
  });
});
