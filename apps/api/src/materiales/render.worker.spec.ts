import { RenderWorker } from './render.worker';
import { PrismaService } from '../prisma/prisma.service';
import { AlmacenMaterial } from './almacen';

jest.mock('node:child_process', () => ({ execFile: jest.fn() }));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { execFile } = require('node:child_process') as { execFile: jest.Mock };

const hoja = { ancho: 2560, alto: 1440, lqip: 'data:image/webp;base64,AAAA' };
const salidaProceso = (r: unknown) =>
  execFile.mockImplementation(
    (_cmd, _args, _opts, cb: (e: unknown, r: { stdout: string; stderr: string }) => void) =>
      cb(null, { stdout: JSON.stringify(r), stderr: '' }),
  );

describe('HU20: worker de diapositivas', () => {
  const material = {
    id: 'm1',
    estado: 'LISTO',
    extension: 'ppt',
    bytes: 10,
    claveS3: 'empresas/e/capacitaciones/c/m1.ppt',
    metadatos: { formato: 'PPT' },
    renderEstado: 'PENDIENTE',
    renderIntentos: 0,
  };
  const db = {
    withTenantContext: jest.fn(
      async (_empresaId: string | null, _plataforma: boolean, action: () => unknown) => action(),
    ),
    materialCapacitacion: { findFirst: jest.fn(), updateMany: jest.fn() },
  };
  const almacen = { descargar: jest.fn(), subir: jest.fn() };
  let worker: RenderWorker;
  beforeEach(() => {
    jest.clearAllMocks();
    db.materialCapacitacion.findFirst.mockResolvedValue(material);
    db.materialCapacitacion.updateMany.mockResolvedValue({ count: 1 });
    worker = new RenderWorker(
      db as unknown as PrismaService,
      almacen as unknown as AlmacenMaterial,
    );
  });
  type Actualizacion = {
    where: unknown;
    data: {
      renderEstado?: string;
      renderMotivo?: string;
      render?: { prefijo: string };
      metadatos?: unknown;
    };
  };
  const ultimaActualizacion = () =>
    (db.materialCapacitacion.updateMany.mock.calls.at(-1) as [Actualizacion])[0];

  it('publica las imágenes y el manifiesto; en PPT completa el número de diapositivas', async () => {
    salidaProceso({
      ok: true,
      manifiesto: {
        version: 1,
        paginas: 2,
        anchos: [480, 1280, 2560, 5120],
        hojas: [hoja, hoja],
      },
    });
    await worker.tick();
    // 2 páginas x 4 anchos (con 5120, DEF-42) + texto.json
    expect(almacen.subir).toHaveBeenCalledTimes(9);
    expect(
      almacen.subir.mock.calls.every(([clave]) =>
        String(clave).startsWith('empresas/e/capacitaciones/c/render/m1/'),
      ),
    ).toBe(true);
    const { data } = ultimaActualizacion();
    expect(data.renderEstado).toBe('LISTO');
    expect(data.render?.prefijo).toMatch(
      /^empresas\/e\/capacitaciones\/c\/render\/m1\/[0-9a-f]{8}\/$/,
    );
    expect(data.metadatos).toEqual({ formato: 'PPT', diapositivas: 2 });
  });

  it('marca ERROR con el motivo legible del proceso sin subir nada', async () => {
    salidaProceso({
      ok: false,
      motivo:
        'El conversor de presentaciones (LibreOffice) no está instalado en el servidor. Contacta al administrador.',
    });
    await worker.tick();
    expect(almacen.subir).not.toHaveBeenCalled();
    const { data } = ultimaActualizacion();
    expect(data.renderEstado).toBe('ERROR');
    expect(data.renderMotivo).toContain('LibreOffice');
  });

  it('no publica datos de AWS en el motivo', async () => {
    almacen.descargar.mockRejectedValueOnce(
      Object.assign(new Error('Access Denied arn:aws:s3:::bucket-secreto'), {
        name: 'AccessDenied',
      }),
    );
    await worker.tick();
    expect(ultimaActualizacion().data.renderMotivo).toBe(
      'No se pudo acceder al almacenamiento. Contacta al administrador y reintenta.',
    );
  });

  it('deja de reintentar un archivo que tumba el proceso una y otra vez', async () => {
    db.materialCapacitacion.findFirst.mockResolvedValue({
      ...material,
      renderEstado: 'PROCESANDO',
      renderIntentos: 3,
    });
    await worker.tick();
    expect(almacen.descargar).not.toHaveBeenCalled();
    expect(ultimaActualizacion().data.renderEstado).toBe('ERROR');
  });

  it('no trabaja si otro proceso tomó el material', async () => {
    db.materialCapacitacion.updateMany.mockResolvedValueOnce({ count: 0 });
    await worker.tick();
    expect(almacen.descargar).not.toHaveBeenCalled();
  });
});
