import { BadRequestException, NotFoundException } from '@nestjs/common';
import { VideoCapsulaService } from './video.service';
import { PrismaService } from '../prisma/prisma.service';
import { AlmacenMaterial } from '../materiales/almacen';
import type { UsuarioSesion } from '../auth/decoradores';

describe('HU26: video de una cápsula', () => {
  const sesion: UsuarioSesion = {
    id: 'supervisor',
    usuario: 's',
    email: null,
    rol: 'SUPERVISOR',
    empresaId: 'empresa',
  };
  const capsula = (extra: object = {}) => ({
    id: 'k',
    titulo: 'Intro',
    tipo: 'VIDEO',
    contenido: { inicioSeg: 10, finSeg: 70 },
    material: {
      claveS3: 'videos/intro.mp4',
      estado: 'LISTO',
      extension: 'mp4',
    },
    ...extra,
  });
  const db = {
    capacitacion: { findFirst: jest.fn() },
    capsula: { findFirst: jest.fn() },
  };
  const almacen = {
    firmarLectura: jest.fn<Promise<string>, [string, Date, number]>((clave) =>
      Promise.resolve(`https://s3/${clave}?firma`),
    ),
  };
  let servicio: VideoCapsulaService;
  beforeEach(() => {
    jest.clearAllMocks();
    db.capacitacion.findFirst.mockResolvedValue({ id: 'curso' });
    db.capsula.findFirst.mockResolvedValue(capsula());
    servicio = new VideoCapsulaService(
      db as unknown as PrismaService,
      almacen as unknown as AlmacenMaterial,
    );
  });

  it('firma el video y devuelve el fragmento de la cápsula', async () => {
    const r = await servicio.obtener(sesion, 'curso', 'k');
    expect(r).toEqual(
      expect.objectContaining({
        url: 'https://s3/videos/intro.mp4?firma',
        tipo: 'video/mp4',
        inicioSeg: 10,
        finSeg: 70,
      }),
    );
    expect(db.capacitacion.findFirst).toHaveBeenCalledWith({
      where: { id: 'curso', empresaId: 'empresa', creadoPorId: 'supervisor' },
      select: { id: true },
    });
  });

  it('rechaza cápsulas que no son de video o de otra capacitación', async () => {
    db.capsula.findFirst.mockResolvedValueOnce(
      capsula({ tipo: 'DIAPOSITIVAS' }),
    );
    await expect(servicio.obtener(sesion, 'curso', 'k')).rejects.toThrow(
      BadRequestException,
    );
    db.capsula.findFirst.mockResolvedValueOnce(null);
    await expect(servicio.obtener(sesion, 'curso', 'k')).rejects.toThrow(
      NotFoundException,
    );
    expect(almacen.firmarLectura).not.toHaveBeenCalled();
  });

  it('no firma si la capacitación no es accesible', async () => {
    db.capacitacion.findFirst.mockResolvedValue(null);
    await expect(servicio.obtener(sesion, 'curso', 'k')).rejects.toThrow(
      NotFoundException,
    );
    expect(db.capsula.findFirst).not.toHaveBeenCalled();
  });
});
