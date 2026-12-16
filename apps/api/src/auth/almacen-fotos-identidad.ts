import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { FOTOS_IDENTIDAD, type prepararFotos } from './fotos-identidad';

type FotosPreparadas = Awaited<ReturnType<typeof prepararFotos>>;
type CampoFoto = keyof FotosPreparadas;
type Titular = { empresaId: string; usuarioId: string };

@Injectable()
export class AlmacenFotosIdentidad {
  private readonly logger = new Logger(AlmacenFotosIdentidad.name);
  private client?: S3Client;

  private config() {
    const bucket = process.env.S3_IDENTIDAD_BUCKET?.trim();
    if (!bucket) {
      throw new ServiceUnavailableException('El almacenamiento de identidad no está disponible.');
    }
    this.client ??= new S3Client({ region: process.env.S3_REGION || process.env.AWS_REGION });
    return { Bucket: bucket, client: this.client };
  }

  get usaS3() {
    return (
      process.env.NODE_ENV === 'production' || Boolean(process.env.S3_IDENTIDAD_BUCKET?.trim())
    );
  }

  private clave({ empresaId, usuarioId }: Titular, objetoId: string, campo: CampoFoto) {
    return `empresas/${empresaId}/identidad/${usuarioId}/${objetoId}/${campo}.jpg`;
  }

  async guardar(titular: Titular, fotos: FotosPreparadas) {
    const { Bucket, client } = this.config();
    const objetoId = randomUUID();
    try {
      for (const campo of FOTOS_IDENTIDAD) {
        await client.send(
          new PutObjectCommand({
            Bucket,
            Key: this.clave(titular, objetoId, campo),
            Body: fotos[campo],
            ContentType: 'image/jpeg',
            CacheControl: 'private, no-store',
            ServerSideEncryption: 'AES256',
          }),
        );
      }
    } catch {
      await this.descartar(titular, objetoId);
      throw new ServiceUnavailableException('No se pudieron guardar las fotos de identidad.');
    }
    return { objetoId, anverso: null, reverso: null, selfie: null };
  }

  async obtener(titular: Titular, objetoId: string, campo: CampoFoto) {
    const { Bucket, client } = this.config();
    try {
      const { Body } = await client.send(
        new GetObjectCommand({ Bucket, Key: this.clave(titular, objetoId, campo) }),
      );
      if (!Body) throw new Error('El objeto carece de contenido.');
      return await Body.transformToByteArray();
    } catch {
      throw new ServiceUnavailableException('No se pudo cargar la foto de identidad.');
    }
  }

  async descartar(titular: Titular, objetoId: string) {
    try {
      const { Bucket, client } = this.config();
      const resultados = await Promise.allSettled(
        FOTOS_IDENTIDAD.map((campo) =>
          client.send(
            new DeleteObjectCommand({ Bucket, Key: this.clave(titular, objetoId, campo) }),
          ),
        ),
      );
      if (resultados.every((resultado) => resultado.status === 'fulfilled')) return;
    } catch {
      // Un fallo al limpiar no debe impedir consultar el envío vigente.
    }
    this.logger.warn('No se pudo completar la limpieza de un envío de identidad.');
  }
}
