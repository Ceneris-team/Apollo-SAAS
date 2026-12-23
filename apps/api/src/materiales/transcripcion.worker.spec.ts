import {
  GetTranscriptionJobCommand,
  StartTranscriptionJobCommand,
} from '@aws-sdk/client-transcribe';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { PrismaService } from '../prisma/prisma.service';
import {
  motivoTranscripcionSeguro,
  segmentosDeTranscripcion,
  TranscripcionWorker,
} from './transcripcion.worker';

const entrada = (extra: object = {}) => ({
  id: '11111111-1111-4111-8111-111111111111',
  empresaId: '22222222-2222-4222-8222-222222222222',
  estado: 'LISTO',
  extension: 'mp4',
  claveS3: 'empresas/empresa/video.mp4',
  transcripcionEstado: 'PROCESANDO',
  transcripcionIntentos: 1,
  transcripcionJobName: 'apollo-11111111-1111-4111-8111-111111111111-1',
  transcripcionAudioKey: null,
  transcripcionLeaseHasta: null,
  transcripcionLeaseToken: null,
  transcripcionDisponible: false,
  transcripcionMotivo: null,
  metadatos: { duracionSegundos: 30, tieneAudio: true },
  ...extra,
});

function workerCon(material: ReturnType<typeof entrada>, send: jest.Mock, transcript?: string) {
  const db = {
    withTenantContext: (_tenant: null, _administracion: true, accion: () => Promise<unknown>) =>
      accion(),
    materialCapacitacion: {
      findFirst: jest.fn().mockImplementation(async () => material),
      updateMany: jest.fn().mockImplementation(async ({ data }) => {
        Object.assign(material, data);
        return { count: 1 };
      }),
    },
  };
  const worker = new TranscripcionWorker(db as unknown as PrismaService);
  Object.defineProperty(worker, 'transcribe', { value: { send } });
  Object.defineProperty(worker, 's3', {
    value: {
      send: jest.fn(async (command: GetObjectCommand) => {
        expect(command).toBeInstanceOf(GetObjectCommand);
        return { Body: { transformToString: async () => transcript ?? '' } };
      }),
    },
  });
  return { worker, db };
}

describe('HT-13: transcripción con Amazon Transcribe', () => {
  const variables = {
    AWS_REGION: process.env.AWS_REGION,
    S3_MATERIALES_BUCKET: process.env.S3_MATERIALES_BUCKET,
    S3_VIDEO_OUTPUT_BUCKET: process.env.S3_VIDEO_OUTPUT_BUCKET,
    TRANSCRIBE_DATA_ACCESS_ROLE_ARN: process.env.TRANSCRIBE_DATA_ACCESS_ROLE_ARN,
  };

  beforeEach(() => {
    process.env.AWS_REGION = 'us-east-1';
    process.env.S3_MATERIALES_BUCKET = 'materiales';
    process.env.S3_VIDEO_OUTPUT_BUCKET = 'videos';
    process.env.TRANSCRIBE_DATA_ACCESS_ROLE_ARN = 'arn:aws:iam::111111111111:role/transcribe';
  });

  afterAll(() => {
    for (const [key, value] of Object.entries(variables)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('agrupa palabras en frases conservando sus marcas de tiempo', () => {
    const segmentos = segmentosDeTranscripcion(
      {
        results: {
          items: [
            {
              type: 'pronunciation',
              start_time: '0.1',
              end_time: '0.4',
              alternatives: [{ content: 'Hola' }],
            },
            {
              type: 'pronunciation',
              start_time: '0.5',
              end_time: '0.8',
              alternatives: [{ content: 'mundo' }],
            },
            { type: 'punctuation', alternatives: [{ content: '.' }] },
            {
              type: 'pronunciation',
              start_time: '2',
              end_time: '2.4',
              alternatives: [{ content: 'Siguiente' }],
            },
            { type: 'punctuation', alternatives: [{ content: '!' }] },
          ],
        },
      },
      10,
    );

    expect(segmentos).toEqual([
      { inicioSeg: 0.1, finSeg: 0.8, texto: 'Hola mundo.' },
      { inicioSeg: 2, finSeg: 2.4, texto: 'Siguiente!' },
    ]);
  });

  it('guarda automáticamente una transcripción completada en el material', async () => {
    const material = entrada();
    const transcript = JSON.stringify({
      results: {
        items: [
          {
            type: 'pronunciation',
            start_time: '0.2',
            end_time: '0.6',
            alternatives: [{ content: 'Seguridad' }],
          },
          {
            type: 'pronunciation',
            start_time: '0.7',
            end_time: '1.1',
            alternatives: [{ content: 'primero' }],
          },
          { type: 'punctuation', alternatives: [{ content: '.' }] },
        ],
      },
    });
    const send = jest.fn(async (command: unknown) => {
      if (command instanceof GetTranscriptionJobCommand) {
        return {
          TranscriptionJob: {
            TranscriptionJobStatus: 'COMPLETED',
            Transcript: { TranscriptFileUri: 's3://transcripciones/resultado.json' },
          },
        };
      }
      throw new Error('No se esperaba otro comando de Transcribe.');
    });
    const { worker, db } = workerCon(material, send, transcript);

    await worker.tick();

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ input: { TranscriptionJobName: material.transcripcionJobName } }),
    );
    expect(db.materialCapacitacion.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          transcripcion: [{ inicioSeg: 0.2, finSeg: 1.1, texto: 'Seguridad primero.' }],
          transcripcionDisponible: true,
          transcripcionEstado: 'LISTO',
        }),
      }),
    );
  });

  it('rechaza resultados grandes antes de leer el cuerpo de S3', async () => {
    const material = entrada();
    const send = jest.fn(async () => ({
      TranscriptionJob: {
        TranscriptionJobStatus: 'COMPLETED',
        Transcript: { TranscriptFileUri: 's3://transcripciones/resultado.json' },
      },
    }));
    const { worker } = workerCon(material, send);
    const transformToString = jest.fn();
    Object.defineProperty(worker, 's3', {
      value: {
        send: jest.fn().mockResolvedValue({
          ContentLength: 5_000_001,
          Body: { transformToString },
        }),
      },
    });

    await worker.tick();

    expect(transformToString).not.toHaveBeenCalled();
    expect(material.transcripcionEstado).toBe('PENDIENTE');
  });

  it('marca error después de tres fallas de Transcribe', async () => {
    const material = entrada({
      transcripcionEstado: 'PENDIENTE',
      transcripcionIntentos: 0,
      transcripcionJobName: null,
    });
    const send = jest.fn(async (command: unknown) => {
      if (command instanceof GetTranscriptionJobCommand) {
        throw Object.assign(new Error('Trabajo no encontrado.'), { name: 'NotFoundException' });
      }
      if (command instanceof StartTranscriptionJobCommand) {
        return {
          TranscriptionJob: {
            TranscriptionJobStatus: 'FAILED',
            FailureReason: 'Unsupported media format',
          },
        };
      }
      throw new Error('Comando inesperado.');
    });
    const { worker } = workerCon(material, send);

    for (let intento = 0; intento < 3; intento++) {
      material.transcripcionLeaseHasta = null;
      await worker.tick();
    }

    expect(material.transcripcionEstado).toBe('ERROR');
    expect(material.transcripcionIntentos).toBe(3);
    expect(material.transcripcionMotivo).toContain('Amazon Transcribe no pudo leer el video');
    const start = send.mock.calls.find(
      ([command]) => command instanceof StartTranscriptionJobCommand,
    )?.[0] as StartTranscriptionJobCommand;
    expect(start.input).toMatchObject({
      LanguageCode: 'es-US',
      MediaFormat: 'mp4',
      Media: { MediaFileUri: 's3://materiales/empresas/empresa/video.mp4' },
    });
  });

  it('envía a Transcribe el WAV generado por MediaConvert para un MOV', async () => {
    const material = entrada({
      extension: 'mov',
      transcripcionEstado: 'PENDIENTE',
      transcripcionIntentos: 0,
      transcripcionJobName: null,
      transcripcionAudioKey: 'media/empresa/material/v1/audio_transcripcion.wav',
    });
    const send = jest.fn(async (command: unknown) => {
      if (command instanceof GetTranscriptionJobCommand) {
        throw Object.assign(new Error('Trabajo no encontrado.'), { name: 'NotFoundException' });
      }
      if (command instanceof StartTranscriptionJobCommand) {
        return { TranscriptionJob: { TranscriptionJobStatus: 'IN_PROGRESS' } };
      }
      throw new Error('Comando inesperado.');
    });
    const { worker } = workerCon(material, send);

    await worker.tick();

    const start = send.mock.calls.find(
      ([command]) => command instanceof StartTranscriptionJobCommand,
    )?.[0];
    expect(start).toBeInstanceOf(StartTranscriptionJobCommand);
    expect((start as StartTranscriptionJobCommand).input).toMatchObject({
      LanguageCode: 'es-US',
      MediaFormat: 'wav',
      Media: {
        MediaFileUri: 's3://videos/media/empresa/material/v1/audio_transcripcion.wav',
      },
    });
  });

  it('DEF-104: inicia el trabajo cuando MP4 no tiene un trabajo previo', async () => {
    const material = entrada({
      transcripcionEstado: 'PENDIENTE',
      transcripcionIntentos: 0,
      transcripcionJobName: null,
    });
    const send = jest.fn(async (command: unknown) => {
      if (command instanceof GetTranscriptionJobCommand) {
        throw Object.assign(new Error('Trabajo no encontrado.'), { name: 'NotFoundException' });
      }
      if (command instanceof StartTranscriptionJobCommand) {
        return { TranscriptionJob: { TranscriptionJobStatus: 'IN_PROGRESS' } };
      }
      throw new Error('Comando inesperado.');
    });
    const { worker } = workerCon(material, send);

    await worker.tick();

    expect(send).toHaveBeenCalledWith(expect.any(StartTranscriptionJobCommand));
    expect(material.transcripcionEstado).toBe('PROCESANDO');
    expect(material.transcripcionJobName).toMatch(/^apollo-/);
  });

  it('DEF-105: tres fallos aislados de consulta no marcan el trabajo como error', async () => {
    const material = entrada({
      transcripcionEstado: 'PROCESANDO',
      transcripcionIntentos: 1,
      transcripcionProcesandoDesde: new Date(),
    });
    const send = jest.fn(async () => {
      throw Object.assign(new Error('Error temporal de red'), { name: 'InternalFailure' });
    });
    const { worker } = workerCon(material, send);

    for (let intento = 0; intento < 3; intento++) {
      material.transcripcionLeaseHasta = null;
      await worker.tick();
    }

    expect(material.transcripcionEstado).toBe('PROCESANDO');
    expect(material.transcripcionIntentos).toBe(1);
    expect(material.transcripcionJobName).toBeTruthy();
  });

  it('DEF-193: un trabajo AWS todavía en progreso no pasa a error a los 30 minutos', async () => {
    const material = entrada({
      transcripcionEstado: 'PROCESANDO',
      transcripcionIntentos: 1,
      transcripcionProcesandoDesde: new Date(Date.now() - 31 * 60_000),
    });
    const send = jest.fn(async (command: unknown) => {
      if (command instanceof GetTranscriptionJobCommand) {
        return { TranscriptionJob: { TranscriptionJobStatus: 'IN_PROGRESS' } };
      }
      throw new Error('Comando inesperado.');
    });
    const { worker } = workerCon(material, send);

    await worker.tick();

    expect(material.transcripcionEstado).toBe('PROCESANDO');
    expect(material.transcripcionMotivo).toBeNull();
  });

  it('DEF-107: traduce los motivos técnicos para mostrar una acción sencilla', () => {
    expect(motivoTranscripcionSeguro({ name: 'BadRequestException' })).toContain('Revisa el video');
    expect(motivoTranscripcionSeguro({ name: 'UnsupportedMediaFormat' })).toContain('formato');
    expect(motivoTranscripcionSeguro({ name: 'TranscribeQueryTimeout' })).toContain('reintentará');
  });
});
