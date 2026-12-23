import { PDFDocument, PDFName } from 'pdf-lib';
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

  it('identifica las capacitaciones vencidas sin empezar y con avance en el PDF', () => {
    const html = plantillaReporte(
      [
        {
          trabajador: 'Ana',
          sede: null,
          area: null,
          capacitacion: 'EPP',
          nota: null,
          aprobada: false,
          avance: 0,
          estado: 'PENDIENTE',
          fechaLimite: '2026-12-15',
          urgencia: 'VENCIDA',
        },
        {
          trabajador: 'Ana',
          sede: null,
          area: null,
          capacitacion: 'Trabajo en altura',
          nota: null,
          aprobada: false,
          avance: 75,
          estado: 'EN_CURSO',
          fechaLimite: '2026-12-16',
          urgencia: 'VENCIDA',
        },
      ],
      1,
      new Date('2026-12-17T12:00:00.000Z'),
    );
    expect(html).toContain('Vencida');
    expect(html).toContain('Sin empezar');
    expect(html).toContain('15/12/2026');
    expect(html).toContain('0%');
    expect(html).toContain('Trabajo en altura');
    expect(html).toContain('16/12/2026');
    expect(html).toContain('75%');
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

  it('HT-22: incluye QR con enlace público de verificación del reporte', async () => {
    const pdf = await servicio.reporte(
      [],
      2,
      { sede: 'Lima', area: 'Operaciones' },
      'Empresa Demo SAC',
    );
    const documento = await PDFDocument.load(pdf);
    expect(documento.getPageCount()).toBe(1);
    expect(documento.getPage(0).node.Resources()?.lookup(PDFName.of('XObject'))).toBeDefined();
  });
});
