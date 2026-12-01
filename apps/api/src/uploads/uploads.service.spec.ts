import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CompleteMultipartUploadCommand, ListPartsCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { EstadoSubidaS3 } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { UsuarioSesion } from '../auth/decoradores';
import { S3_PRESIGNED_URL_TTL_SECONDS } from './uploads.constants';
import { UploadsService } from './uploads.service';

jest.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: jest.fn(),
}));

const USUARIO_ID = '69af8e4b-ed35-4f44-8711-7723767a0e95';
const EMPRESA_ID = '51e842e7-778f-48fd-9386-c284fe719212';
const SUBIDA_ID = '1ca56088-b0dd-45b0-a657-504306f63778';
const usuario: UsuarioSesion = {
  id: USUARIO_ID,
  email: null,
  usuario: 'ana.demo',
  rol: 'ADMINISTRADOR_EMPRESA',
  empresaId: EMPRESA_ID,
};

function crearRegistro(overrides: Record<string, unknown> = {}) {
  return {
    id: SUBIDA_ID,
    usuarioId: USUARIO_ID,
    empresaId: EMPRESA_ID,
    claveObjeto: `empresas/${EMPRESA_ID}/archivos/${SUBIDA_ID}`,
    uploadId: 's3-upload-id',
    nombreArchivo: 'curso.mp4',
    tipoContenido: 'video/mp4',
    tamanoBytes: 1024n,
    tamanoParte: 64 * 1024 * 1024,
    estado: EstadoSubidaS3.INICIADA,
    expiraEn: new Date(Date.now() + 60_000),
    creadaEn: new Date(),
    completadaEn: null,
    ...overrides,
  };
}

function crearServicio(registro = crearRegistro()) {
  const findFirst = jest.fn().mockResolvedValue(registro);
  const update = jest
    .fn()
    .mockImplementation((args: { data: Record<string, unknown> }) =>
      Promise.resolve({ ...registro, ...args.data }),
    );
  const prisma = {
    subidaS3: { findFirst, update },
  } as unknown as PrismaService;
  const send = jest.fn<Promise<unknown>, [unknown]>();
  const s3 = { send } as unknown as S3Client;
  return { servicio: new UploadsService(prisma, s3), findFirst, update, send };
}

describe('UploadsService', () => {
  const bucketOriginal = process.env.S3_BUCKET;
  const regionOriginal = process.env.S3_REGION;

  beforeEach(() => {
    process.env.S3_BUCKET = 'apollo-test';
    process.env.S3_REGION = 'us-east-1';
    jest.mocked(getSignedUrl).mockReset();
  });

  afterAll(() => {
    if (bucketOriginal === undefined) delete process.env.S3_BUCKET;
    else process.env.S3_BUCKET = bucketOriginal;
    if (regionOriginal === undefined) delete process.env.S3_REGION;
    else process.env.S3_REGION = regionOriginal;
  });

  it('solo permite consultar una carga perteneciente a la sesión', async () => {
    const { servicio, findFirst, send } = crearServicio();
    findFirst.mockResolvedValue(null);

    await expect(servicio.obtener(usuario, SUBIDA_ID)).rejects.toThrow(NotFoundException);
    expect(send).not.toHaveBeenCalled();
  });

  it('firma cada parte con una URL de corta duración', async () => {
    const { servicio } = crearServicio();
    jest.mocked(getSignedUrl).mockResolvedValue('https://s3.test/parte');

    const resultado = await servicio.firmarParte(usuario, SUBIDA_ID, 1);
    expect(resultado.url).toBe('https://s3.test/parte');
    expect(Number.isNaN(Date.parse(resultado.expiraEn))).toBe(false);
    expect(getSignedUrl).toHaveBeenCalledWith(expect.anything(), expect.anything(), {
      expiresIn: S3_PRESIGNED_URL_TTL_SECONDS,
    });
  });

  it('no completa mientras falten partes', async () => {
    const registro = crearRegistro({
      tamanoBytes: BigInt(64 * 1024 * 1024 + 1),
    });
    const { servicio, send } = crearServicio(registro);
    send.mockResolvedValueOnce({
      Parts: [{ PartNumber: 1, Size: 64 * 1024 * 1024, ETag: '"parte-1"' }],
      IsTruncated: false,
    });

    await expect(servicio.completar(usuario, SUBIDA_ID)).rejects.toThrow(BadRequestException);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]?.[0]).toBeInstanceOf(ListPartsCommand);
  });

  it('finaliza usando las partes verificadas directamente desde S3', async () => {
    const registro = crearRegistro({ tamanoBytes: 1024n });
    const { servicio, send, update } = crearServicio(registro);
    send
      .mockResolvedValueOnce({
        Parts: [{ PartNumber: 1, Size: 1024, ETag: '"parte-1"' }],
        IsTruncated: false,
      })
      .mockResolvedValueOnce({});

    await expect(servicio.completar(usuario, SUBIDA_ID)).resolves.toMatchObject({
      id: SUBIDA_ID,
      estado: EstadoSubidaS3.COMPLETADA,
    });
    expect(send.mock.calls[1]?.[0]).toBeInstanceOf(CompleteMultipartUploadCommand);
    expect(update).toHaveBeenCalledTimes(1);
  });
});
