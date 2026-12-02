import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { OperacionIa } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { LimitesService } from './limites.service';
import { disponible } from './politica';

/**
 * HU-03: billetera de créditos de IA. Aún no hay funcionalidades de IA: las
 * HUs de generación llamarán a `consumir` antes de invocar al modelo y a
 * `devolver` si la generación falla.
 */
@Injectable()
export class CreditosIaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly limites: LimitesService,
  ) {}

  async costo(operacion: OperacionIa): Promise<number> {
    const fila = await this.prisma.costoOperacionIa.findUnique({ where: { operacion } });
    if (!fila) throw new Error(`Falta el costo en créditos de la operación ${operacion}`);
    return fila.creditos;
  }

  /** Descuenta el costo de la operación o lanza LimiteAlcanzadoException si no alcanza. */
  async consumir(
    empresaId: string,
    operacion: OperacionIa,
    opciones: { usuarioId?: string; referencia?: string; cantidad?: number } = {},
  ) {
    const creditos = (await this.costo(operacion)) * (opciones.cantidad ?? 1);
    // Una operación gratuita no deja movimiento (la BD exige créditos ≠ 0).
    if (creditos === 0) return null;
    return this.limites.conLimite(empresaId, 'CREDITOS_IA', creditos, (tx, estado) =>
      tx.movimientoCreditosIa.create({
        data: {
          empresaId,
          periodo: estado.periodo!,
          operacion,
          creditos,
          usuarioId: opciones.usuarioId ?? null,
          referencia: opciones.referencia ?? null,
        },
        select: { id: true, periodo: true, creditos: true },
      }),
    );
  }

  /** Devuelve los créditos de un consumo (p. ej. la generación falló). Solo una vez. */
  async devolver(movimientoId: string) {
    const m = await this.prisma.movimientoCreditosIa.findUnique({ where: { id: movimientoId } });
    if (!m || m.creditos <= 0) throw new NotFoundException('El consumo de créditos no existe');
    const referencia = `devolucion:${m.id}`;
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${referencia}, 0))`;
      const ya = await tx.movimientoCreditosIa.findFirst({
        where: { empresaId: m.empresaId, referencia },
        select: { id: true },
      });
      if (ya) throw new ConflictException('Los créditos de este consumo ya se devolvieron');
      // En el mismo periodo del consumo: si ya terminó, no afecta al actual.
      return tx.movimientoCreditosIa.create({
        data: {
          empresaId: m.empresaId,
          periodo: m.periodo,
          operacion: m.operacion,
          creditos: -m.creditos,
          usuarioId: m.usuarioId,
          referencia,
        },
        select: { id: true, periodo: true, creditos: true },
      });
    });
  }

  async saldo(empresaId: string) {
    const e = await this.limites.estado(this.prisma, empresaId, 'CREDITOS_IA');
    return {
      periodo: e.periodo!,
      limite: Number(e.limite),
      usados: Number(e.uso),
      disponibles: Number(disponible(e)),
    };
  }
}
