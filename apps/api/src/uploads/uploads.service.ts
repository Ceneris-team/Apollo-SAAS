import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  ListPartsCommand,
  S3Client,
  UploadPartCommand,
  type CompletedPart,
  type Part,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'node:crypto';
import { EstadoSubidaS3 } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import type { UsuarioSesion } from '../auth/decoradores';
import { IniciarSubidaDto } from './dto/iniciar-subida.dto';
import {
  MAX_UPLOAD_BYTES,
  S3_CLIENT,
  S3_MAX_PARTS,
  S3_PART_SIZE_BYTES,
  S3_PRESIGNED_URL_TTL_SECONDS,
  S3_UPLOAD_LIFETIME_MS,
} from './uploads.constants';

const logger = new Logger('UploadsService');

@Injectable()
export class UploadsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(S3_CLIENT) private readonly s3: S3Client,
  ) {}

  async iniciar(usuario: UsuarioSesion, dto: IniciarSubidaDto) {
    const empresaId = this.empresaId(usuario);
    this.assertConfigured();
    const cantidadPartes = Math.ceil(dto.tamanoBytes / S3_PART_SIZE_BYTES);
    if (cantidadPartes > S3_MAX_PARTS || dto.tamanoBytes > MAX_UPLOAD_BYTES) {
      throw new BadRequestException('El archivo supera el tamaño máximo permitido.');
    }

    const id = randomUUID();
    const claveObjeto = `empresas/${empresaId}/archivos/${id}`;
    const bucket = this.bucket();
    const creada = new Date();
    const expiraEn = new Date(creada.getTime() + S3_UPLOAD_LIFETIME_MS);
    const result = await this.s3.send(
      new CreateMultipartUploadCommand({
        Bucket: bucket,
        Key: claveObjeto,
        ContentType: dto.tipoContenido,
      }),
    );
    if (!result.UploadId) {
      throw new ServiceUnavailableException(
        'S3 no devolvió un identificador para la carga multipart.',
      );
    }

    try {
      const subida = await this.prisma.subidaS3.create({
        data: {
          id,
          usuarioId: usuario.id,
          empresaId,
          claveObjeto,
          uploadId: result.UploadId,
          nombreArchivo: dto.nombreArchivo,
          tipoContenido: dto.tipoContenido,
          tamanoBytes: BigInt(dto.tamanoBytes),
          tamanoParte: S3_PART_SIZE_BYTES,
          expiraEn,
        },
      });
      return this.resumen(subida);
    } catch (error) {
      try {
        await this.s3.send(
          new AbortMultipartUploadCommand({
            Bucket: bucket,
            Key: claveObjeto,
            UploadId: result.UploadId,
          }),
        );
      } catch (cleanupError) {
        logger.error(
          `No se pudo cancelar la carga S3 ${id} tras fallar su registro.`,
          cleanupError instanceof Error ? cleanupError.stack : undefined,
        );
      }
      throw error;
    }
  }

  async obtener(usuario: UsuarioSesion, id: string) {
    const subida = await this.buscarPropia(usuario, id);
    if (subida.estado !== EstadoSubidaS3.INICIADA) {
      return { ...this.resumen(subida), partes: [] };
    }
    this.assertNoExpirada(subida.expiraEn);
    const partes = await this.listarPartes(subida.claveObjeto, subida.uploadId);
    return {
      ...this.resumen(subida),
      partes: partes.map((parte) => {
        if (parte.PartNumber === undefined || parte.Size === undefined) {
          throw new ServiceUnavailableException('S3 devolvió una parte sin número o tamaño.');
        }
        return { numero: parte.PartNumber, tamanoBytes: parte.Size };
      }),
    };
  }

  async firmarParte(usuario: UsuarioSesion, id: string, numero: number) {
    const subida = await this.buscarPropia(usuario, id);
    this.assertIniciada(subida);
    this.assertNoExpirada(subida.expiraEn);
    const cantidadPartes = this.cantidadPartes(subida);
    if (!Number.isInteger(numero) || numero < 1 || numero > cantidadPartes) {
      throw new BadRequestException('El número de parte no pertenece a esta carga.');
    }

    const url = await getSignedUrl(
      this.s3,
      new UploadPartCommand({
        Bucket: this.bucket(),
        Key: subida.claveObjeto,
        UploadId: subida.uploadId,
        PartNumber: numero,
      }),
      { expiresIn: S3_PRESIGNED_URL_TTL_SECONDS },
    );
    return {
      url,
      expiraEn: new Date(Date.now() + S3_PRESIGNED_URL_TTL_SECONDS * 1000).toISOString(),
    };
  }

  async completar(usuario: UsuarioSesion, id: string) {
    const subida = await this.buscarPropia(usuario, id);
    if (subida.estado === EstadoSubidaS3.COMPLETADA) {
      return this.resumen(subida);
    }
    this.assertIniciada(subida);
    this.assertNoExpirada(subida.expiraEn);

    const partes = await this.listarPartes(subida.claveObjeto, subida.uploadId);
    const cantidadEsperada = this.cantidadPartes(subida);
    if (partes.length !== cantidadEsperada) {
      throw new BadRequestException('Aún faltan partes por subir.');
    }
    const completadas: CompletedPart[] = partes.map((parte, indice) => {
      const numeroEsperado = indice + 1;
      const tamanoEsperado = Math.min(
        subida.tamanoParte,
        Number(subida.tamanoBytes) - (numeroEsperado - 1) * subida.tamanoParte,
      );
      if (parte.PartNumber !== numeroEsperado || parte.Size !== tamanoEsperado || !parte.ETag) {
        throw new BadRequestException(
          'Las partes de la carga no coinciden con el archivo original.',
        );
      }
      return { PartNumber: numeroEsperado, ETag: parte.ETag };
    });

    await this.s3.send(
      new CompleteMultipartUploadCommand({
        Bucket: this.bucket(),
        Key: subida.claveObjeto,
        UploadId: subida.uploadId,
        MultipartUpload: { Parts: completadas },
      }),
    );
    const completada = await this.prisma.subidaS3.update({
      where: { id: subida.id },
      data: {
        estado: EstadoSubidaS3.COMPLETADA,
        completadaEn: new Date(),
      },
    });
    return this.resumen(completada);
  }

  async cancelar(usuario: UsuarioSesion, id: string) {
    const subida = await this.buscarPropia(usuario, id);
    if (subida.estado === EstadoSubidaS3.ABORTADA) {
      return this.resumen(subida);
    }
    if (subida.estado === EstadoSubidaS3.COMPLETADA) {
      throw new ConflictException('No se puede cancelar una carga completada.');
    }
    await this.s3.send(
      new AbortMultipartUploadCommand({
        Bucket: this.bucket(),
        Key: subida.claveObjeto,
        UploadId: subida.uploadId,
      }),
    );
    const cancelada = await this.prisma.subidaS3.update({
      where: { id: subida.id },
      data: { estado: EstadoSubidaS3.ABORTADA },
    });
    return this.resumen(cancelada);
  }

  private async listarPartes(claveObjeto: string, uploadId: string) {
    const partes: Part[] = [];
    let marcador: string | undefined;
    let paginaFinalizada = false;
    while (!paginaFinalizada) {
      const resultado = await this.s3.send(
        new ListPartsCommand({
          Bucket: this.bucket(),
          Key: claveObjeto,
          UploadId: uploadId,
          PartNumberMarker: marcador,
        }),
      );
      partes.push(...(resultado.Parts ?? []));
      if (!resultado.IsTruncated) {
        paginaFinalizada = true;
      } else if (resultado.NextPartNumberMarker === undefined) {
        throw new ServiceUnavailableException(
          'S3 no devolvió el marcador para continuar leyendo las partes.',
        );
      } else {
        marcador = resultado.NextPartNumberMarker;
      }
    }
    return partes.sort((a, b) => (a.PartNumber ?? 0) - (b.PartNumber ?? 0));
  }

  private async buscarPropia(usuario: UsuarioSesion, id: string) {
    const empresaId = this.empresaId(usuario);
    const subida = await this.prisma.subidaS3.findFirst({
      where: { id, usuarioId: usuario.id, empresaId },
    });
    if (!subida) throw new NotFoundException('La carga no existe.');
    return subida;
  }

  private resumen(subida: {
    id: string;
    nombreArchivo: string;
    tipoContenido: string;
    tamanoBytes: bigint;
    tamanoParte: number;
    estado: EstadoSubidaS3;
    expiraEn: Date;
    completadaEn: Date | null;
  }) {
    return {
      id: subida.id,
      nombreArchivo: subida.nombreArchivo,
      tipoContenido: subida.tipoContenido,
      tamanoBytes: Number(subida.tamanoBytes),
      tamanoParte: subida.tamanoParte,
      cantidadPartes: Math.ceil(Number(subida.tamanoBytes) / subida.tamanoParte),
      estado: subida.estado,
      expiraEn: subida.expiraEn.toISOString(),
      completadaEn: subida.completadaEn?.toISOString() ?? null,
    };
  }

  private cantidadPartes(subida: { tamanoBytes: bigint; tamanoParte: number }) {
    return Math.ceil(Number(subida.tamanoBytes) / subida.tamanoParte);
  }

  private empresaId(usuario: UsuarioSesion) {
    if (!usuario.empresaId) {
      throw new ForbiddenException('La carga requiere una sesión de empresa.');
    }
    return usuario.empresaId;
  }

  private assertConfigured() {
    const bucket = process.env.S3_BUCKET?.trim();
    const region = (process.env.AWS_REGION || process.env.S3_REGION)?.trim();
    if (!bucket || !region) {
      throw new ServiceUnavailableException('La carga de archivos no está configurada en S3.');
    }
  }

  private bucket() {
    this.assertConfigured();
    const bucket = process.env.S3_BUCKET?.trim();
    if (!bucket) {
      throw new ServiceUnavailableException('La carga de archivos no está configurada en S3.');
    }
    return bucket;
  }

  private assertIniciada(subida: { estado: EstadoSubidaS3 }) {
    if (subida.estado !== EstadoSubidaS3.INICIADA) {
      throw new ConflictException('La carga ya no está activa.');
    }
  }

  private assertNoExpirada(expiraEn: Date) {
    if (expiraEn <= new Date()) {
      throw new GoneException('La carga expiró. Inicia una nueva carga con el mismo archivo.');
    }
  }
}
