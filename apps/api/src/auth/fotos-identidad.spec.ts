import {
  BadRequestException,
  ConflictException,
  type ExecutionContext,
  ForbiddenException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import sharp from 'sharp';
import request from 'supertest';
import type { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';
import { ConsentimientoIdentidadInterceptor } from './consentimiento-identidad.interceptor';
import type { UsuarioSesion } from './decoradores';
import { MAX_FOTO_IDENTIDAD, prepararFotos } from './fotos-identidad';
import { PerfilController } from './perfil.controller';
import { PerfilService } from './perfil.service';

const trabajador: UsuarioSesion = {
  id: 'ana',
  empresaId: 'empresa',
  usuario: 'ana',
  rol: 'TRABAJADOR',
  email: null,
};

function archivo(buffer: Buffer) {
  return { buffer, mimetype: 'image/png' } as Express.Multer.File;
}

describe('Fotos de identidad del trabajador', () => {
  const findUnique = jest.fn();
  const createMany = jest.fn();
  const buscarEnvio = jest.fn();
  const updateMany = jest.fn();
  const perfil = new PerfilService({
    usuario: { findUniqueOrThrow: async () => ({ versionDatosIdentidad: 'actual' }) },
    consentimientoBiometrico: { findUnique },
    envioIdentidad: { createMany, findUnique: buscarEnvio, updateMany },
  } as unknown as PrismaService);
  const interceptor = new ConsentimientoIdentidadInterceptor(perfil);
  const contexto = {
    switchToHttp: () => ({ getRequest: () => ({ usuario: trabajador }) }),
  } as unknown as ExecutionContext;
  const siguiente = { handle: jest.fn() };
  let foto: Express.Multer.File;
  beforeAll(async () => {
    foto = archivo(
      await sharp({ create: { width: 16, height: 24, channels: 3, background: 'blue' } })
        .png()
        .withMetadata({ orientation: 6 })
        .toBuffer(),
    );
  });
  beforeEach(() => jest.resetAllMocks());

  it('comprueba el consentimiento antes de permitir la lectura de los archivos', async () => {
    findUnique.mockResolvedValue(null);
    await expect(interceptor.intercept(contexto, siguiente)).rejects.toThrow(ForbiddenException);
    expect(siguiente.handle).not.toHaveBeenCalled();
    findUnique.mockResolvedValue({ aceptadoEn: new Date(), envio: null });
    await interceptor.intercept(contexto, siguiente);
    expect(siguiente.handle).toHaveBeenCalledTimes(1);
  });

  it.each(['PENDIENTE', 'APROBADA'])('evita reemplazar un envío en estado %s', async (estado) => {
    findUnique.mockResolvedValue({
      aceptadoEn: new Date(),
      envio: { estado, versionDatos: 'actual' },
      usuario: { versionDatosIdentidad: 'actual' },
    });
    await expect(interceptor.intercept(contexto, siguiente)).rejects.toThrow(ConflictException);
    expect(siguiente.handle).not.toHaveBeenCalled();
    buscarEnvio.mockResolvedValue({ estado, versionDatos: 'actual' });
    await expect(perfil.enviarIdentidad(trabajador)).rejects.toThrow(ConflictException);
    expect(createMany).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('muestra el motivo y reemplaza solo el envío rechazado de ese trabajador', async () => {
    const anterior = {
      estado: 'RECHAZADA',
      enviadoEn: new Date('2026-01-01'),
      motivoRechazo: 'No se lee el reverso.',
    };
    const aceptadoEn = new Date('2025-12-31');
    findUnique.mockResolvedValue({
      aceptadoEn,
      envio: anterior,
      usuario: { versionDatosIdentidad: 'actual' },
    });
    const aviso = await perfil.consentimiento(trabajador);
    expect(aviso.envio?.motivoRechazo).toBe(anterior.motivoRechazo);
    await interceptor.intercept(contexto, siguiente);
    expect(siguiente.handle).toHaveBeenCalledTimes(1);
    buscarEnvio.mockResolvedValue(anterior);
    const fotos = { anverso: [foto], reverso: [foto], selfie: [foto] };
    await expect(perfil.enviarIdentidad(trabajador, { ...fotos, selfie: [] })).rejects.toThrow(
      BadRequestException,
    );
    expect(updateMany).not.toHaveBeenCalled();

    updateMany.mockResolvedValue({ count: 1 });
    const envio = { estado: 'PENDIENTE', enviadoEn: new Date(), motivoRechazo: null };
    findUnique.mockResolvedValue({
      aceptadoEn,
      envio: { ...envio, versionDatos: 'actual' },
      usuario: { versionDatosIdentidad: 'actual' },
    });
    const resultado = await perfil.enviarIdentidad(trabajador, fotos);
    const clave = {
      usuarioId: trabajador.id,
      empresaId: trabajador.empresaId,
      version: aviso.version,
    };
    expect(buscarEnvio).toHaveBeenCalledWith({
      where: { empresaId_usuarioId_version: clave },
      select: { estado: true, enviadoEn: true, objetoId: true, versionDatos: true },
    });
    expect(updateMany).toHaveBeenCalledWith({
      where: { ...clave, estado: 'RECHAZADA', enviadoEn: anterior.enviadoEn },
      data: {
        anverso: expect.any(Uint8Array),
        reverso: expect.any(Uint8Array),
        selfie: expect.any(Uint8Array),
        versionDatos: 'actual',
        estado: 'PENDIENTE',
        motivoRechazo: null,
        enviadoEn: expect.any(Date),
      },
    });
    expect(createMany).not.toHaveBeenCalled();
    expect(resultado.envio).toEqual(envio);
    expect(resultado.aceptadoEn).toEqual(aceptadoEn);
  });

  it('rechaza un segundo reenvío si otra pestaña ya sustituyó las fotos', async () => {
    buscarEnvio.mockResolvedValue({ estado: 'RECHAZADA', enviadoEn: new Date() });
    updateMany.mockResolvedValue({ count: 0 });
    await expect(
      perfil.enviarIdentidad(trabajador, {
        anverso: [foto],
        reverso: [foto],
        selfie: [foto],
      }),
    ).rejects.toThrow(ConflictException);
    expect(createMany).not.toHaveBeenCalled();
  });

  it('no guarda envíos incompletos, duplicados o con contenido inválido', async () => {
    for (const selfie of [[], [foto, foto], [archivo(Buffer.from('no soy una foto'))]]) {
      await expect(
        perfil.enviarIdentidad(trabajador, {
          anverso: [foto],
          reverso: [foto],
          selfie,
        }),
      ).rejects.toThrow(BadRequestException);
    }
    expect(createMany).not.toHaveBeenCalled();
  });

  it.each([
    [12000, 9000, 108],
    [16000, 12500, 200],
  ])('DEF-80: reduce un JPG de %i × %i (%i MP) antes de guardarlo', async (width, height) => {
    const jpg = await sharp({ create: { width, height, channels: 3, background: 'gray' } })
      .jpeg()
      .toBuffer();
    expect(jpg.length).toBeLessThanOrEqual(MAX_FOTO_IDENTIDAD);
    const resultado = await prepararFotos({
      anverso: [archivo(jpg)],
      reverso: [foto],
      selfie: [foto],
    });
    expect(await sharp(resultado.anverso).metadata()).toMatchObject({
      format: 'jpeg',
      width: 4096,
      height: Math.round((4096 * height) / width),
    });
  });

  it('DEF-83: Multer admite exactamente 10 MB y responde 413 en español si se exceden', async () => {
    const enviarIdentidad = jest.fn().mockResolvedValue({ envio: { estado: 'PENDIENTE' } });
    const modulo = await Test.createTestingModule({
      controllers: [PerfilController],
      providers: [
        { provide: AuthService, useValue: {} },
        {
          provide: PerfilService,
          useValue: {
            consentimiento: async () => ({ aceptadoEn: new Date(), envio: null }),
            enviarIdentidad,
          },
        },
      ],
    }).compile();
    const app = modulo.createNestApplication();
    try {
      await app.init();
      const subir = (bytes: number) =>
        request(app.getHttpServer())
          .post('/perfil/identidad')
          .attach('anverso', foto.buffer, 'anverso.png')
          .attach('reverso', foto.buffer, 'reverso.png')
          .attach('selfie', Buffer.alloc(bytes), 'selfie.jpg');
      await subir(MAX_FOTO_IDENTIDAD).expect(201);
      const respuesta = await subir(MAX_FOTO_IDENTIDAD + 1).expect(413);
      expect(respuesta.body).toMatchObject({
        statusCode: 413,
        message: 'Cada foto debe pesar como máximo 10 MB.',
      });
      expect(enviarIdentidad).toHaveBeenCalledTimes(1);
    } finally {
      await app.close();
    }
  });

  it('aplica el límite de tamaño a cada archivo y admite exactamente 10 MB', async () => {
    const buffer = Buffer.alloc(MAX_FOTO_IDENTIDAD);
    foto.buffer.copy(buffer);
    const fotos = { anverso: [foto], reverso: [foto], selfie: [archivo(buffer)] };
    const resultado = await prepararFotos(fotos);
    expect(await sharp(resultado.selfie).metadata()).toMatchObject({
      format: 'jpeg',
      width: 24,
      height: 16,
    });
    expect((await sharp(resultado.selfie).metadata()).exif).toBeUndefined();
    fotos.selfie = [archivo(Buffer.alloc(MAX_FOTO_IDENTIDAD + 1))];
    await expect(prepararFotos(fotos)).rejects.toThrow(PayloadTooLargeException);
  });

  it('guarda las tres fotos juntas bajo el consentimiento de la sesión y devuelve solo metadatos', async () => {
    const envio = { estado: 'PENDIENTE', enviadoEn: new Date() };
    findUnique.mockResolvedValue({
      aceptadoEn: new Date(),
      envio: { ...envio, versionDatos: 'actual' },
      usuario: { versionDatosIdentidad: 'actual' },
    });
    createMany.mockResolvedValue({ count: 1 });
    const fotos = { anverso: [foto], reverso: [foto], selfie: [foto] };
    const respuesta = await perfil.enviarIdentidad(trabajador, fotos);
    expect(createMany).toHaveBeenCalledWith({
      data: [
        {
          empresaId: trabajador.empresaId,
          usuarioId: trabajador.id,
          version: respuesta.version,
          versionDatos: 'actual',
          anverso: expect.any(Uint8Array),
          reverso: expect.any(Uint8Array),
          selfie: expect.any(Uint8Array),
        },
      ],
      skipDuplicates: true,
    });
    expect(respuesta.envio).toEqual(envio);
    createMany.mockResolvedValue({ count: 0 });
    await expect(perfil.enviarIdentidad(trabajador, fotos)).rejects.toThrow(ConflictException);
  });
});
