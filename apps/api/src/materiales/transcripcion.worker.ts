import {
  GetTranscriptionJobCommand,
  StartTranscriptionJobCommand,
  TranscribeClient,
  type TranscriptionJob,
} from '@aws-sdk/client-transcribe';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { esFalloInesperado, reportarError } from '../observabilidad/reportar';
import { motivoSeguro } from './errores';
import { MAX_CARACTERES_TRANSCRIPCION, MAX_SEGMENTOS_TRANSCRIPCION } from './transcripcion.dto';
import type { Prisma } from '../generated/prisma/client';

const LEASE_MS = 60_000;
const REINTENTO_MS = 30_000;
const MAX_INTENTOS = 3;
const MAX_PROCESAMIENTO_MS = 30 * 60_000;
const MAX_BYTES_TRANSCRIPCION = 5_000_000;
const MAX_CARACTERES_SEGMENTO = 2_000;
const PAUSA_FRASE_SEGUNDOS = 1.5;

interface ElementoTranscripcion {
  type?: string;
  start_time?: string;
  end_time?: string;
  alternatives?: Array<{ content?: string }>;
}

interface ArchivoTranscripcion {
  results?: { items?: ElementoTranscripcion[] };
}

export interface SegmentoTranscripcion {
  inicioSeg: number;
  finSeg: number;
  texto: string;
}

function redondearTiempo(segundos: number) {
  return Math.round(segundos * 1000) / 1000;
}

/** Agrupa las palabras y marcas de puntuación de Transcribe en frases temporizadas. */
export function segmentosDeTranscripcion(
  archivo: unknown,
  duracionSegundos: number,
): SegmentoTranscripcion[] {
  if (
    !archivo ||
    typeof archivo !== 'object' ||
    !Number.isFinite(duracionSegundos) ||
    duracionSegundos <= 0
  ) {
    throw new Error('Amazon Transcribe devolvió un resultado inválido.');
  }
  const items = (archivo as ArchivoTranscripcion).results?.items;
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('El video no contiene palabras reconocibles para transcribir.');
  }

  const segmentos: SegmentoTranscripcion[] = [];
  let texto = '';
  let inicio = 0;
  let fin = 0;
  let caracteres = 0;
  let inicioAnterior = -1;

  const cerrarFrase = () => {
    const limpio = texto.trim();
    if (limpio) {
      segmentos.push({
        inicioSeg: redondearTiempo(inicio),
        finSeg: redondearTiempo(fin),
        texto: limpio,
      });
    }
    texto = '';
    inicio = 0;
    fin = 0;
  };

  for (const item of items) {
    const contenido = item.alternatives?.[0]?.content?.trim();
    if (!contenido) continue;

    if (item.type === 'punctuation') {
      if (texto) {
        texto += contenido;
        caracteres += contenido.length;
      }
      if (caracteres > MAX_CARACTERES_TRANSCRIPCION) {
        throw new Error('La transcripción supera el tamaño máximo permitido.');
      }
      if (/[.!?]$/.test(contenido)) cerrarFrase();
      continue;
    }
    if (item.type !== 'pronunciation') continue;

    const inicioPalabra = Number(item.start_time);
    const finPalabra = Number(item.end_time);
    if (
      !Number.isFinite(inicioPalabra) ||
      !Number.isFinite(finPalabra) ||
      inicioPalabra < 0 ||
      finPalabra <= inicioPalabra ||
      inicioPalabra < inicioAnterior ||
      inicioPalabra >= duracionSegundos
    ) {
      throw new Error('Amazon Transcribe devolvió marcas de tiempo inválidas.');
    }
    if (finPalabra > duracionSegundos + 1) {
      throw new Error('Amazon Transcribe devolvió marcas de tiempo fuera del video.');
    }
    const finValido = Math.min(finPalabra, duracionSegundos);
    if (finValido <= inicioPalabra) continue;

    const excedePausa = texto && inicioPalabra - fin > PAUSA_FRASE_SEGUNDOS;
    const excedeLongitud = texto.length + contenido.length + 1 > MAX_CARACTERES_SEGMENTO;
    if (excedePausa || excedeLongitud) cerrarFrase();

    if (!texto) inicio = inicioPalabra;
    caracteres += contenido.length + (texto ? 1 : 0);
    texto += `${texto ? ' ' : ''}${contenido}`;
    fin = finValido;
    inicioAnterior = inicioPalabra;
    if (caracteres > MAX_CARACTERES_TRANSCRIPCION) {
      throw new Error('La transcripción supera el tamaño máximo permitido.');
    }
  }
  cerrarFrase();

  if (!segmentos.length || segmentos.length > MAX_SEGMENTOS_TRANSCRIPCION) {
    throw new Error('Amazon Transcribe devolvió una cantidad inválida de frases.');
  }
  return segmentos;
}

function esNoEncontrado(error: unknown) {
  return (
    (error as { name?: string })?.name === 'NotFoundException' ||
    (error as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode === 404
  );
}

function esConflicto(error: unknown) {
  return (error as { name?: string })?.name === 'ConflictException';
}

class FalloConsultaTranscripcion extends Error {
  constructor(
    message: string,
    readonly jobName: string | null,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

@Injectable()
export class TranscripcionWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private ocupado = false;
  private transcribe?: TranscribeClient;
  private s3?: S3Client;
  private readonly logger = new Logger(TranscripcionWorker.name);

  constructor(private readonly db: PrismaService) {}

  onModuleInit() {
    if (
      process.env.TRANSCRIBE_WORKER !== 'true' ||
      !process.env.S3_MATERIALES_BUCKET ||
      !process.env.S3_VIDEO_OUTPUT_BUCKET ||
      !process.env.TRANSCRIBE_DATA_ACCESS_ROLE_ARN ||
      !(process.env.AWS_REGION || process.env.S3_REGION)
    )
      return;
    this.timer = setInterval(() => {
      void this.tick().catch(() =>
        this.logger.error('No se pudo consultar la cola de transcripciones.'),
      );
    }, 5000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.transcribe?.destroy();
    this.s3?.destroy();
  }

  private plataforma<T>(accion: () => Promise<T>) {
    return this.db.withTenantContext(null, true, accion);
  }

  private clientes() {
    const region = process.env.AWS_REGION || process.env.S3_REGION;
    if (!region) throw new Error('Falta configurar la región de Amazon Transcribe.');
    this.transcribe ??= new TranscribeClient({ region });
    this.s3 ??= new S3Client({ region });
    return { transcribe: this.transcribe, s3: this.s3 };
  }

  async tick() {
    if (this.ocupado) return;
    this.ocupado = true;
    try {
      const libre = {
        OR: [{ transcripcionLeaseHasta: null }, { transcripcionLeaseHasta: { lt: new Date() } }],
      };
      const material = await this.plataforma(() =>
        this.db.materialCapacitacion.findFirst({
          where: {
            estado: 'LISTO',
            transcripcionEstado: { in: ['PENDIENTE', 'PROCESANDO'] },
            AND: [
              libre,
              {
                OR: [
                  { extension: 'mp4' },
                  {
                    extension: 'mov',
                    videoEstado: 'LISTO',
                    transcripcionAudioKey: { not: null },
                  },
                ],
              },
            ],
          },
          orderBy: { actualizadoEn: 'asc' },
        }),
      );
      if (!material) return;

      const token = randomUUID();
      const claim = await this.plataforma(() =>
        this.db.materialCapacitacion.updateMany({
          where: {
            id: material.id,
            transcripcionEstado: material.transcripcionEstado,
            OR: [
              { transcripcionLeaseHasta: null },
              { transcripcionLeaseHasta: { lt: new Date() } },
            ],
          },
          data: {
            transcripcionLeaseToken: token,
            transcripcionLeaseHasta: new Date(Date.now() + LEASE_MS),
          },
        }),
      );
      if (!claim.count) return;

      const mio = { id: material.id, transcripcionLeaseToken: token };
      try {
        if (
          material.transcripcionEstado === 'PROCESANDO' &&
          material.transcripcionProcesandoDesde &&
          Date.now() - material.transcripcionProcesandoDesde.getTime() >= MAX_PROCESAMIENTO_MS
        ) {
          await this.plataforma(() =>
            this.db.materialCapacitacion.updateMany({
              where: mio,
              data: {
                transcripcionEstado: 'ERROR',
                transcripcionMotivo:
                  'La transcripción tardó demasiado. Reintenta el proceso.',
                transcripcionJobName: null,
                transcripcionProcesandoDesde: null,
                transcripcionLeaseHasta: null,
                transcripcionLeaseToken: null,
              },
            }),
          );
          return;
        }
        await this.procesar(material, mio);
      } catch (error) {
        if (esFalloInesperado(error)) {
          reportarError(error, {
            etapa: 'transcripcion',
            material_id: material.id,
            empresa_id: material.empresaId,
          });
        }
        if (error instanceof FalloConsultaTranscripcion) {
          const intentos = material.transcripcionIntentos + 1;
          const agotados = intentos >= MAX_INTENTOS;
          const conservarTrabajo = Boolean(error.jobName);
          const motivo = motivoSeguro(
            error,
            'No se pudo consultar la transcripción. Reintenta; si persiste, contacta al administrador.',
            'La consulta de transcripción excedió el tiempo o los recursos disponibles.',
          );
          await this.plataforma(() =>
            this.db.materialCapacitacion.updateMany({
              where: mio,
              data: {
                transcripcionEstado: agotados
                  ? 'ERROR'
                  : conservarTrabajo
                    ? 'PROCESANDO'
                    : 'PENDIENTE',
                transcripcionMotivo: agotados ? motivo : null,
                transcripcionJobName: agotados ? null : error.jobName,
                ...(!conservarTrabajo ? { transcripcionProcesandoDesde: null } : {}),
                transcripcionIntentos: intentos,
                transcripcionLeaseHasta: agotados ? null : new Date(Date.now() + REINTENTO_MS),
                transcripcionLeaseToken: null,
              },
            }),
          );
          if (agotados) {
            this.logger.error(
              `Amazon Transcribe agotó intentos de consulta para material ${material.id}.`,
            );
          }
          return;
        }
        const intentos =
          material.transcripcionIntentos + (material.transcripcionEstado === 'PENDIENTE' ? 1 : 0);
        const motivo = motivoSeguro(
          error,
          'No se pudo transcribir el video. Reintenta; si persiste, contacta al administrador.',
          'La transcripción excedió el tiempo o los recursos disponibles.',
        );
        await this.plataforma(() =>
          this.db.materialCapacitacion.updateMany({
            where: mio,
            data: {
              transcripcionEstado: intentos >= MAX_INTENTOS ? 'ERROR' : 'PENDIENTE',
              transcripcionMotivo: intentos >= MAX_INTENTOS ? motivo : null,
              transcripcionJobName: null,
              transcripcionProcesandoDesde: null,
              transcripcionLeaseHasta:
                intentos >= MAX_INTENTOS ? null : new Date(Date.now() + REINTENTO_MS),
              transcripcionLeaseToken: null,
              transcripcionIntentos: intentos,
            },
          }),
        );
        if (intentos >= MAX_INTENTOS) {
          this.logger.error(`Amazon Transcribe agotó intentos para material ${material.id}.`);
        }
      }
    } finally {
      this.ocupado = false;
    }
  }

  private async procesar(
    material: {
      id: string;
      empresaId: string;
      extension: string;
      claveS3: string;
      transcripcionEstado: string;
      transcripcionIntentos: number;
      transcripcionJobName: string | null;
      transcripcionAudioKey: string | null;
      transcripcionProcesandoDesde: Date | null;
      metadatos: Prisma.JsonValue | null;
    },
    mio: { id: string; transcripcionLeaseToken: string },
  ) {
    const bucket = process.env.S3_MATERIALES_BUCKET!;
    const outputBucket = process.env.S3_VIDEO_OUTPUT_BUCKET!;
    const roleArn = process.env.TRANSCRIBE_DATA_ACCESS_ROLE_ARN!;
    let intentos = material.transcripcionIntentos;
    let jobName = material.transcripcionJobName;

    if (material.transcripcionEstado === 'PENDIENTE') {
      intentos += 1;
      jobName = `apollo-${material.id}-${intentos}-${randomUUID().slice(0, 8)}`;
      await this.plataforma(() =>
        this.db.materialCapacitacion.updateMany({
          where: mio,
          data: {
            transcripcionEstado: 'PROCESANDO',
            transcripcionJobName: jobName,
            transcripcionIntentos: intentos,
            transcripcionMotivo: null,
            transcripcionProcesandoDesde: new Date(),
          },
        }),
      );
    }
    if (!jobName) throw new Error('La transcripción no tiene un identificador de trabajo.');

    const { transcribe } = this.clientes();
    let trabajo: TranscriptionJob | undefined;
    try {
      trabajo = (
        await transcribe.send(new GetTranscriptionJobCommand({ TranscriptionJobName: jobName }))
      ).TranscriptionJob;
    } catch (error) {
      if (!esNoEncontrado(error)) {
        throw new FalloConsultaTranscripcion(
          'No se pudo consultar el trabajo de transcripción.',
          jobName,
          { cause: error },
        );
      }
    }

    if (!trabajo) {
      const mediaFileUri =
        material.extension === 'mov'
          ? material.transcripcionAudioKey
            ? `s3://${outputBucket}/${material.transcripcionAudioKey}`
            : null
          : `s3://${bucket}/${material.claveS3}`;
      if (!mediaFileUri) throw new Error('El audio del video no está disponible para transcribir.');
      try {
        const respuesta = await transcribe.send(
          new StartTranscriptionJobCommand({
            TranscriptionJobName: jobName,
            LanguageCode: 'es-US',
            MediaFormat: material.extension === 'mov' ? 'wav' : 'mp4',
            Media: { MediaFileUri: mediaFileUri },
            OutputBucketName: bucket,
            OutputKey: `transcripciones/${material.empresaId}/${material.id}/${jobName}.json`,
            JobExecutionSettings: { DataAccessRoleArn: roleArn },
          }),
        );
        trabajo = respuesta.TranscriptionJob;
      } catch (error) {
        if (!esConflicto(error)) throw error;
        try {
          trabajo = (
            await transcribe.send(new GetTranscriptionJobCommand({ TranscriptionJobName: jobName }))
          ).TranscriptionJob;
        } catch (consulta) {
          throw new FalloConsultaTranscripcion(
            'No se pudo recuperar el trabajo de transcripción existente.',
            jobName,
            { cause: consulta },
          );
        }
      }
    }

    if (!trabajo) throw new Error('Amazon Transcribe no devolvió el trabajo solicitado.');
    if (trabajo.TranscriptionJobStatus === 'FAILED') {
      const agotados = intentos >= MAX_INTENTOS;
      const motivo = motivoSeguro(
        { name: 'TranscribeJobFailed' },
        'La transcripción falló tras varios intentos. Reintenta o contacta al administrador.',
        'La transcripción excedió el tiempo o los recursos disponibles.',
      );
      await this.plataforma(() =>
        this.db.materialCapacitacion.updateMany({
          where: mio,
          data: {
            transcripcionEstado: agotados ? 'ERROR' : 'PENDIENTE',
            transcripcionMotivo: agotados ? motivo : null,
            transcripcionJobName: null,
            transcripcionLeaseHasta: agotados ? null : new Date(Date.now() + REINTENTO_MS),
            transcripcionLeaseToken: null,
            transcripcionProcesandoDesde: null,
          },
        }),
      );
      if (agotados)
        this.logger.error(`Amazon Transcribe agotó intentos para material ${material.id}.`);
      return;
    }

    if (trabajo.TranscriptionJobStatus !== 'COMPLETED') {
      await this.plataforma(() =>
        this.db.materialCapacitacion.updateMany({
          where: mio,
          data: { transcripcionLeaseHasta: null, transcripcionLeaseToken: null },
        }),
      );
      return;
    }

    if (!trabajo.Transcript?.TranscriptFileUri) {
      throw new Error('Amazon Transcribe terminó sin publicar el archivo de transcripción.');
    }
    const metadatos = material.metadatos as { duracionSegundos?: unknown } | null;
    const duracion = Number(metadatos?.duracionSegundos);
    const archivo = await this.descargarTranscripcion(
      bucket,
      `transcripciones/${material.empresaId}/${material.id}/${jobName}.json`,
    );
    const segmentos = segmentosDeTranscripcion(archivo, duracion);
    await this.plataforma(() =>
      this.db.materialCapacitacion.updateMany({
        where: mio,
        data: {
          transcripcion: segmentos as unknown as Prisma.InputJsonValue,
          transcripcionDisponible: true,
          transcripcionEstado: 'LISTO',
          transcripcionMotivo: null,
          transcripcionLeaseHasta: null,
          transcripcionLeaseToken: null,
          transcripcionProcesandoDesde: null,
        },
      }),
    );
  }

  private async descargarTranscripcion(bucket: string, key: string): Promise<unknown> {
    const { s3 } = this.clientes();
    const objeto = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    if (!objeto.Body) throw new Error('El archivo de transcripción está vacío.');
    if (objeto.ContentLength !== undefined && objeto.ContentLength > MAX_BYTES_TRANSCRIPCION) {
      throw new Error('El resultado de Amazon Transcribe supera el tamaño máximo permitido.');
    }
    const texto = await objeto.Body.transformToString();
    if (Buffer.byteLength(texto, 'utf8') > MAX_BYTES_TRANSCRIPCION) {
      throw new Error('El resultado de Amazon Transcribe supera el tamaño máximo permitido.');
    }
    try {
      return JSON.parse(texto) as unknown;
    } catch (cause) {
      throw new Error('Amazon Transcribe devolvió un archivo JSON inválido.', { cause });
    }
  }
}
