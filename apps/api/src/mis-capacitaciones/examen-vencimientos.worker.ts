import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CierreCursoService } from './cierre-curso.service';
import { puntoVigente } from './punto-guardado';

const INTERVALO_MS = 30_000;
const LOTE = 100;

/** La base de datos conserva el vencimiento aunque se reinicie la API o se cierre el navegador. */
@Injectable()
export class ExamenVencimientosWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private ocupado = false;
  private cursor?: string;
  private readonly logger = new Logger(ExamenVencimientosWorker.name);

  constructor(
    private readonly db: PrismaService,
    private readonly cierre: CierreCursoService,
  ) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test' || process.env.EXAMEN_VENCIMIENTOS_WORKER === 'false')
      return;
    this.timer = setInterval(() => {
      void this.tick().catch(() =>
        this.logger.error('No se pudo consultar los exámenes vencidos.'),
      );
    }, INTERVALO_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async tick(ahora = new Date()) {
    if (this.ocupado) return;
    this.ocupado = true;
    try {
      const candidatos = await this.db.withTenantContext(null, true, () =>
        this.db.avanceCapacitacion.findMany({
          where: {
            completadoEn: null,
            examenVenceEn: { lte: ahora },
            ...(this.cursor ? { id: { gt: this.cursor } } : {}),
            usuario: { rol: 'TRABAJADOR', activo: true },
            capacitacion: { estado: 'PUBLISHED' },
          },
          orderBy: { id: 'asc' },
          take: LOTE,
          select: {
            id: true,
            usuarioId: true,
            capacitacionId: true,
            reiniciadoEn: true,
            puntoGuardado: true,
            capacitacion: {
              select: {
                empresaId: true,
                versionCapsulas: true,
                versionPreguntas: true,
                capsulas: { where: { tipo: 'VIDEO' }, select: { id: true } },
              },
            },
          },
        }),
      );
      for (const a of candidatos) {
        const { empresaId, versionCapsulas, versionPreguntas, capsulas } = a.capacitacion;
        const version = `${versionCapsulas}:${versionPreguntas}`;
        const intento = a.reiniciadoEn?.toISOString();
        const punto = puntoVigente(a.puntoGuardado, version, intento);
        // Los videos se verifican nuevamente en finalizar; las demás secciones
        // deben constar en el progreso ya guardado, jamás se inventan respuestas.
        const secciones = [
          ...new Set([
            ...(punto?.completadas.filter((id) => id !== 'preguntas') ?? []),
            ...capsulas.map(({ id }) => id),
          ]),
        ];
        try {
          await this.db.withTenantContext(empresaId, false, () =>
            this.cierre.finalizar(
              { id: a.usuarioId, empresaId, rol: 'TRABAJADOR', email: null, usuario: '' },
              a.capacitacionId,
              { version, intento, secciones, respuestas: {} },
              true,
            ),
          );
        } catch {
          // Puede haber cambiado el recorrido, la asignación o el intento mientras
          // se procesaba. La operación normal valida todo de nuevo bajo candado.
          this.logger.warn('Un examen vencido no pudo cerrarse; se revisará nuevamente.');
        }
      }
      this.cursor = candidatos.length === LOTE ? candidatos[candidatos.length - 1].id : undefined;
    } finally {
      this.ocupado = false;
    }
  }
}
