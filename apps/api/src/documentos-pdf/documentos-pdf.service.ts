import {
  GatewayTimeoutException,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { chromium, errors, type Browser } from 'playwright';
import { toDataURL } from 'qrcode';
import { performance } from 'node:perf_hooks';
import {
  plantillaCertificado,
  plantillaReporte,
  plantillaHistorialCapacitaciones,
  type AlcanceReportePdf,
  urlVerificacionCertificado,
  type CertificadoPdfDatos,
  type FilaReportePdf,
} from './plantillas';
import type { HistorialCapacitacionesDto } from '@apollo/shared/src/dtos/historial-capacitaciones.dto';

const LIMITE_GENERACION_MS = 8_500;

@Injectable()
export class DocumentosPdfService implements OnModuleInit, OnModuleDestroy {
  private navegador: Promise<Browser> | null = null;

  async onModuleInit() {
    await this.obtenerNavegador(30_000);
  }

  async certificado(codigo: string, datos: CertificadoPdfDatos) {
    const inicio = performance.now();
    const publicUrl = this.urlPublica();
    const url = urlVerificacionCertificado(publicUrl, codigo);
    const qr = await toDataURL(url, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 240,
    });
    return this.generar(plantillaCertificado(datos, codigo, qr, url), inicio);
  }

  async reporte(
    filas: FilaReportePdf[],
    pagina: number,
    alcance: AlcanceReportePdf | null = null,
    empresa = 'Apollo',
  ) {
    const inicio = performance.now();
    const generadoEn = new Date();
    const fecha = generadoEn.toISOString();
    const params = new URLSearchParams({
      pagina: String(pagina),
      fecha,
      empresa,
      ...(alcance?.sede ? { sede: alcance.sede } : {}),
      ...(alcance?.area ? { area: alcance.area } : {}),
    });
    const url = `${this.urlPublica()}/reportes/verificacion?${params.toString()}`;
    const qr = await toDataURL(url, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 220,
    });
    return this.generar(
      plantillaReporte(filas, pagina, generadoEn, alcance, qr, url, empresa),
      inicio,
    );
  }

  async historialCapacitaciones(historial: HistorialCapacitacionesDto) {
    return this.generar(plantillaHistorialCapacitaciones(historial, new Date()), performance.now());
  }

  async onModuleDestroy() {
    const navegador = await this.navegador?.catch(() => null);
    this.navegador = null;
    if (navegador?.isConnected()) await navegador.close();
  }

  private urlPublica() {
    const valor = process.env.PUBLIC_APP_URL?.trim();
    if (!valor) {
      throw new ServiceUnavailableException('Configura PUBLIC_APP_URL para generar certificados.');
    }

    let url: URL;
    try {
      url = new URL(valor);
    } catch (error) {
      throw new ServiceUnavailableException('PUBLIC_APP_URL no es una URL válida.', {
        cause: error,
      });
    }
    if (
      !['https:', 'http:'].includes(url.protocol) ||
      (url.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(url.hostname)) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      throw new ServiceUnavailableException('PUBLIC_APP_URL debe ser el origen público de Apollo.');
    }
    return url.toString().replace(/\/+$/, '');
  }

  private obtenerNavegador(timeout: number) {
    if (!this.navegador) {
      this.navegador = chromium
        .launch({
          headless: true,
          timeout,
          args: ['--no-sandbox', '--disable-dev-shm-usage'],
        })
        .then((navegador) => {
          navegador.on('disconnected', () => {
            this.navegador = null;
          });
          return navegador;
        })
        .catch((error: unknown) => {
          this.navegador = null;
          throw new ServiceUnavailableException(
            'No se pudo iniciar Chromium para generar el PDF.',
            { cause: error },
          );
        });
    }
    return this.navegador;
  }

  private async generar(html: string, inicio: number) {
    const restante = () => {
      const limite = LIMITE_GENERACION_MS - (performance.now() - inicio);
      if (limite <= 0)
        throw new GatewayTimeoutException('La generación del PDF superó 8,5 segundos.');
      return Math.ceil(limite);
    };

    let pagina: Awaited<ReturnType<Browser['newPage']>> | undefined;
    try {
      const navegador = await this.obtenerNavegador(restante());
      pagina = await navegador.newPage();
      await pagina.setContent(html, { waitUntil: 'load', timeout: restante() });
      return await this.conTiempo(
        pagina.pdf({
          format: 'A4',
          landscape: true,
          printBackground: true,
          preferCSSPageSize: true,
        }),
        restante(),
      );
    } catch (error) {
      if (error instanceof errors.TimeoutError)
        throw new GatewayTimeoutException('La generación del PDF excedió el tiempo permitido.', {
          cause: error,
        });
      throw error;
    } finally {
      await pagina?.close();
    }
  }

  private async conTiempo<T>(operacion: Promise<T>, timeout: number) {
    let temporizador: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        operacion,
        new Promise<T>((_, reject) => {
          temporizador = setTimeout(
            () =>
              reject(
                new GatewayTimeoutException('La generación del PDF excedió el tiempo permitido.'),
              ),
            timeout,
          );
        }),
      ]);
    } finally {
      if (temporizador) clearTimeout(temporizador);
    }
  }
}
