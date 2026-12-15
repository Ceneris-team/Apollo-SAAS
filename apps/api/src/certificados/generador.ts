import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { reportarError } from '../observabilidad/reportar';
import { PrismaService } from '../prisma/prisma.service';
import { AlmacenCertificados, clavePdf, hashPdf } from './almacen';
import { ConfiguracionCertificadoService } from './configuracion.service';
import { firmasCertificado } from './emision';
import { cargarLogoPng } from './imagenes';
import { renderCertificadoPdf } from './plantilla';
import { origenVerificacionCertificados, urlVerificacion } from './url-verificacion';

/** CA1: el PDF debe estar listo antes de 1 minuto desde la aprobación. */
export const META_GENERACION_MS = 60_000;
/** Cada cuánto se revisa la cola: deja margen de sobra dentro de la meta. */
export const INTERVALO_MS = 5_000;
export const MAX_INTENTOS_PDF = 5;
const LEASE_MS = 2 * 60_000;
const POR_VUELTA = 10;

/** Espera antes de reintentar: 15 s, 30 s, 60 s, 120 s. */
export const esperaReintento = (intentos: number) => 15_000 * 2 ** Math.max(0, intentos - 1);

/**
 * HU-57 (APO-261): genera el PDF de los certificados emitidos.
 *
 * La fila de `certificados` es la cola durable (como el render de HU-20): se
 * toman las PENDIENTE con una concesión temporal, se arma el PDF con la copia
 * de datos del certificado, se sube a S3 sin poder sobrescribirlo y se marca
 * GENERADO con su hash. Desde ahí el trigger de la BD lo congela.
 */
@Injectable()
export class GeneradorCertificados implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private ocupado = false;
  private readonly logger = new Logger(GeneradorCertificados.name);

  constructor(
    private readonly db: PrismaService,
    private readonly almacen: AlmacenCertificados,
    private readonly configuracion: ConfiguracionCertificadoService,
  ) {}

  onModuleInit() {
    if (!this.almacen.disponible() || process.env.CERTIFICADOS_WORKER === 'false') return;
    if (!origenVerificacionCertificados()) {
      this.logger.warn('Configura una URL pública de certificados. Los PDF quedarán pendientes.');
      return;
    }
    this.timer = setInterval(() => {
      void this.tick().catch((e) => {
        reportarError(e, { etapa: 'certificados_cola' });
        this.logger.error('No se pudo consultar la cola de certificados.');
      });
    }, INTERVALO_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private plataforma<T>(action: () => Promise<T>) {
    return this.db.withTenantContext(null, true, action);
  }

  /** Procesa hasta POR_VUELTA certificados pendientes. Devuelve cuántos tomó. */
  async tick() {
    if (this.ocupado || !origenVerificacionCertificados()) return 0;
    this.ocupado = true;
    let tomados = 0;
    try {
      while (tomados < POR_VUELTA && (await this.siguiente())) tomados++;
      return tomados;
    } finally {
      this.ocupado = false;
    }
  }

  private async siguiente() {
    const ahora = new Date();
    const libre = { OR: [{ pdfLeaseHasta: null }, { pdfLeaseHasta: { lt: ahora } }] };
    const pendiente = await this.plataforma(() =>
      this.db.certificado.findFirst({
        where: { estadoPdf: 'PENDIENTE', ...libre },
        orderBy: { emitidoEn: 'asc' },
        select: { id: true, pdfIntentos: true },
      }),
    );
    if (!pendiente) return false;
    const token = randomUUID();
    const tomado = await this.plataforma(() =>
      this.db.certificado.updateMany({
        where: { id: pendiente.id, estadoPdf: 'PENDIENTE', ...libre },
        data: {
          pdfLeaseToken: token,
          pdfLeaseHasta: new Date(Date.now() + LEASE_MS),
          pdfIntentos: { increment: 1 },
        },
      }),
    );
    // Otro proceso lo tomó primero: se sigue con el siguiente.
    if (!tomado.count) return true;
    const intento = pendiente.pdfIntentos + 1;
    // Concesiones vencidas sin cierre (el proceso murió a mitad) también suman
    // intentos: pasado el máximo se deja en ERROR en vez de reintentar sin fin.
    if (intento > MAX_INTENTOS_PDF) {
      await this.plataforma(() =>
        this.db.certificado.updateMany({
          where: { id: pendiente.id, pdfLeaseToken: token },
          data: {
            estadoPdf: 'ERROR',
            pdfError: 'No se pudo generar el PDF tras varios intentos.',
            pdfLeaseToken: null,
            pdfLeaseHasta: null,
          },
        }),
      );
      reportarError(new Error('Certificado sin PDF tras el máximo de intentos'), {
        etapa: 'certificado_pdf',
        certificado_id: pendiente.id,
        intento,
      });
      return true;
    }
    await this.generar(pendiente.id, token, intento);
    return true;
  }

  private async generar(id: string, token: string, intento: number) {
    const mio = { id, pdfLeaseToken: token };
    const certificado = await this.plataforma(() =>
      this.db.certificado.findUniqueOrThrow({ where: { id } }),
    );
    try {
      const firmas = firmasCertificado.safeParse(certificado.firmas);
      const [logoPng, firmasPdf] = await Promise.all([
        cargarLogoPng(certificado.empresaLogoUrl),
        this.plataforma(() =>
          this.configuracion.firmasConImagen(
            certificado.empresaId,
            firmas.success ? firmas.data : [],
          ),
        ),
      ]);
      const pdf = await renderCertificadoPdf({
        codigo: certificado.codigo,
        urlVerificacion: urlVerificacion(certificado.codigo),
        nombreCompleto: certificado.nombreCompleto,
        tipoDocumento: certificado.tipoDocumento,
        numeroDocumento: certificado.numeroDocumento,
        capacitacionTitulo: certificado.capacitacionTitulo,
        nota: certificado.nota,
        aprobadoEn: certificado.aprobadoEn,
        empresaRazonSocial: certificado.empresaRazonSocial,
        logoPng,
        colorPrimario: certificado.empresaColorPrimario,
        colorAcento: certificado.empresaColorAcento,
        firmas: firmasPdf,
      });
      const clave = clavePdf(certificado.empresaId, certificado.codigo);
      const sha256 = await this.almacen.guardar(clave, pdf, hashPdf(pdf));
      const generadoEn = new Date();
      await this.plataforma(() =>
        this.db.certificado.updateMany({
          where: mio,
          data: {
            estadoPdf: 'GENERADO',
            pdfClave: clave,
            pdfSha256: sha256,
            pdfGeneradoEn: generadoEn,
            pdfError: null,
            pdfLeaseToken: null,
            pdfLeaseHasta: null,
          },
        }),
      );
      const demora = generadoEn.getTime() - certificado.emitidoEn.getTime();
      const detalle = `Certificado ${certificado.codigo} generado en ${Math.round(demora / 1000)} s`;
      if (demora > META_GENERACION_MS) this.logger.warn(`${detalle} (supera la meta de 1 minuto)`);
      else this.logger.log(detalle);
    } catch (error) {
      const agotado = intento >= MAX_INTENTOS_PDF;
      reportarError(error, {
        etapa: 'certificado_pdf',
        certificado_id: id,
        empresa_id: certificado.empresaId,
        intento,
      });
      await this.plataforma(() =>
        this.db.certificado.updateMany({
          where: mio,
          data: {
            estadoPdf: agotado ? 'ERROR' : 'PENDIENTE',
            pdfError: (error instanceof Error ? error.message : String(error)).slice(0, 500),
            pdfLeaseToken: null,
            pdfLeaseHasta: agotado ? null : new Date(Date.now() + esperaReintento(intento)),
          },
        }),
      );
    }
  }
}
