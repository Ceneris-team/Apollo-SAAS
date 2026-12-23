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
import { DocumentosPdfService } from '../documentos-pdf/documentos-pdf.service';

/** CA1: el PDF debe estar listo antes de 1 minuto desde la aprobación. */
export const META_GENERACION_MS = 60_000;
/** Cada cuánto se revisa la cola: deja margen de sobra dentro de la meta. */
export const INTERVALO_MS = 5_000;
export const MAX_INTENTOS_PDF = 5;
/**
 * DEF-92: la concesión es corta para que, si el proceso muere a mitad, otro
 * worker retome el certificado dentro de la meta de 1 minuto.
 */
export const LEASE_MS = 30_000;
/** Pasado este tiempo, un certificado en ERROR se vuelve a intentar solo. */
export const ESPERA_ERROR_MS = 60_000;
/**
 * Hasta cuándo se reintenta solo un certificado en ERROR. Pasada esta ventana
 * desde la emisión deja de volver a la cola: si lo que falla es permanente (el
 * logo ya no existe, falta la URL pública) el worker no se queda dando vueltas
 * para siempre y hace falta regenerarlo a mano.
 */
export const VENTANA_REINTENTO_ERROR_MS = 24 * 60 * 60_000;
const POR_VUELTA = 40;

/** Espera antes de reintentar: 15 s, 30 s, 60 s, 120 s. */
export const esperaReintento = (intentos: number) => 1_000 * 2 ** Math.max(0, intentos - 1);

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
    private readonly documentosPdf?: DocumentosPdfService,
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
    try {
      const resultados = await Promise.all(
        Array.from({ length: POR_VUELTA }, () => this.siguiente()),
      );
      return resultados.filter(Boolean).length;
    } finally {
      this.ocupado = false;
    }
  }

  private async siguiente() {
    const ahora = new Date();
    const libre = { OR: [{ pdfLeaseHasta: null }, { pdfLeaseHasta: { lt: ahora } }] };
    const pendiente = await this.plataforma(() =>
      this.db.certificado.findFirst({
        // DEF-92: los ERROR también vuelven a la cola cuando vence su espera,
        // pero solo dentro de la ventana de reintento.
        where: {
          AND: [
            {
              OR: [
                { estadoPdf: 'PENDIENTE' as const },
                {
                  estadoPdf: 'ERROR' as const,
                  emitidoEn: { gt: new Date(ahora.getTime() - VENTANA_REINTENTO_ERROR_MS) },
                },
              ],
            },
            libre,
          ],
        },
        orderBy: { emitidoEn: 'asc' },
        select: { id: true, pdfIntentos: true, estadoPdf: true },
      }),
    );
    if (!pendiente) return false;
    const estadoPrevio = pendiente.estadoPdf === 'ERROR' ? 'ERROR' : 'PENDIENTE';
    const reintentoDeError = estadoPrevio === 'ERROR';
    const token = randomUUID();
    const tomado = await this.plataforma(() =>
      this.db.certificado.updateMany({
        where: { id: pendiente.id, estadoPdf: estadoPrevio, ...libre },
        data: {
          pdfLeaseToken: token,
          pdfLeaseHasta: new Date(Date.now() + LEASE_MS),
          // Un ciclo nuevo de reintentos para un ERROR que se recupera.
          pdfIntentos: reintentoDeError ? 1 : { increment: 1 },
        },
      }),
    );
    // Otro proceso lo tomó primero: se sigue con el siguiente.
    if (!tomado.count) return true;
    const intento = reintentoDeError ? 1 : pendiente.pdfIntentos + 1;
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
            pdfLeaseHasta: new Date(Date.now() + ESPERA_ERROR_MS),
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
      const datosPlantilla = {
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
      };
      const pdf = this.documentosPdf
        ? await this.documentosPdf.certificado(certificado.codigo, {
            nombre: certificado.nombreCompleto,
            curso: certificado.capacitacionTitulo,
            fecha: certificado.aprobadoEn.toISOString(),
            nota: certificado.nota,
            empresa: certificado.empresaRazonSocial,
            documento:
              certificado.tipoDocumento && certificado.numeroDocumento
                ? `${certificado.tipoDocumento === 'CE' ? 'Carné de extranjería' : 'DNI'} ${certificado.numeroDocumento}`
                : undefined,
            logoDataUrl: logoPng
              ? `data:image/png;base64,${Buffer.from(logoPng).toString('base64')}`
              : undefined,
            firmas: firmasPdf.map((firma) => ({
              nombre: firma.nombre,
              cargo: firma.cargo,
              imagenDataUrl: firma.imagenPng
                ? `data:image/png;base64,${Buffer.from(firma.imagenPng).toString('base64')}`
                : undefined,
            })),
          })
        : await renderCertificadoPdf(datosPlantilla);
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
            pdfLeaseHasta: new Date(
              Date.now() + (agotado ? ESPERA_ERROR_MS : esperaReintento(intento)),
            ),
          },
        }),
      );
    }
  }
}
