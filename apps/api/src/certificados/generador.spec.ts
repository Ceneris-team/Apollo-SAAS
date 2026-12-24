import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import sharp from 'sharp';
import { DocumentosPdfService } from '../documentos-pdf/documentos-pdf.service';
import type { UsuarioSesion } from '../auth/decoradores';
import type { PrismaService } from '../prisma/prisma.service';
import { AlmacenCertificados, clavePdf, hashPdf } from './almacen';
import type { ConfiguracionCertificadoService } from './configuracion.service';
import { emitirCertificado } from './emision';
import {
  ESPERA_ERROR_MS,
  GeneradorCertificados,
  INTERVALO_MS,
  LEASE_MS,
  MAX_INTENTOS_PDF,
  META_GENERACION_MS,
  VENTANA_REINTENTO_ERROR_MS,
  esperaReintento,
} from './generador';
import { PdfCertificadoService } from './pdf.controller';

class AlmacenMemoria extends AlmacenCertificados {
  objetos = new Map<string, Buffer>();
  falla = 0;
  disponible() {
    return true;
  }
  async guardar(clave: string, pdf: Uint8Array, sha256: string) {
    if (this.falla > 0) {
      this.falla--;
      throw new Error('S3 no respondió');
    }
    const existente = this.objetos.get(clave);
    if (existente) return hashPdf(existente);
    this.objetos.set(clave, Buffer.from(pdf));
    return sha256;
  }
  async leer(clave: string) {
    const objeto = this.objetos.get(clave);
    if (!objeto) throw new Error('No existe');
    return objeto;
  }
}

const emitido = new Date('2026-12-14T15:00:00.000Z');
const certificadoBase = {
  id: 'cert-1',
  codigo: '3fe3b588-9ca6-4b09-a379-876fc103eab8',
  empresaId: 'empresa',
  nombreCompleto: 'Ana Núñez',
  tipoDocumento: 'DNI',
  numeroDocumento: '45678912',
  capacitacionTitulo: 'Bloqueo y etiquetado',
  nota: 17,
  aprobadoEn: emitido,
  emitidoEn: emitido,
  empresaRazonSocial: 'Empresa Demo SAC',
  empresaLogoUrl: null as string | null,
  empresaColorPrimario: '#0f766e',
  empresaColorAcento: null as string | null,
  firmas: [{ nombre: 'Carlos Rojas', cargo: 'Gerente', imagenSha256: null }],
};

function preparar(
  pdfIntentos = 0,
  opciones: { estadoPdf?: 'PENDIENTE' | 'ERROR'; cambios?: Partial<typeof certificadoBase> } = {},
) {
  const updateMany = jest.fn().mockResolvedValue({ count: 1 });
  const findFirst = jest
    .fn()
    .mockResolvedValueOnce({
      id: 'cert-1',
      pdfIntentos,
      estadoPdf: opciones.estadoPdf ?? 'PENDIENTE',
    })
    .mockResolvedValue(null);
  const db = {
    withTenantContext: (_e: null, _p: boolean, accion: () => unknown) => accion(),
    certificado: {
      findFirst,
      updateMany,
      findUniqueOrThrow: jest
        .fn()
        .mockResolvedValue({ ...certificadoBase, ...(opciones.cambios ?? {}) }),
    },
  } as unknown as PrismaService;
  const configuracion = {
    firmasConImagen: jest.fn(async (_empresa: string, firmas: { nombre: string }[]) =>
      firmas.map(({ nombre }) => ({ nombre, imagenPng: null })),
    ),
  } as unknown as ConfiguracionCertificadoService;
  const almacen = new AlmacenMemoria();
  return {
    db,
    findFirst,
    updateMany,
    almacen,
    configuracion,
    generador: new GeneradorCertificados(db, almacen, configuracion),
  };
}

describe('HU-57 generación del PDF al aprobar (APO-261)', () => {
  beforeEach(() => {
    jest.replaceProperty(process, 'env', {
      ...process.env,
      CERTIFICADOS_URL_BASE: 'https://certificados.apollo.test',
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it('deja el PDF pendiente sin consumir intentos si el único origen es localhost', async () => {
    const entorno = jest.replaceProperty(process, 'env', {
      PUBLIC_APP_URL: 'http://localhost:5173',
    });
    const { generador, updateMany } = preparar();
    await expect(generador.tick()).resolves.toBe(0);
    expect(updateMany).not.toHaveBeenCalled();
    entorno.restore();
  });
  it('revisa la cola con margen de sobra para la meta de 1 minuto (CA1)', () => {
    expect(META_GENERACION_MS).toBe(60_000);
    expect(INTERVALO_MS).toBeLessThanOrEqual(10_000);
  });

  it('toma el pendiente, guarda el PDF sin sobrescribir y lo marca GENERADO con su hash', async () => {
    const { generador, updateMany, almacen } = preparar();
    await expect(generador.tick()).resolves.toBe(1);

    const [toma, cierre] = updateMany.mock.calls.map(([args]) => args);
    expect(toma.where).toMatchObject({ id: 'cert-1', estadoPdf: 'PENDIENTE' });
    expect(toma.data).toMatchObject({ pdfIntentos: { increment: 1 } });
    const token = toma.data.pdfLeaseToken;

    const clave = clavePdf('empresa', certificadoBase.codigo);
    const guardado = almacen.objetos.get(clave)!;
    expect(cierre).toEqual({
      where: { id: 'cert-1', pdfLeaseToken: token },
      data: {
        estadoPdf: 'GENERADO',
        pdfClave: clave,
        pdfSha256: hashPdf(guardado),
        pdfGeneradoEn: expect.any(Date),
        pdfError: null,
        pdfLeaseToken: null,
        pdfLeaseHasta: null,
      },
    });
    const pdf = await PDFDocument.load(guardado);
    expect(pdf.getTitle()).toBe(`Certificado ${certificadoBase.codigo}`);
  });

  it('si falla deja el certificado pendiente con espera creciente y el motivo', async () => {
    const { generador, updateMany, almacen } = preparar(1);
    almacen.falla = 1;
    const antes = Date.now();
    await generador.tick();
    const cierre = updateMany.mock.calls[1][0];
    expect(cierre.data).toMatchObject({
      estadoPdf: 'PENDIENTE',
      pdfError: 'S3 no respondió',
      pdfLeaseToken: null,
    });
    expect(cierre.data.pdfLeaseHasta.getTime()).toBeGreaterThanOrEqual(antes + esperaReintento(2));
    expect([1, 2, 3, 4].map(esperaReintento)).toEqual([1_000, 2_000, 4_000, 8_000]);
  });

  it.each([20, 150])(
    'el PDF emitido contiene el QR y dos firmas con textos de %i caracteres',
    async (largo) => {
      process.env.PUBLIC_APP_URL = 'https://certificados.apollo.test';
      const documentosPdf = new DocumentosPdfService();
      const { db, almacen, configuracion } = preparar();
      try {
        const firmas = await Promise.all(
          ['navy', 'maroon'].map(async (background, i) => ({
            nombre: (i === 0 ? 'W' : 'N').repeat(largo),
            cargo: 'Dirección ejecutiva de seguridad y operaciones '.repeat(largo).slice(0, largo),
            imagenPng: await sharp({
              create: { width: 80 + i, height: 20, channels: 3, background },
            })
              .png()
              .toBuffer(),
          })),
        );
        jest.mocked(configuracion.firmasConImagen).mockResolvedValue(firmas);
        const generador = new GeneradorCertificados(db, almacen, configuracion, documentosPdf);
        await expect(generador.tick()).resolves.toBe(1);
        const pdf = await PDFDocument.load(
          almacen.objetos.get(clavePdf('empresa', certificadoBase.codigo))!,
        );
        expect(pdf.getPageCount()).toBe(1);
        const xObjects = pdf.getPage(0).node.Resources()?.lookup(PDFName.of('XObject'));
        const imagenes = pdf.context
          .enumerateIndirectObjects()
          .flatMap(([, objeto]) =>
            objeto instanceof PDFRawStream &&
            objeto.dict.get(PDFName.of('Subtype')) === PDFName.of('Image')
              ? [String(objeto.dict.get(PDFName.of('Width')))]
              : [],
          );
        expect(xObjects).toBeDefined();
        expect(imagenes.sort()).toEqual(['240', '80', '81']);
      } finally {
        await documentosPdf.onModuleDestroy();
      }
    },
    30_000,
  );

  it('tras el último intento queda en ERROR con una espera para reintentarlo', async () => {
    const { generador, updateMany, almacen } = preparar(MAX_INTENTOS_PDF - 1);
    almacen.falla = 1;
    const antes = Date.now();
    await generador.tick();
    const cierre = updateMany.mock.calls[1][0].data;
    expect(cierre).toMatchObject({ estadoPdf: 'ERROR', pdfLeaseToken: null });
    expect(cierre.pdfLeaseHasta.getTime()).toBeGreaterThanOrEqual(antes + ESPERA_ERROR_MS);
  });

  it('DEF-92: toma los ERROR vencidos y reintenta con un ciclo nuevo de intentos', async () => {
    // La concesión corta deja que otro worker lo retome dentro de la meta de 1 min.
    expect(LEASE_MS).toBeLessThanOrEqual(30_000);
    const { generador, findFirst, updateMany, almacen } = preparar(3, { estadoPdf: 'ERROR' });
    await generador.tick();
    // Los PENDIENTE siempre; los ERROR solo dentro de la ventana de reintento.
    const estados = findFirst.mock.calls[0][0].where.AND[0].OR;
    expect(estados[0]).toEqual({ estadoPdf: 'PENDIENTE' });
    expect(estados[1].estadoPdf).toBe('ERROR');
    expect(estados[1].emitidoEn.gt.getTime()).toBeCloseTo(
      Date.now() - VENTANA_REINTENTO_ERROR_MS,
      -4,
    );
    const [toma, cierre] = updateMany.mock.calls.map(([args]) => args);
    expect(toma.where).toMatchObject({ id: 'cert-1', estadoPdf: 'ERROR' });
    expect(toma.data.pdfIntentos).toBe(1);
    expect(cierre.data.estadoPdf).toBe('GENERADO');
    expect(almacen.objetos.size).toBe(1);
  });

  it('DEF-94: si el logo de la empresa no se puede cargar, no genera el PDF sin logo', async () => {
    const { generador, updateMany, almacen } = preparar(0, {
      cambios: { empresaLogoUrl: '/api/uploads/logos/no-existe-qa.png' },
    });
    await generador.tick();
    expect(almacen.objetos.size).toBe(0);
    expect(updateMany.mock.calls[1][0].data).toMatchObject({ estadoPdf: 'PENDIENTE' });
    expect(updateMany.mock.calls[1][0].data.pdfError).toMatch(/logo/i);
  });

  it('si el proceso murió a mitad varias veces, lo deja en ERROR sin generarlo otra vez', async () => {
    const { generador, updateMany, almacen } = preparar(MAX_INTENTOS_PDF);
    await generador.tick();
    expect(updateMany.mock.calls[1][0].data).toMatchObject({ estadoPdf: 'ERROR' });
    expect(almacen.objetos.size).toBe(0);
  });

  it('si otro proceso lo tomó primero, no lo genera', async () => {
    const { generador, updateMany, almacen } = preparar();
    updateMany.mockResolvedValueOnce({ count: 0 });
    await generador.tick();
    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(almacen.objetos.size).toBe(0);
  });
});

describe('HU-57 descarga del PDF (APO-261)', () => {
  const trabajador: UsuarioSesion = {
    id: 'titular',
    usuario: 'qa',
    email: null,
    empresaId: 'empresa',
    rol: 'TRABAJADOR',
  };
  const codigo = certificadoBase.codigo;

  function servicio(certificado: Record<string, unknown> | null) {
    const almacen = new AlmacenMemoria();
    almacen.objetos.set('clave', Buffer.from('%PDF-1.7 original'));
    const findFirst = jest.fn().mockResolvedValue(certificado);
    const db = { certificado: { findFirst } } as unknown as PrismaService;
    return { findFirst, almacen, pdf: new PdfCertificadoService(db, almacen) };
  }

  it('entrega el PDF al titular si coincide con el hash registrado', async () => {
    const { pdf, findFirst, almacen } = servicio({
      id: 'cert-1',
      estadoPdf: 'GENERADO',
      pdfClave: 'clave',
      pdfSha256: hashPdf(Buffer.from('%PDF-1.7 original')),
      empresaId: 'empresa',
    });
    await expect(pdf.descargar(trabajador, codigo)).resolves.toEqual({
      listo: true,
      pdf: almacen.objetos.get('clave'),
    });
    expect(findFirst.mock.calls[0][0].where).toEqual({
      codigo,
      empresaId: 'empresa',
      usuarioId: 'titular',
    });
  });

  it('no entrega un PDF alterado (CA2)', async () => {
    const { pdf } = servicio({
      id: 'cert-1',
      estadoPdf: 'GENERADO',
      pdfClave: 'clave',
      pdfSha256: 'f'.repeat(64),
      empresaId: 'empresa',
    });
    await expect(pdf.descargar(trabajador, codigo)).rejects.toThrow('integridad');
  });

  it('mientras se genera responde el estado, y 404 si no es suyo', async () => {
    const pendiente = servicio({ estadoPdf: 'PENDIENTE', pdfClave: null });
    await expect(pendiente.pdf.descargar(trabajador, codigo)).resolves.toEqual({
      listo: false,
      estado: 'PENDIENTE',
    });
    const error = servicio({ estadoPdf: 'ERROR', pdfClave: null });
    await expect(error.pdf.descargar(trabajador, codigo)).resolves.toEqual({
      listo: false,
      estado: 'ERROR',
    });
    await expect(servicio(null).pdf.descargar(trabajador, codigo)).rejects.toThrow('no encontrado');
    await expect(
      servicio(null).pdf.descargar({ ...trabajador, rol: 'SUPERVISOR' }, codigo),
    ).rejects.toThrow();
  });
});

describe('HU-57 aviso de certificado sin documento (D3)', () => {
  function tx() {
    return {
      usuario: {
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          empresa: {
            id: 'empresa',
            razonSocial: 'Empresa Demo SAC',
            logoUrl: null,
            colorPrimario: null,
            colorAcento: null,
            firmantesCertificado: [],
          },
        }),
        findMany: jest.fn().mockResolvedValue([{ id: 'admin-1' }, { id: 'admin-2' }]),
      },
      certificado: { create: jest.fn().mockResolvedValue({ codigo: 'nuevo' }) },
      notificacion: { createMany: jest.fn() },
    };
  }
  const entrada = {
    usuarioId: 'ana',
    capacitacionId: 'curso',
    capacitacionTitulo: 'Bloqueo',
    nota: 18,
    aprobadoEn: emitido,
  };

  it('avisa a los administradores activos de la empresa', async () => {
    const t = tx();
    await emitirCertificado(t as never, {
      ...entrada,
      identidad: { nombreCompleto: 'Ana Núñez', tipoDocumento: null, numeroDocumento: null },
    });
    expect(t.usuario.findMany).toHaveBeenCalledWith({
      where: { empresaId: 'empresa', rol: 'ADMINISTRADOR_EMPRESA', activo: true },
      select: { id: true },
    });
    const { data } = t.notificacion.createMany.mock.calls[0][0];
    expect(data).toHaveLength(2);
    expect(data[0]).toMatchObject({
      empresaId: 'empresa',
      usuarioId: 'admin-1',
      tipo: 'CERTIFICADO_SIN_DOCUMENTO',
      titulo: 'Certificado emitido sin documento',
    });
    expect(data[0].mensaje).toContain('Ana Núñez aprobó «Bloqueo»');
  });

  it('con documento no avisa', async () => {
    const t = tx();
    await emitirCertificado(t as never, {
      ...entrada,
      identidad: { nombreCompleto: 'Ana Núñez', tipoDocumento: 'DNI', numeroDocumento: '45678912' },
    });
    expect(t.notificacion.createMany).not.toHaveBeenCalled();
  });
});
