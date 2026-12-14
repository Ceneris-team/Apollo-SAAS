import {
  BadRequestException,
  ConflictException,
  type ExecutionContext,
  ForbiddenException,
  PayloadTooLargeException,
} from '@nestjs/common';
import sharp from 'sharp';
import type { PrismaService } from '../prisma/prisma.service';
import { ConsentimientoIdentidadInterceptor } from './consentimiento-identidad.interceptor';
import type { UsuarioSesion } from './decoradores';
import { MAX_FOTO_IDENTIDAD, prepararFotos } from './fotos-identidad';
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
  const perfil = new PerfilService({
    consentimientoBiometrico: { findUnique },
    envioIdentidad: { createMany },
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

  it('evita reemplazar un envío existente', async () => {
    findUnique.mockResolvedValue({ aceptadoEn: new Date(), envio: { estado: 'PENDIENTE' } });
    await expect(interceptor.intercept(contexto, siguiente)).rejects.toThrow(ConflictException);
    expect(siguiente.handle).not.toHaveBeenCalled();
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
    findUnique.mockResolvedValue({ aceptadoEn: new Date(), envio });
    createMany.mockResolvedValue({ count: 1 });
    const fotos = { anverso: [foto], reverso: [foto], selfie: [foto] };
    const respuesta = await perfil.enviarIdentidad(trabajador, fotos);
    expect(createMany).toHaveBeenCalledWith({
      data: [
        {
          empresaId: trabajador.empresaId,
          usuarioId: trabajador.id,
          version: respuesta.version,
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
