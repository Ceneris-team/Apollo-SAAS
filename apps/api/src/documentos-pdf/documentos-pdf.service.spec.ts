import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';
import { DocumentosPdfService } from './documentos-pdf.service';
import { plantillaCertificado, plantillaReporte, urlVerificacionCertificado } from './plantillas';

describe('plantillas de documentos oficiales', () => {
  it('construye el enlace público del QR y escapa datos dinámicos del certificado', () => {
    const url = urlVerificacionCertificado(
      'https://apollo.example/',
      '3fe3b588-9ca6-4b09-a379-876fc103eab8',
    );
    const html = plantillaCertificado(
      {
        nombre: '<script>alert(1)</script>',
        curso: 'Seguridad & salud',
        fecha: '2026-12-14T12:00:00.000Z',
        nota: 18.5,
      },
      '3fe3b588-9ca6-4b09-a379-876fc103eab8',
      'data:image/png;base64,AAAA',
      url,
    );

    expect(url).toBe('https://apollo.example/certificados/3fe3b588-9ca6-4b09-a379-876fc103eab8');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('Seguridad &amp; salud');
    expect(html).toContain(url);
    expect(html).toContain('data:image/png;base64,AAAA');
    expect(html).not.toContain('<script>');
  });

  it('incluye sede, área, resultado y progreso en el reporte HTML', () => {
    const html = plantillaReporte(
      [
        {
          trabajador: 'Ana Demo',
          sede: 'Lima',
          area: 'Operaciones',
          capacitacion: 'Bloqueo y etiquetado',
          nota: 17,
          aprobada: true,
          avance: 92,
        },
      ],
      3,
      new Date('2026-12-14T12:00:00.000Z'),
    );

    expect(html).toContain('Ana Demo');
    expect(html).toContain('Lima');
    expect(html).toContain('Operaciones');
    expect(html).toContain('Bloqueo y etiquetado');
    expect(html).toContain('17 / 20');
    expect(html).toContain('Aprobada');
    expect(html).toContain('100%');
  });
});

describe('DocumentosPdfService al arrancar sin Chromium', () => {
  const entornoAnterior = process.env.NODE_ENV;

  afterEach(() => {
    jest.restoreAllMocks();
    process.env.NODE_ENV = entornoAnterior;
  });

  it('fuera de producción deja arrancar la API y avisa en el log', async () => {
    process.env.NODE_ENV = 'development';
    jest.spyOn(chromium, 'launch').mockRejectedValueOnce(new Error("Executable doesn't exist"));
    const aviso = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    await expect(new DocumentosPdfService().onModuleInit()).resolves.toBeUndefined();
    expect(aviso).toHaveBeenCalledWith(expect.stringContaining('playwright install chromium'));
  });

  it('en producción mantiene el fallo para que el despliegue no quede sin PDF', async () => {
    process.env.NODE_ENV = 'production';
    jest.spyOn(chromium, 'launch').mockRejectedValueOnce(new Error("Executable doesn't exist"));

    await expect(new DocumentosPdfService().onModuleInit()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});

describe('DocumentosPdfService con Chromium real', () => {
  const claveAnterior = process.env.PUBLIC_APP_URL;
  const servicio = new DocumentosPdfService();

  beforeAll(async () => {
    process.env.PUBLIC_APP_URL = 'https://apollo.example';
    await servicio.onModuleInit();
  }, 60_000);

  afterAll(async () => {
    await servicio.onModuleDestroy();
    if (claveAnterior === undefined) delete process.env.PUBLIC_APP_URL;
    else process.env.PUBLIC_APP_URL = claveAnterior;
  });

  it('genera un PDF A4 horizontal con QR en menos de diez segundos', async () => {
    const inicio = performance.now();
    const pdf = await servicio.certificado('3fe3b588-9ca6-4b09-a379-876fc103eab8', {
      nombre: 'Trabajador Demo',
      curso: 'Seguridad laboral',
      fecha: '2026-12-14T12:00:00.000Z',
      nota: 18.5,
    });
    const duracion = performance.now() - inicio;
    const documento = await PDFDocument.load(pdf);

    expect(Buffer.from(pdf).subarray(0, 5).toString()).toBe('%PDF-');
    expect(documento.getPageCount()).toBe(1);
    expect(documento.getPage(0).getWidth()).toBeGreaterThan(documento.getPage(0).getHeight());
    expect(duracion).toBeLessThan(10_000);
  }, 15_000);

  it('genera un PDF legible para un reporte vacío', async () => {
    const pdf = await servicio.reporte([], 1);
    const documento = await PDFDocument.load(pdf);
    expect(documento.getPageCount()).toBe(1);
  });
});
