import {
  CreateJobCommand,
  DescribeEndpointsCommand,
  GetJobCommand,
  MediaConvertClient,
  type CreateJobRequest,
} from '@aws-sdk/client-mediaconvert';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { esFalloInesperado, reportarError } from '../observabilidad/reportar';
import { motivoSeguro } from './errores';
import { AlmacenMaterial } from './almacen';
import type { Prisma } from '../generated/prisma/client';

const LEASE_MS = 60_000;
const MAX_INTENTOS = 3;
const REINTENTO_MS = 30_000;
const MAX_PROCESAMIENTO_MS = 30 * 60_000;
/**
 * No se pudo saber cómo va un trabajo ya enviado (MediaConvert o S3 no respondieron).
 * No dice nada de la conversión: se vuelve a preguntar por el mismo trabajo.
 */
class FalloConsultaJob extends Error {}

export function conversionExcedioLimite(
  estadoJob: 'IN_PROGRESS' | 'FINISHED',
  procesandoDesde: Date | null,
  ahora = Date.now(),
) {
  return (
    estadoJob === 'IN_PROGRESS' &&
    !!procesandoDesde &&
    ahora - procesandoDesde.getTime() >= MAX_PROCESAMIENTO_MS
  );
}

const RENDICIONES = [
  { sufijo: '_480p', ancho: 854, alto: 480, bitrate: 400_000 },
  { sufijo: '_720p', ancho: 1280, alto: 720, bitrate: 2_500_000 },
  { sufijo: '_1080p', ancho: 1920, alto: 1080, bitrate: 5_000_000 },
] as const;

function salidaDimension(anchoFuente: number, altoFuente: number, ancho: number, alto: number) {
  const escala = Math.min(1, ancho / anchoFuente, alto / altoFuente);
  return {
    ancho: Math.max(2, Math.floor((anchoFuente * escala) / 2) * 2),
    alto: Math.max(2, Math.floor((altoFuente * escala) / 2) * 2),
  };
}

export function rendicionesParaFuente(anchoFuente: number, altoFuente: number) {
  if (
    !Number.isFinite(anchoFuente) ||
    !Number.isFinite(altoFuente) ||
    anchoFuente < 2 ||
    altoFuente < 2
  )
    throw new Error('El video no tiene dimensiones válidas.');
  return RENDICIONES.map((r) => ({
    ...r,
    ...salidaDimension(anchoFuente, altoFuente, r.ancho, r.alto),
  }));
}

export function claveAudioTranscripcion(prefijo: string) {
  return `${prefijo}audio_transcripcion.wav`;
}

export function grupoAudioTranscripcion(outputBucket: string, prefijo: string) {
  return {
    Name: 'Audio para transcripción',
    OutputGroupSettings: {
      Type: 'FILE_GROUP_SETTINGS' as const,
      FileGroupSettings: { Destination: `s3://${outputBucket}/${prefijo}audio` },
    },
    Outputs: [
      {
        NameModifier: '_transcripcion',
        ContainerSettings: { Container: 'RAW' as const },
        AudioDescriptions: [
          {
            AudioSourceName: 'Audio Selector 1',
            CodecSettings: {
              Codec: 'WAV' as const,
              WavSettings: {
                Format: 'RIFF' as const,
                BitDepth: 16,
                Channels: 1,
                SampleRate: 16_000,
              },
            },
          },
        ],
      },
    ],
  };
}

function claveSalida(empresaId: string, materialId: string, intento: number) {
  return `media/${empresaId}/${materialId}/v${intento}/`;
}

@Injectable()
export class VideoHlsWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private ocupado = false;
  private client?: MediaConvertClient;
  private readonly logger = new Logger(VideoHlsWorker.name);

  constructor(
    private readonly db: PrismaService,
    private readonly almacen: AlmacenMaterial,
  ) {}

  onModuleInit() {
    if (
      !process.env.S3_MATERIALES_BUCKET ||
      !process.env.S3_VIDEO_OUTPUT_BUCKET ||
      !process.env.MEDIACONVERT_ROLE_ARN ||
      process.env.VIDEO_HLS_WORKER === 'false'
    )
      return;
    this.timer = setInterval(() => {
      void this.tick().catch(() => this.logger.error('No se pudo consultar la cola de video HLS.'));
    }, 5000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.client?.destroy();
  }

  private plataforma<T>(action: () => Promise<T>) {
    return this.db.withTenantContext(null, true, action);
  }

  private async mediaConvert() {
    if (this.client) return this.client;
    const region = process.env.AWS_REGION || process.env.S3_REGION;
    if (!region) throw new Error('Falta configurar la región de MediaConvert.');
    const descubrimiento = new MediaConvertClient({ region });
    try {
      const resultado = await descubrimiento.send(new DescribeEndpointsCommand({ MaxResults: 1 }));
      const endpoint = resultado.Endpoints?.[0]?.Url;
      if (!endpoint) throw new Error('MediaConvert no devolvió un endpoint para esta cuenta.');
      this.client = new MediaConvertClient({ region, endpoint });
    } finally {
      descubrimiento.destroy();
    }
    return this.client;
  }

  async tick() {
    if (this.ocupado) return;
    this.ocupado = true;
    try {
      const libre = {
        OR: [{ videoLeaseHasta: null }, { videoLeaseHasta: { lt: new Date() } }],
      };
      const m = await this.plataforma(() =>
        this.db.materialCapacitacion.findFirst({
          where: {
            estado: 'LISTO',
            extension: { in: ['mp4', 'mov'] },
            videoEstado: { in: ['PENDIENTE', 'PROCESANDO'] },
            ...libre,
          },
          orderBy: { actualizadoEn: 'asc' },
        }),
      );
      if (!m) return;

      const token = randomUUID();
      const claim = await this.plataforma(() =>
        this.db.materialCapacitacion.updateMany({
          where: { id: m.id, videoEstado: m.videoEstado, ...libre },
          data: {
            videoLeaseToken: token,
            videoLeaseHasta: new Date(Date.now() + LEASE_MS),
          },
        }),
      );
      if (!claim.count) return;
      const mio = { id: m.id, videoLeaseToken: token };

      try {
        if (m.videoEstado === 'PENDIENTE') {
          await this.enviarTrabajo(m, mio);
          return;
        }
        if (!m.videoJobId) throw new Error('El trabajo de MediaConvert no tiene identificador.');
        const estadoJob = await this.consultarTrabajo(
          {
            id: m.id,
            empresaId: m.empresaId,
            videoJobId: m.videoJobId,
            videoIntentos: m.videoIntentos,
            extension: m.extension,
            tieneAudio: (m.metadatos as { tieneAudio?: boolean } | null)?.tieneAudio !== false,
          },
          mio,
        );
        if (estadoJob === 'IN_PROGRESS') await this.esperarTrabajo(m, mio, null);
      } catch (error) {
        const causa = error instanceof FalloConsultaJob ? error.cause : error;
        if (esFalloInesperado(causa)) {
          reportarError(causa, {
            etapa: 'video_hls',
            material_id: m.id,
            empresa_id: m.empresaId,
          });
        }
        if (error instanceof FalloConsultaJob) {
          await this.esperarTrabajo(m, mio, new Date(Date.now() + REINTENTO_MS));
          return;
        }
        // Un trabajo ya enviado se contó al enviarlo: aquí no se suma otra vez.
        const intentos = m.videoIntentos + (m.videoEstado === 'PENDIENTE' ? 1 : 0);
        const agotados = intentos >= MAX_INTENTOS;
        const motivo = motivoSeguro(
          error,
          'No se pudo procesar el video. Reintenta; si persiste, contacta al administrador.',
          'El procesamiento del video excedió el tiempo o los recursos disponibles.',
        );
        await this.plataforma(() =>
          this.db.materialCapacitacion.updateMany({
            where: mio,
            data: {
              videoEstado: agotados ? 'ERROR' : 'PENDIENTE',
              videoMotivo: agotados ? motivo : null,
              videoJobId: null,
              videoProcesandoDesde: null,
              videoLeaseHasta: agotados ? null : new Date(Date.now() + REINTENTO_MS),
              videoLeaseToken: null,
              videoIntentos: intentos,
              ...(m.extension === 'mov' && agotados
                ? {
                    transcripcionEstado: 'ERROR' as const,
                    transcripcionMotivo:
                      'No se pudo preparar el audio del video para transcribirlo.',
                  }
                : {}),
            },
          }),
        );
      }
    } finally {
      this.ocupado = false;
    }
  }

  /**
   * Suelta la reserva de un trabajo que todavía no se pudo dar por terminado. Pasado el
   * límite lo marca como ERROR en la misma escritura: si la reserva se soltara antes, la
   * fila ya no se encontraría por su token y el video seguiría en «Preparando» (DEF-102).
   */
  private async esperarTrabajo(
    material: { videoProcesandoDesde: Date | null },
    mio: { id: string; videoLeaseToken: string },
    proximaConsulta: Date | null,
  ) {
    const vencido = conversionExcedioLimite('IN_PROGRESS', material.videoProcesandoDesde);
    await this.plataforma(() =>
      this.db.materialCapacitacion.updateMany({
        where: mio,
        data: vencido
          ? {
              videoEstado: 'ERROR',
              videoMotivo:
                'La conversión excedió el tiempo máximo. Vuelve a intentar el procesamiento.',
              videoJobId: null,
              videoManifestKey: null,
              videoThumbnailKey: null,
              videoProcesandoDesde: null,
              videoLeaseHasta: null,
              videoLeaseToken: null,
            }
          : { videoLeaseHasta: proximaConsulta, videoLeaseToken: null },
      }),
    );
  }

  private async enviarTrabajo(
    material: {
      id: string;
      empresaId: string;
      claveS3: string;
      extension: string;
      videoIntentos: number;
      metadatos: Prisma.JsonValue | null;
    },
    mio: { id: string; videoLeaseToken: string },
  ) {
    const bucket = process.env.S3_MATERIALES_BUCKET!;
    const outputBucket = process.env.S3_VIDEO_OUTPUT_BUCKET!;
    const role = process.env.MEDIACONVERT_ROLE_ARN!;
    const base = material.metadatos as {
      ancho?: unknown;
      alto?: unknown;
      tieneAudio?: unknown;
    } | null;
    const audioHabilitado = base?.tieneAudio !== false;
    const anchoFuente = Number(base?.ancho);
    const altoFuente = Number(base?.alto);
    const rendiciones = rendicionesParaFuente(anchoFuente, altoFuente);

    const intento = material.videoIntentos + 1;
    const prefijo = claveSalida(material.empresaId, material.id, intento);
    const outputs = rendiciones.map((r) => {
      return {
        NameModifier: r.sufijo,
        ContainerSettings: { Container: 'M3U8' as const },
        VideoDescription: {
          Width: r.ancho,
          Height: r.alto,
          ScalingBehavior: 'DEFAULT' as const,
          CodecSettings: {
            Codec: 'H_264' as const,
            H264Settings: {
              RateControlMode: 'CBR' as const,
              Bitrate: r.bitrate,
              CodecProfile: 'MAIN' as const,
              CodecLevel: 'AUTO' as const,
              FramerateControl: 'INITIALIZE_FROM_SOURCE' as const,
              GopSize: 2,
              GopSizeUnits: 'SECONDS' as const,
              SceneChangeDetect: 'TRANSITION_DETECTION' as const,
            },
          },
        },
        ...(audioHabilitado
          ? {
              AudioDescriptions: [
                {
                  AudioSourceName: 'Audio Selector 1',
                  CodecSettings: {
                    Codec: 'AAC' as const,
                    AacSettings: {
                      Bitrate: 128_000,
                      CodingMode: 'CODING_MODE_2_0' as const,
                      SampleRate: 48_000,
                      CodecProfile: 'LC' as const,
                    },
                  },
                },
              ],
            }
          : {}),
      };
    });
    const grupoTranscripcion =
      material.extension === 'mov' && audioHabilitado
        ? grupoAudioTranscripcion(outputBucket, prefijo)
        : null;

    const settings: CreateJobRequest['Settings'] = {
      TimecodeConfig: { Source: 'ZEROBASED' },
      Inputs: [
        {
          FileInput: `s3://${bucket}/${material.claveS3}`,
          VideoSelector: { Rotate: 'AUTO' as const },
          ...(audioHabilitado
            ? {
                AudioSelectors: {
                  'Audio Selector 1': { DefaultSelection: 'DEFAULT' as const },
                },
              }
            : {}),
        },
      ],
      OutputGroups: [
        {
          Name: 'HLS adaptativo',
          OutputGroupSettings: {
            Type: 'HLS_GROUP_SETTINGS',
            HlsGroupSettings: {
              Destination: `s3://${outputBucket}/${prefijo}index`,
              SegmentLength: 6,
              SegmentLengthControl: 'GOP_MULTIPLE',
              MinSegmentLength: 0,
              DirectoryStructure: 'SINGLE_DIRECTORY',
              ClientCache: 'ENABLED',
            },
          },
          Outputs: outputs,
        },
        {
          Name: 'Miniatura',
          OutputGroupSettings: {
            Type: 'FILE_GROUP_SETTINGS',
            FileGroupSettings: { Destination: `s3://${outputBucket}/${prefijo}thumbnail` },
          },
          Outputs: [
            {
              NameModifier: '_cover',
              ContainerSettings: { Container: 'RAW' },
              VideoDescription: {
                CodecSettings: {
                  Codec: 'FRAME_CAPTURE',
                  FrameCaptureSettings: {
                    FramerateNumerator: 1,
                    FramerateDenominator: 3600,
                    MaxCaptures: 1,
                    Quality: 80,
                  },
                },
              },
            },
          ],
        },
        ...(grupoTranscripcion ? [grupoTranscripcion] : []),
      ],
    };

    const respuesta = await (
      await this.mediaConvert()
    ).send(
      new CreateJobCommand({
        ClientRequestToken: `${material.id.replace(/-/g, '')}-${intento}`,
        Role: role,
        Settings: settings,
        UserMetadata: { materialId: material.id, empresaId: material.empresaId },
      }),
    );
    if (!respuesta.Job?.Id)
      throw new Error('MediaConvert no devolvió el identificador del trabajo.');
    await this.plataforma(() =>
      this.db.materialCapacitacion.updateMany({
        where: mio,
        data: {
          videoEstado: 'PROCESANDO',
          videoMotivo: null,
          videoJobId: respuesta.Job!.Id,
          videoLeaseHasta: null,
          videoLeaseToken: null,
          videoProcesandoDesde: new Date(),
          videoIntentos: intento,
        },
      }),
    );
  }

  private async consultarTrabajo(
    material: {
      id: string;
      empresaId: string;
      videoJobId: string;
      videoIntentos: number;
      extension: string;
      tieneAudio: boolean;
    },
    mio: { id: string; videoLeaseToken: string },
  ): Promise<'IN_PROGRESS' | 'FINISHED'> {
    let resultado;
    try {
      resultado = await (
        await this.mediaConvert()
      ).send(new GetJobCommand({ Id: material.videoJobId }));
    } catch (error) {
      throw new FalloConsultaJob('No se pudo consultar el trabajo MediaConvert.', { cause: error });
    }
    const estado = resultado.Job?.Status;
    if (estado === 'COMPLETE') {
      const prefijo = claveSalida(material.empresaId, material.id, material.videoIntentos);
      const manifestKey = `${prefijo}index.m3u8`;
      const thumbnailKey = `${prefijo}thumbnail_cover.0000000.jpg`;
      let manifest: number | null;
      let thumbnail: number | null;
      try {
        [manifest, thumbnail] = await Promise.all([
          this.almacen.existe(manifestKey, process.env.S3_VIDEO_OUTPUT_BUCKET),
          this.almacen.existe(thumbnailKey, process.env.S3_VIDEO_OUTPUT_BUCKET),
        ]);
      } catch (error) {
        // DEF-103: el video ya está convertido; un 403 o 5xx de S3 no obliga a repetirlo.
        throw new FalloConsultaJob('No se pudieron comprobar los archivos del video.', {
          cause: error,
        });
      }
      if (manifest === null || thumbnail === null)
        throw new Error('MediaConvert terminó sin publicar la playlist o la miniatura esperada.');
      await this.plataforma(() =>
        this.db.materialCapacitacion.updateMany({
          where: mio,
          data: {
            videoEstado: 'LISTO',
            videoMotivo: null,
            videoManifestKey: manifestKey,
            videoThumbnailKey: thumbnailKey,
            videoProcesandoDesde: null,
            videoLeaseHasta: null,
            videoLeaseToken: null,
            transcripcionAudioKey:
              material.extension === 'mov' && material.tieneAudio
                ? claveAudioTranscripcion(prefijo)
                : null,
            ...(material.tieneAudio
              ? {}
              : {
                  transcripcionEstado: 'NO_APLICA' as const,
                  transcripcionMotivo: null,
                }),
          },
        }),
      );
      return 'FINISHED';
    }
    if (estado === 'ERROR' || estado === 'CANCELED') {
      const agotados = material.videoIntentos >= MAX_INTENTOS;
      await this.plataforma(() =>
        this.db.materialCapacitacion.updateMany({
          where: mio,
          data: {
            videoEstado: agotados ? 'ERROR' : 'PENDIENTE',
            videoMotivo: agotados
              ? 'No se pudo convertir el video tras varios intentos. Revisa el archivo o vuelve a subirlo.'
              : null,
            videoJobId: null,
            videoProcesandoDesde: null,
            videoLeaseHasta: agotados ? null : new Date(Date.now() + REINTENTO_MS),
            videoLeaseToken: null,
            ...(agotados && material.extension === 'mov'
              ? {
                  transcripcionEstado: 'ERROR' as const,
                  transcripcionMotivo: 'No se pudo preparar el audio del video para transcribirlo.',
                }
              : {}),
          },
        }),
      );
      if (agotados) this.logger.error(`MediaConvert agotó intentos para material ${material.id}.`);
      return 'FINISHED';
    }
    return 'IN_PROGRESS';
  }
}
