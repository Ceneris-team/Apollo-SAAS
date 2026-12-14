import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import {
  S3Client,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  ListPartsCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
  HeadObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createReadStream, createWriteStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { AlmacenMaterial, Parte } from './almacen';
import { tiempoTransferenciaMs } from './politica';

@Injectable()
export class S3Almacen extends AlmacenMaterial {
  private client?: S3Client;
  private config() {
    const Bucket = process.env.S3_MATERIALES_BUCKET;
    const region = process.env.AWS_REGION;
    if (!Bucket || !region)
      throw new ServiceUnavailableException({
        code: 'ALMACEN_NO_CONFIGURADO',
        message: 'La carga de materiales aún no está configurada. Contacta al administrador.',
      });
    this.client ??= new S3Client({
      region,
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
    return { Bucket, client: this.client };
  }
  async iniciar(Key: string) {
    const { Bucket, client } = this.config();
    const r = await client.send(
      new CreateMultipartUploadCommand({
        Bucket,
        Key,
        ContentType: 'application/octet-stream',
        ChecksumAlgorithm: 'SHA256',
        ServerSideEncryption: 'AES256',
      }),
    );
    if (!r.UploadId) throw new Error('S3 no devolvió el identificador de carga');
    return r.UploadId;
  }
  async firmar(Key: string, UploadId: string, PartNumber: number, ChecksumSHA256: string) {
    const { Bucket, client } = this.config();
    return getSignedUrl(
      client,
      new UploadPartCommand({
        Bucket,
        Key,
        UploadId,
        PartNumber,
        ChecksumSHA256,
      }),
      {
        expiresIn: 300,
        // El navegador envía el checksum como cabecera: firmarlo allí y no duplicarlo en la URL.
        unhoistableHeaders: new Set(['x-amz-checksum-sha256']),
      },
    );
  }
  async partes(Key: string, UploadId: string): Promise<Parte[]> {
    const { Bucket, client } = this.config();
    // 1 GB / 16 MiB = como máximo 60 partes, por debajo de la página de 1000.
    const r = await client.send(new ListPartsCommand({ Bucket, Key, UploadId }));
    return (r.Parts ?? [])
      .map((p) => ({
        numero: p.PartNumber!,
        bytes: p.Size!,
        etag: p.ETag!,
        checksum: p.ChecksumSHA256,
      }))
      .sort((a, b) => a.numero - b.numero);
  }
  async completar(Key: string, UploadId: string, partes: Parte[]) {
    const { Bucket, client } = this.config();
    await client.send(
      new CompleteMultipartUploadCommand({
        Bucket,
        Key,
        UploadId,
        MultipartUpload: {
          Parts: partes.map((p) => ({
            PartNumber: p.numero,
            ETag: p.etag,
            ChecksumSHA256: p.checksum,
          })),
        },
      }),
    );
  }
  async existe(Key: string, bucket?: string) {
    const { Bucket: bucketConfigurado, client } = this.config();
    const Bucket = bucket ?? bucketConfigurado;
    try {
      return (await client.send(new HeadObjectCommand({ Bucket, Key }))).ContentLength ?? null;
    } catch (e) {
      if ((e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404)
        return null;
      throw e;
    }
  }
  async cancelar(Key: string, UploadId: string) {
    const { Bucket, client } = this.config();
    try {
      await client.send(new AbortMultipartUploadCommand({ Bucket, Key, UploadId }));
    } catch (e) {
      if ((e as { name?: string }).name !== 'NoSuchUpload') throw e;
    }
  }
  async descargar(Key: string, destino: string, limite: number) {
    const { Bucket, client } = this.config();
    const plazo = tiempoTransferenciaMs(limite);
    const r = await client.send(new GetObjectCommand({ Bucket, Key }), {
      abortSignal: AbortSignal.timeout(plazo),
    });
    if (!r.Body || (r.ContentLength ?? Infinity) > limite)
      throw new Error('Tamaño del objeto inválido');
    let recibidos = 0;
    const acotar = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        recibidos += chunk.length;
        callback(
          recibidos > limite ? new Error('El archivo excede el tamaño esperado') : null,
          chunk,
        );
      },
    });
    await pipeline(r.Body as Readable, acotar, createWriteStream(destino), {
      signal: AbortSignal.timeout(plazo),
    });
    if (recibidos !== limite) throw new Error('Descarga incompleta');
  }
  async subir(Key: string, ruta: string, ContentType: string, CacheControl: string) {
    const { Bucket, client } = this.config();
    const { size } = await stat(ruta);
    await client.send(
      new PutObjectCommand({
        Bucket,
        Key,
        Body: createReadStream(ruta),
        ContentLength: size,
        ContentType,
        CacheControl,
        ServerSideEncryption: 'AES256',
      }),
    );
  }
  async firmarLectura(Key: string, firmadoEn: Date, segundos: number) {
    const { Bucket, client } = this.config();
    return getSignedUrl(client, new GetObjectCommand({ Bucket, Key }), {
      expiresIn: segundos,
      signingDate: firmadoEn,
    });
  }
}
