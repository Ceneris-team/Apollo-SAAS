import { CreateJobCommand, GetJobCommand } from '@aws-sdk/client-mediaconvert';
import { PrismaService } from '../prisma/prisma.service';
import { AlmacenMaterial } from './almacen';
import { VideoHlsWorker } from './video-hls.worker';

const MINUTO = 60_000;
const hace = (minutos: number) => new Date(Date.now() - minutos * MINUTO);

const video = (extra: object = {}) => ({
  id: '11111111-1111-4111-8111-111111111111',
  empresaId: '22222222-2222-4222-8222-222222222222',
  estado: 'LISTO',
  extension: 'mp4',
  claveS3: 'empresas/empresa/video.mp4',
  metadatos: { ancho: 1920, alto: 1080, tieneAudio: true },
  videoEstado: 'PROCESANDO',
  videoMotivo: null as string | null,
  videoJobId: 'job-1' as string | null,
  videoIntentos: 1,
  videoProcesandoDesde: hace(1) as Date | null,
  videoLeaseHasta: null as Date | null,
  videoLeaseToken: null as string | null,
  videoManifestKey: null as string | null,
  videoThumbnailKey: null as string | null,
  ...extra,
});

/**
 * Una fila que, como la base, solo se actualiza si el `where` coincide con lo guardado.
 * Con un `updateMany` que siempre acierta, DEF-102 no se ve: la escritura del ERROR
 * buscaba un token que la consulta anterior ya había borrado.
 */
function workerCon(fila: ReturnType<typeof video>, send: jest.Mock, existe: jest.Mock) {
  const db = {
    withTenantContext: (_empresa: null, _plataforma: true, accion: () => Promise<unknown>) =>
      accion(),
    materialCapacitacion: {
      findFirst: jest.fn(async () => {
        const libre = !fila.videoLeaseHasta || fila.videoLeaseHasta.getTime() < Date.now();
        return libre && ['PENDIENTE', 'PROCESANDO'].includes(fila.videoEstado) ? { ...fila } : null;
      }),
      updateMany: jest.fn(
        async ({ where, data }: { where: Record<string, unknown>; data: object }) => {
          const actual = fila as unknown as Record<string, unknown>;
          const coincide = ['id', 'videoEstado', 'videoLeaseToken'].every(
            (campo) => !(campo in where) || where[campo] === actual[campo],
          );
          if (coincide) Object.assign(fila, data);
          return { count: coincide ? 1 : 0 };
        },
      ),
    },
  };
  const worker = new VideoHlsWorker(
    db as unknown as PrismaService,
    { existe } as unknown as AlmacenMaterial,
  );
  Object.defineProperty(worker, 'client', { value: { send, destroy: jest.fn() } });
  return worker;
}

const enviados = (send: jest.Mock) =>
  send.mock.calls.filter(([c]) => c instanceof CreateJobCommand).length;

const responde = (estado: string) =>
  jest.fn(async (comando: unknown) =>
    comando instanceof GetJobCommand ? { Job: { Status: estado } } : { Job: { Id: 'job-2' } },
  );

const errorAws = (codigo: number) =>
  Object.assign(new Error('S3 no respondió'), {
    name: codigo === 403 ? 'AccessDenied' : 'InternalError',
    $metadata: { httpStatusCode: codigo },
  });

describe('HT-12: seguimiento del trabajo de MediaConvert', () => {
  const variables = {
    S3_MATERIALES_BUCKET: process.env.S3_MATERIALES_BUCKET,
    S3_VIDEO_OUTPUT_BUCKET: process.env.S3_VIDEO_OUTPUT_BUCKET,
    MEDIACONVERT_ROLE_ARN: process.env.MEDIACONVERT_ROLE_ARN,
  };
  beforeAll(() => {
    process.env.S3_MATERIALES_BUCKET = 'materiales';
    process.env.S3_VIDEO_OUTPUT_BUCKET = 'videos';
    process.env.MEDIACONVERT_ROLE_ARN = 'arn:aws:iam::000000000000:role/prueba';
  });
  afterAll(() => {
    for (const [clave, valor] of Object.entries(variables))
      if (valor === undefined) delete process.env[clave];
      else process.env[clave] = valor;
  });

  const sinRespuesta = () => jest.fn().mockRejectedValue(new Error('GetJob no respondió'));

  describe('DEF-102: límite de 30 minutos', () => {
    it.each([
      ['el trabajo sigue en progreso', () => responde('PROGRESSING')],
      ['la consulta a MediaConvert falla', sinRespuesta],
    ])('a los 31 min guarda ERROR con motivo si %s', async (_caso, crear) => {
      const fila = video({ videoProcesandoDesde: hace(31) });
      await workerCon(fila, crear(), jest.fn()).tick();

      expect(fila).toMatchObject({
        videoEstado: 'ERROR',
        videoJobId: null,
        videoLeaseToken: null,
        videoLeaseHasta: null,
      });
      expect(fila.videoMotivo).toContain('excedió el tiempo máximo');
    });

    it.each([
      ['el trabajo sigue en progreso', () => responde('PROGRESSING')],
      ['la consulta a MediaConvert falla', sinRespuesta],
    ])('a los 29 min sigue en proceso si %s', async (_caso, crear) => {
      const fila = video({ videoProcesandoDesde: hace(29) });
      await workerCon(fila, crear(), jest.fn()).tick();

      expect(fila).toMatchObject({
        videoEstado: 'PROCESANDO',
        videoJobId: 'job-1',
        videoIntentos: 1,
        videoLeaseToken: null,
      });
    });

    it('un trabajo terminado queda LISTO aunque se consulte a los 31 min', async () => {
      const fila = video({ videoProcesandoDesde: hace(31) });
      await workerCon(fila, responde('COMPLETE'), jest.fn().mockResolvedValue(10)).tick();

      expect(fila.videoEstado).toBe('LISTO');
      expect(fila.videoManifestKey).toContain('/v1/index.m3u8');
    });
  });

  describe('DEF-103: el video ya está convertido y S3 falla al comprobarlo', () => {
    const agotado = Object.assign(new Error('timeout'), { name: 'TimeoutError' });
    it.each([
      ['403', 'mp4', errorAws(403)],
      ['403', 'mov', errorAws(403)],
      ['500', 'mp4', errorAws(500)],
      ['tiempo agotado', 'mov', agotado],
    ])('con %s en un %s repite solo la comprobación', async (_caso, extension, fallo) => {
      const fila = video({ extension });
      const send = responde('COMPLETE');
      const existe = jest.fn().mockRejectedValue(fallo);
      const worker = workerCon(fila, send, existe);

      await worker.tick();
      expect(fila).toMatchObject({
        videoEstado: 'PROCESANDO',
        videoJobId: 'job-1',
        videoIntentos: 1,
      });
      expect(fila.videoLeaseHasta!.getTime()).toBeGreaterThan(Date.now());

      existe.mockResolvedValue(10);
      fila.videoLeaseHasta = null;
      await worker.tick();
      expect(fila).toMatchObject({ videoEstado: 'LISTO', videoJobId: 'job-1', videoIntentos: 1 });
      expect(enviados(send)).toBe(0);
    });

    it('si S3 no responde en 30 minutos termina en ERROR', async () => {
      const fila = video({ videoProcesandoDesde: hace(31) });
      const existe = jest.fn().mockRejectedValue(errorAws(403));
      await workerCon(fila, responde('COMPLETE'), existe).tick();

      expect(fila.videoEstado).toBe('ERROR');
      expect(fila.videoMotivo).toContain('excedió el tiempo máximo');
    });
  });

  it('si el trabajo termina sin publicar archivos se convierte 3 veces, no 2', async () => {
    const fila = video({
      videoEstado: 'PENDIENTE',
      videoJobId: null,
      videoIntentos: 0,
      videoProcesandoDesde: null,
    });
    const send = responde('COMPLETE');
    const worker = workerCon(fila, send, jest.fn().mockResolvedValue(null));
    for (let i = 0; i < 12; i++) {
      await worker.tick();
      fila.videoLeaseHasta = null;
    }

    expect(enviados(send)).toBe(3);
    expect(fila).toMatchObject({ videoEstado: 'ERROR', videoIntentos: 3 });
    expect(fila.videoMotivo).toContain('sin publicar la playlist');
  });
});
