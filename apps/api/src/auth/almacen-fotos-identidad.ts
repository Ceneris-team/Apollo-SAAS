import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { FOTOS_IDENTIDAD, type prepararFotos } from './fotos-identidad';

export type FotosPreparadas = Awaited<ReturnType<typeof prepararFotos>>;
type CampoFoto = keyof FotosPreparadas;
type Titular = { empresaId: string; usuarioId: string };

@Injectable()
export class AlmacenFotosIdentidad {
  private client?: S3Client;

  get bucket() {
    return process.env.S3_IDENTIDAD_BUCKET?.trim();
  }

  requerirBucket() {
    const bucket = this.bucket;
    if (!bucket) {
      throw new ServiceUnavailableException('El almacenamiento de identidad no está disponible.');
    }
    return bucket;
  }

  private config() {
    const Bucket = this.requerirBucket();
    this.client ??= new S3Client({ region: process.env.S3_REGION || process.env.AWS_REGION });
    return { Bucket, client: this.client };
  }

  get usaS3() {
    return process.env.NODE_ENV === 'production' || Boolean(this.bucket);
  }

  private clave({ empresaId, usuarioId }: Titular, objetoId: string, campo: CampoFoto) {
    return `empresas/${empresaId}/identidad/${usuarioId}/${objetoId}/${campo}.jpg`;
  }

  async guardar(titular: Titular, objetoId: string, fotos: FotosPreparadas) {
    const { Bucket, client } = this.config();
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
          { abortSignal: AbortSignal.timeout(30_000) },
        );
      }
    } catch {
      throw new ServiceUnavailableException('No se pudieron guardar las fotos de identidad.');
    }
    return { objetoId, anverso: null, reverso: null, selfie: null };
  }

  async verificarCopia(titular: Titular, objetoId: string, fotos: FotosPreparadas) {
    for (const campo of FOTOS_IDENTIDAD) {
      const copia = await this.leer(titular, objetoId, campo);
      if (copia.cifrado !== 'AES256' || !Buffer.from(copia.bytes).equals(fotos[campo])) {
        throw new ServiceUnavailableException(
          'No se pudo verificar la copia cifrada de identidad.',
        );
      }
    }
  }

  async obtener(titular: Titular, objetoId: string, campo: CampoFoto) {
    return (await this.leer(titular, objetoId, campo)).bytes;
  }

  private async leer(titular: Titular, objetoId: string, campo: CampoFoto) {
    const { Bucket, client } = this.config();
    try {
      const { Body, ServerSideEncryption } = await client.send(
        new GetObjectCommand({ Bucket, Key: this.clave(titular, objetoId, campo) }),
        { abortSignal: AbortSignal.timeout(30_000) },
      );
      if (!Body) throw new Error('El objeto carece de contenido.');
      return { bytes: await Body.transformToByteArray(), cifrado: ServerSideEncryption };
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
            { abortSignal: AbortSignal.timeout(15_000) },
          ),
        ),
      );
      return resultados.every((resultado) => resultado.status === 'fulfilled');
    } catch {
      // Un fallo al limpiar no debe impedir consultar el envío vigente.
    }
    return false;
  }
}
