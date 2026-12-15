import { Injectable } from '@nestjs/common';
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { createHash } from 'node:crypto';

/**
 * HU-57 (APO-261): dónde se guardan los PDF de los certificados. El objeto
 * se escribe una sola vez: si ya existe, no se reemplaza (CA2).
 */
export abstract class AlmacenCertificados {
  /** true si puede guardar (hay bucket configurado). */
  abstract disponible(): boolean;
  /**
   * Guarda el PDF sin sobrescribir y devuelve el hash de lo que quedó guardado.
   * Si la clave ya existe (un reintento tras un corte entre la subida y el
   * registro en la BD), se conserva ese objeto y se devuelve su hash.
   */
  abstract guardar(clave: string, pdf: Uint8Array, sha256: string): Promise<string>;
  abstract leer(clave: string): Promise<Buffer>;
}

export const MAX_PDF_BYTES = 10 * 1024 * 1024;

export function hashPdf(pdf: Uint8Array) {
  return createHash('sha256').update(pdf).digest('hex');
}

/** empresas/<empresa>/certificados/<código>.pdf, junto a los materiales de la empresa (bucket privado). */
export function clavePdf(empresaId: string, codigo: string) {
  return `empresas/${empresaId}/certificados/${codigo}.pdf`;
}

@Injectable()
export class S3AlmacenCertificados extends AlmacenCertificados {
  private client?: S3Client;

  private config() {
    const Bucket = process.env.S3_MATERIALES_BUCKET;
    const region = process.env.AWS_REGION ?? process.env.S3_REGION;
    if (!Bucket || !region)
      throw new Error('El almacenamiento de certificados no está configurado.');
    this.client ??= new S3Client({
      region,
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
    return { Bucket, client: this.client };
  }

  disponible() {
    return (
      !!process.env.S3_MATERIALES_BUCKET && !!(process.env.AWS_REGION ?? process.env.S3_REGION)
    );
  }

  async guardar(Key: string, pdf: Uint8Array, sha256: string) {
    const { Bucket, client } = this.config();
    try {
      await client.send(
        new PutObjectCommand({
          Bucket,
          Key,
          Body: pdf,
          ContentLength: pdf.byteLength,
          ContentType: 'application/pdf',
          CacheControl: 'private, max-age=31536000, immutable',
          ServerSideEncryption: 'AES256',
          // Escritura condicional de S3: falla con 412 si el objeto ya existe.
          IfNoneMatch: '*',
          Metadata: { sha256 },
        }),
      );
      return sha256;
    } catch (error) {
      const yaExiste =
        error instanceof S3ServiceException &&
        (error.$metadata.httpStatusCode === 412 || error.name === 'PreconditionFailed');
      if (!yaExiste) throw error;
      return hashPdf(await this.leer(Key));
    }
  }

  async leer(Key: string) {
    const { Bucket, client } = this.config();
    const respuesta = await client.send(new GetObjectCommand({ Bucket, Key }));
    if ((respuesta.ContentLength ?? 0) > MAX_PDF_BYTES)
      throw new Error('El PDF es demasiado grande.');
    return Buffer.from(await respuesta.Body!.transformToByteArray());
  }
}
