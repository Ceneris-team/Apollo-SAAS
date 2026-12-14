import { Injectable, Logger } from '@nestjs/common';
import { Prisma, type RecursoLimite } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  creditosDelPeriodo,
  type EstadoLimite,
  LimiteAlcanzadoException,
  periodoIa,
  textoAviso,
  type TipoAviso,
  UMBRAL_BLOQUEO,
  umbralAlcanzado,
} from './politica';

const TIPO_NOTIFICACION = {
  80: 'LIMITE_CERCANO',
  100: 'LIMITE_ALCANZADO',
  [UMBRAL_BLOQUEO]: 'LIMITE_BLOQUEO',
} as const satisfies Record<TipoAviso, string>;

type Db = Prisma.TransactionClient | PrismaService;

/** Estado del límite con el periodo actual (solo CREDITOS_IA). */
export type EstadoConPeriodo = EstadoLimite & { periodo?: string };

/** Las cargas masivas crean miles de filas dentro de la transacción del límite. */
const TIMEOUT_TRANSACCION_MS = 60_000;

/**
 * HU-03: control de límites por empresa. Los límites se leen de la BD en cada
 * acción, así un cambio del superadministrador se aplica de inmediato (CA1).
 */
@Injectable()
export class LimitesService {
  private readonly log = new Logger(LimitesService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Uso y límite efectivo (excepción de la empresa ?? valor del plan). */
  async estado(db: Db, empresaId: string, recurso: RecursoLimite): Promise<EstadoConPeriodo> {
    const empresa = await db.empresa.findUniqueOrThrow({
      where: { id: empresaId },
      select: {
        limiteUsuarios: true,
        limiteAlmacenamientoBytes: true,
        limiteCreditosIa: true,
        limiteSedes: true,
        plan: {
          select: {
            nombre: true,
            maxUsuarios: true,
            maxAlmacenamientoBytes: true,
            creditosIaMensuales: true,
            maxSedes: true,
          },
        },
      },
    });
    const { plan } = empresa;

    if (recurso === 'USUARIOS') {
      const limite = BigInt(empresa.limiteUsuarios ?? plan.maxUsuarios);
      // Cuentan los usuarios activos de todos los roles de la empresa.
      const uso = await db.usuario.count({ where: { empresaId, activo: true } });
      return { recurso, uso: BigInt(uso), limite, ciclo: String(limite), plan: plan.nombre };
    }

    if (recurso === 'SEDES') {
      const limite = BigInt(empresa.limiteSedes ?? plan.maxSedes);
      // DEF-59: cuentan las sedes activas; las inactivas no ocupan cupo.
      const uso = await db.sede.count({ where: { empresaId, activa: true } });
      return { recurso, uso: BigInt(uso), limite, ciclo: String(limite), plan: plan.nombre };
    }

    if (recurso === 'ALMACENAMIENTO') {
      const limite = empresa.limiteAlmacenamientoBytes ?? plan.maxAlmacenamientoBytes;
      // Cuentan los materiales subidos o en subida (reservan su espacio); no los cancelados.
      const { _sum } = await db.materialCapacitacion.aggregate({
        where: { capacitacion: { empresaId }, estado: { not: 'CANCELADO' } },
        _sum: { bytes: true },
      });
      return {
        recurso,
        uso: BigInt(_sum.bytes ?? 0),
        limite,
        ciclo: String(limite),
        plan: plan.nombre,
      };
    }

    const config = await db.configuracionIa.findUnique({ where: { id: 1 } });
    const tipoPeriodo = config?.periodo ?? 'MENSUAL';
    const periodo = periodoIa(tipoPeriodo);
    const limite = BigInt(
      creditosDelPeriodo(empresa.limiteCreditosIa ?? plan.creditosIaMensuales, tipoPeriodo),
    );
    const { _sum } = await db.movimientoCreditosIa.aggregate({
      where: { empresaId, periodo },
      _sum: { creditos: true },
    });
    const uso = BigInt(Math.max(0, _sum.creditos ?? 0));
    // Cambia de periodo o de límite → los avisos se rearman.
    return { recurso, uso, limite, ciclo: `${periodo}:${limite}`, plan: plan.nombre, periodo };
  }

  /**
   * Comprobación rápida sin bloqueo, para rechazar antes de un trabajo caro
   * (p. ej. hashear las contraseñas de una carga masiva). No reemplaza a `conLimite`.
   */
  async verificar(empresaId: string, recurso: RecursoLimite, cantidad: number | bigint) {
    const n = BigInt(cantidad);
    const estado = await this.estado(this.prisma, empresaId, recurso);
    if (estado.uso + n > estado.limite) {
      await this.avisarBloqueo(empresaId, estado);
      throw new LimiteAlcanzadoException(estado, n);
    }
    return estado;
  }

  /**
   * Ejecuta `accion` solo si la empresa tiene cupo para `cantidad` más.
   * Un bloqueo por empresa y recurso serializa las acciones simultáneas, así
   * dos altas a la vez no pueden pasar juntas el límite. Si se bloquea, avisa
   * a los administradores y supervisores (CA2); si se cruza el 80 %, también.
   */
  async conLimite<T>(
    empresaId: string,
    recurso: RecursoLimite,
    cantidad: number | bigint,
    accion: (tx: Prisma.TransactionClient, estado: EstadoConPeriodo) => Promise<T>,
  ): Promise<T> {
    const n = BigInt(cantidad);
    let despues: EstadoLimite | undefined;
    try {
      const resultado = await this.prisma.$transaction(
        async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`limites:${recurso}:${empresaId}`}, 0))`;
          const estado = await this.estado(tx, empresaId, recurso);
          if (estado.uso + n > estado.limite) throw new LimiteAlcanzadoException(estado, n);
          const r = await accion(tx, estado);
          despues = { ...estado, uso: estado.uso + n };
          return r;
        },
        { timeout: TIMEOUT_TRANSACCION_MS },
      );
      if (despues) await this.avisar(empresaId, despues);
      return resultado;
    } catch (error) {
      if (error instanceof LimiteAlcanzadoException) {
        await this.avisarBloqueo(empresaId, error.estado);
      }
      throw error;
    }
  }

  /**
   * Emite el aviso del umbral alcanzado (o `forzar`) una sola vez por ciclo y
   * crea una notificación para cada administrador y supervisor activo.
   * Nunca hace fallar la acción principal: los errores solo se registran.
   */
  async avisar(empresaId: string, estado: EstadoLimite) {
    const umbral = umbralAlcanzado(estado.uso, estado.limite);
    if (umbral) await this.emitir(empresaId, estado, umbral);
  }

  /**
   * CA2 (DEF-24): al bloquear se avisa. Si el uso ya llegó al tope es el aviso
   * «alcanzó su límite»; si no, el de «acción bloqueada», que no consume el del
   * 100 %: ese llega cuando el uso real alcance el límite.
   */
  async avisarBloqueo(empresaId: string, estado: EstadoLimite) {
    if (estado.uso >= estado.limite) await this.emitir(empresaId, estado, 100);
    else await this.emitir(empresaId, estado, UMBRAL_BLOQUEO);
  }

  /** Crea el aviso una sola vez por ciclo y una notificación por destinatario. */
  private async emitir(empresaId: string, estado: EstadoLimite, umbral: TipoAviso) {
    const clave = { empresaId, recurso: estado.recurso, umbral, ciclo: estado.ciclo };
    try {
      const existe = await this.prisma.avisoLimite.findUnique({
        where: { empresaId_recurso_umbral_ciclo: clave },
        select: { id: true },
      });
      if (existe) return;
      const { titulo, mensaje } = textoAviso(estado, umbral);
      await this.prisma.$transaction(async (tx) => {
        const aviso = await tx.avisoLimite.create({
          data: { ...clave, uso: estado.uso, limite: estado.limite },
          select: { id: true },
        });
        const destinatarios = await tx.usuario.findMany({
          where: {
            empresaId,
            activo: true,
            rol: { in: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'] },
          },
          select: { id: true },
        });
        await tx.notificacion.createMany({
          data: destinatarios.map((d) => ({
            empresaId,
            usuarioId: d.id,
            tipo: TIPO_NOTIFICACION[umbral],
            titulo,
            mensaje,
            avisoId: aviso.id,
          })),
        });
      });
    } catch (error) {
      // Otro proceso emitió el mismo aviso a la vez: ya está hecho.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return;
      this.log.error(
        `No se pudo emitir el aviso ${estado.recurso} ${umbral}% de la empresa ${empresaId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
