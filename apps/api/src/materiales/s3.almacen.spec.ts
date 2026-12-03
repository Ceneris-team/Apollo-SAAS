import { ServiceUnavailableException } from '@nestjs/common';
import { S3Almacen } from './s3.almacen';
import { S3Client } from '@aws-sdk/client-s3';

describe('Configuración de materiales', () => {
  it('firma el checksum en la cabecera que envía el navegador', async () => {
    const valores = {
      S3_MATERIALES_BUCKET: 'bucket-prueba',
      AWS_REGION: 'us-east-1',
      AWS_ACCESS_KEY_ID: 'TEST',
      AWS_SECRET_ACCESS_KEY: 'TEST',
    };
    const anteriores = Object.fromEntries(Object.keys(valores).map((k) => [k, process.env[k]]));
    const cliente = new S3Client({
      region: 'us-east-1',
      credentials: { accessKeyId: 'TEST', secretAccessKey: 'TEST' },
      requestChecksumCalculation: 'WHEN_REQUIRED',
    });
    try {
      Object.assign(process.env, valores);
      const almacen = new S3Almacen();
      Object.assign(almacen, { client: cliente });
      const url = new URL(
        await almacen.firmar('empresas/prueba', 'upload', 1, Buffer.alloc(32).toString('base64')),
      );
      expect(url.searchParams.get('X-Amz-SignedHeaders')).toContain('x-amz-checksum-sha256');
      expect(url.searchParams.has('x-amz-checksum-sha256')).toBe(false);
    } finally {
      cliente.destroy();
      for (const [k, v] of Object.entries(anteriores)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });
  it('identifica la falta de configuración para evitar reintentos de conexión', async () => {
    const bucket = process.env.S3_MATERIALES_BUCKET;
    delete process.env.S3_MATERIALES_BUCKET;
    try {
      await expect(new S3Almacen().iniciar('prueba')).rejects.toMatchObject({
        response: {
          code: 'ALMACEN_NO_CONFIGURADO',
          message: expect.stringContaining('no está configurada'),
        },
      });
      await expect(new S3Almacen().iniciar('prueba')).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
    } finally {
      if (bucket === undefined) delete process.env.S3_MATERIALES_BUCKET;
      else process.env.S3_MATERIALES_BUCKET = bucket;
    }
  });
});
