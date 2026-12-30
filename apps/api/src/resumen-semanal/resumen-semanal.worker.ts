import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ResumenSemanalService } from './resumen-semanal.service';

/**
 * Se revisa cada hora: el resumen es semanal (por defecto lunes 08:00 hora de Perú),
 * pero revisar cada hora permite recuperarse de un reinicio y reintentar envíos fallidos
 * hasta el límite configurado sin duplicar los ya aceptados por el proveedor.
 */
const INTERVALO_MS = 60 * 60_000;
const PRIMERA_REVISION_MS = 90_000;

@Injectable()
export class ResumenSemanalWorker implements OnModuleInit, OnModuleDestroy {
  private inicio?: NodeJS.Timeout;
  private timer?: NodeJS.Timeout;
  private ocupado = false;
  private readonly logger = new Logger(ResumenSemanalWorker.name);

  constructor(private readonly servicio: ResumenSemanalService) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test' || process.env.RESUMEN_SEMANAL_WORKER === 'false') return;
    const revisar = () =>
      void this.tick().catch(() =>
        this.logger.error('No se pudo ejecutar el proceso de resumen semanal a supervisores.'),
      );
    this.inicio = setTimeout(revisar, PRIMERA_REVISION_MS);
    this.timer = setInterval(revisar, INTERVALO_MS);
    this.inicio.unref();
    this.timer.unref();
  }

  onModuleDestroy() {
    clearTimeout(this.inicio);
    clearInterval(this.timer);
  }

  async tick(ahora = new Date(), opciones?: { forzarVentana?: boolean }) {
    if (this.ocupado) return null;
    this.ocupado = true;
    try {
      return await this.servicio.procesarCicloSemanal(ahora, opciones);
    } finally {
      this.ocupado = false;
    }
  }
}
