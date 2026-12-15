import {
  GatewayTimeoutException,
  Injectable,
  Logger,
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
  urlVerificacionCertificado,
  type CertificadoPdfDatos,
  type FilaReportePdf,
} from './plantillas';

const LIMITE_GENERACION_MS = 8_500;

@Injectable()
export class DocumentosPdfService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DocumentosPdfService.name);
  private navegador: Promise<Browser> | null = null;

  /**
   * Calienta Chromium al arrancar. En producción, si no se puede iniciar, la API no levanta
   * (mejor fallar el despliegue). Fuera de producción solo avisa: la API arranca igual y los
   * PDF responden 503 hasta instalar el navegador (`pnpm --filter api exec playwright install chromium`).
   */
  async onModuleInit() {
    try {
      await this.obtenerNavegador(30_000);
    } catch (error) {
      if (process.env.NODE_ENV === 'production') throw error;
      this.logger.warn(
        'Chromium no está disponible: los PDF fallarán hasta ejecutar `pnpm --filter api exec playwright install chromium`.',
      );
    }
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

  reporte(filas: FilaReportePdf[], pagina: number) {
    const inicio = performance.now();
    return this.generar(plantillaReporte(filas, pagina, new Date()), inicio);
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
