import { copyFile, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { RenderWorker } from './render.worker';
import { PrismaService } from '../prisma/prisma.service';
import { AlmacenMaterial } from './almacen';
import { validarManifiesto, type ManifiestoRender } from './render';

/**
 * HU-20: integración real del worker con el proceso de render (pdf.js + sharp)
 * sobre un PDF generado. Solo S3 y la base están simulados.
 */
describe('HU20: worker + proceso de render real', () => {
  jest.setTimeout(120_000);
  let carpeta: string;
  let pdf: string;
  const subidos = new Map<string, { bytes: number; tipo: string; cache: string }>();
  const almacen = {
    descargar: jest.fn((_clave: string, destino: string) => copyFile(pdf, destino)),
    subir: jest.fn(async (clave: string, ruta: string, tipo: string, cache: string) => {
      subidos.set(clave, { bytes: (await stat(ruta)).size, tipo, cache });
    }),
  };
  const db = {
    withTenantContext: jest.fn(
      async (_empresaId: string | null, _plataforma: boolean, action: () => unknown) => action(),
    ),
    materialCapacitacion: { findFirst: jest.fn(), updateMany: jest.fn() },
  };

  beforeAll(async () => {
    carpeta = await mkdtemp(join(tmpdir(), 'apollo-render-int-'));
    pdf = join(carpeta, 'fuente.pdf');
    const doc = await PDFDocument.create();
    const fuente = await doc.embedFont(StandardFonts.Helvetica);
    for (let i = 1; i <= 3; i++) {
      const p = doc.addPage([960, 540]);
      p.drawText(`Paso ${i}: uso del casco`, {
        x: 40,
        y: 460,
        size: 30,
        font: fuente,
      });
    }
    await writeFile(pdf, await doc.save());
  });
  afterAll(async () => {
    if (
      resolve(carpeta).startsWith(resolve(tmpdir()) + sep) &&
      carpeta.includes('apollo-render-int-')
    ) {
      await rm(carpeta, { recursive: true, force: true });
    }
  });

  it('convierte el PDF, publica 4 anchos por página y deja el manifiesto listo', async () => {
    db.materialCapacitacion.findFirst.mockResolvedValue({
      id: 'm1',
      estado: 'LISTO',
      extension: 'pdf',
      bytes: (await stat(pdf)).size,
      claveS3: 'empresas/e/capacitaciones/c/m1.pdf',
      metadatos: { formato: 'PDF', paginas: 3 },
      renderEstado: 'PENDIENTE',
      renderIntentos: 0,
    });
    db.materialCapacitacion.updateMany.mockResolvedValue({ count: 1 });
    const worker = new RenderWorker(
      db as unknown as PrismaService,
      almacen as unknown as AlmacenMaterial,
    );

    await worker.tick();

    const final = (
      db.materialCapacitacion.updateMany.mock.calls.at(-1) as [
        {
          data: {
            renderEstado: string;
            renderMotivo: string | null;
            render: ManifiestoRender;
          };
        },
      ]
    )[0].data;
    expect(final.renderMotivo).toBeNull();
    expect(final.renderEstado).toBe('LISTO');
    const manifiesto = final.render;
    expect(validarManifiesto(manifiesto).paginas).toBe(3);
    // DEF-42: el lado mayor llega a 5120 px para ampliar en pantallas densas.
    expect(manifiesto.hojas[0]).toMatchObject({ ancho: 5120, alto: 2880 });

    // 3 páginas x 5 anchos + texto.json, todo dentro del prefijo del render.
    expect(subidos.size).toBe(16);
    expect(subidos.has(`${manifiesto.prefijo}1-5120.webp`)).toBe(true);
    // DEF-183: la versión de 960 px es la que se lleva un celular corriente.
    expect(subidos.has(`${manifiesto.prefijo}1-960.webp`)).toBe(true);
    expect([...subidos.keys()].every((k) => k.startsWith(manifiesto.prefijo))).toBe(true);
    const normal = subidos.get(`${manifiesto.prefijo}1-1280.webp`)!;
    expect(normal.tipo).toBe('image/webp');
    expect(normal.cache).toContain('immutable');
    expect(normal.bytes).toBeLessThan(150_000);
    expect(subidos.get(`${manifiesto.prefijo}texto.json`)?.tipo).toBe('application/json');
  });
});
