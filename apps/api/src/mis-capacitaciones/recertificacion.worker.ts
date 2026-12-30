import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { bloquearCursoPublicado } from '../capacitaciones/acceso';
import {
  consultaVencidas,
  vencimientoDe,
  type AprobacionVencida,
} from '../capacitaciones/vigencia';
import { bloquearEmisionCertificados } from '../certificados/emision';
import { hoyEnPeru } from '../fecha-peru';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { bloquearIntentoCurso } from './cierre-curso.service';
import { examenSchema } from './examen-final';

/** Se revisa cada hora: el resultado es diario, pero un reinicio no deja días sin procesar. */
const INTERVALO_MS = 60 * 60_000;
const PRIMERA_REVISION_MS = 60_000;
const LOTE = 100;

/**
 * HU-77: reasigna las capacitaciones cuya aprobación venció. Guarda la aprobación
 * vencida en `recertificaciones` y el avance del trabajador empieza de nuevo; los
 * eventos y el certificado anterior no se tocan. Se puede repetir sin duplicar.
 */
@Injectable()
export class RecertificacionWorker implements OnModuleInit, OnModuleDestroy {
  private inicio?: NodeJS.Timeout;
  private timer?: NodeJS.Timeout;
  private ocupado = false;
  private readonly logger = new Logger(RecertificacionWorker.name);

  constructor(private readonly db: PrismaService) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test' || process.env.RECERTIFICACION_WORKER === 'false') return;
    const revisar = () =>
      void this.tick().catch(() =>
        this.logger.error('No se pudieron revisar las capacitaciones vencidas.'),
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

  /** Devuelve cuántas recertificaciones generó. */
  async tick(ahora = new Date()) {
    if (this.ocupado) return 0;
    this.ocupado = true;
    try {
      const empresas = await this.db.withTenantContext(null, true, () =>
        this.db.empresa.findMany({
          where: {
            capacitaciones: { some: { estado: 'PUBLISHED', vigenciaMeses: { not: null } } },
          },
          orderBy: { id: 'asc' },
          select: { id: true },
        }),
      );
      let generadas = 0;
      for (const { id } of empresas) {
        try {
          generadas += await this.procesarEmpresa(id, ahora);
        } catch {
          // El fallo de una empresa no detiene a las demás; se reintenta en la próxima revisión.
          this.logger.error('No se pudo revisar la vigencia de una empresa.');
        }
      }
      return generadas;
    } finally {
      this.ocupado = false;
    }
  }

  procesarEmpresa(empresaId: string, ahora: Date) {
    return this.db.withTenantContext(empresaId, false, async () => {
      const hoy = hoyEnPeru(ahora);
      let generadas = 0;
      let despuesDe: string | undefined;
      for (;;) {
        const lote = await this.db.$queryRaw<AprobacionVencida[]>(
          consultaVencidas(empresaId, hoy, { despuesDe }, LOTE),
        );
        for (const vencida of lote) {
          try {
            if (await this.recertificar(empresaId, vencida, hoy, ahora)) generadas += 1;
          } catch {
            this.logger.warn('Una capacitación vencida no pudo reasignarse; se reintentará.');
          }
        }
        if (lote.length < LOTE) return generadas;
        despuesDe = lote[lote.length - 1].id;
      }
    });
  }

  private recertificar(empresaId: string, vencida: AprobacionVencida, hoy: string, ahora: Date) {
    const { id, usuarioId, capacitacionId } = vencida;
    return this.db.$transaction(async (tx) => {
      // Mismos candados y orden que el cierre del curso.
      await bloquearIntentoCurso(tx, usuarioId, capacitacionId);
      await bloquearCursoPublicado(tx, capacitacionId, empresaId);
      await bloquearEmisionCertificados(tx, empresaId, usuarioId);
      // Otro proceso, una reactivación o un cambio de vigencia pudieron adelantarse.
      const [actual] = await tx.$queryRaw<AprobacionVencida[]>(
        consultaVencidas(empresaId, hoy, { avanceId: id }),
      );
      if (!actual?.vigenciaMeses) return false;
      const avance = await tx.avanceCapacitacion.findUniqueOrThrow({
        where: { id },
        select: {
          aprobadoEn: true,
          mejorNota: true,
          intentosUsados: true,
          certificadoCodigo: true,
          examen: true,
        },
      });
      if (!avance.aprobadoEn || avance.mejorNota === null) return false;
      await tx.recertificacion.create({
        data: {
          empresaId,
          usuarioId,
          capacitacionId,
          aprobadoEn: avance.aprobadoEn,
          nota: avance.mejorNota,
          intentosUsados: avance.intentosUsados,
          certificadoCodigo: avance.certificadoCodigo,
          vigenciaMeses: actual.vigenciaMeses,
          vencioEn: new Date(vencimientoDe(avance.aprobadoEn, actual.vigenciaMeses)),
          creadoEn: ahora,
        },
      });
      const examen = examenSchema.safeParse(avance.examen);
      await tx.avanceCapacitacion.update({
        where: { id },
        data: {
          reiniciadoEn: ahora,
          iniciadoEn: null,
          completadoEn: null,
          aprobadoEn: null,
          mejorNota: null,
          intentosUsados: 0,
          capsulasCompletadas: 0,
          firmaCierre: null,
          certificadoCodigo: null,
          certificadoGanadoEn: null,
          certificadoGanadoNota: null,
          puntoGuardado: Prisma.DbNull,
          puntoGuardadoEn: null,
          examen: Prisma.DbNull,
          examenVenceEn: null,
          // HU-53: la evaluación nueva evita las preguntas que ya vio.
          ...(examen.success
            ? { examenAnterior: examen.data.preguntas.map(({ id: pregunta }) => pregunta) }
            : {}),
        },
      });
      // HU-45: se piden de nuevo los videos completos, como en cualquier intento nuevo.
      await tx.avanceCapsula.deleteMany({ where: { usuarioId, capacitacionId } });
      return true;
    });
  }
}
