import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { ImpactoVigenciaDto, VigenciaCursoDto } from '@apollo/shared/src/dtos/vigencia.dto';
import type { UsuarioSesion } from '../auth/decoradores';
import { hoyEnPeru } from '../fecha-peru';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  consultaVencidas,
  VIGENCIA_MAX_MESES,
  VIGENCIA_MIN_MESES,
  type AprobacionVencida,
} from './vigencia';

export const MSJ_VIGENCIA_INVALIDA = `La vigencia debe ser un número entero de ${VIGENCIA_MIN_MESES} a ${VIGENCIA_MAX_MESES} meses, o quedar vacía si no vence.`;
const MSJ_NO_EXISTE = 'No se encontró la capacitación.';

/** HU-77: vigencia de la capacitación. Solo la gestiona el administrador de la empresa. */
@Injectable()
export class VigenciaService {
  constructor(private readonly db: PrismaService) {}

  private empresa(s: UsuarioSesion) {
    if (s.rol !== 'ADMINISTRADOR_EMPRESA' || !s.empresaId) throw new ForbiddenException();
    return s.empresaId;
  }

  async consultar(s: UsuarioSesion, id: string): Promise<VigenciaCursoDto> {
    const curso = await this.db.capacitacion.findFirst({
      where: { id, empresaId: this.empresa(s) },
      select: { vigenciaMeses: true },
    });
    if (!curso) throw new NotFoundException(MSJ_NO_EXISTE);
    return curso;
  }

  /** Cuántos trabajadores tendrían que recertificarse en cuanto se guarde esa vigencia. */
  async impacto(
    s: UsuarioSesion,
    id: string,
    meses: number,
    ahora = new Date(),
  ): Promise<ImpactoVigenciaDto> {
    if (!Number.isInteger(meses) || meses < VIGENCIA_MIN_MESES || meses > VIGENCIA_MAX_MESES)
      throw new BadRequestException(MSJ_VIGENCIA_INVALIDA);
    await this.consultar(s, id);
    return {
      trabajadoresVencidos: await this.contar(this.db, this.empresa(s), id, meses, ahora),
    };
  }

  /**
   * Guarda la vigencia. Si deja aprobaciones vencidas de inmediato, el administrador
   * debe haber confirmado ese número exacto; si cambió entretanto, no se guarda.
   */
  async guardar(
    s: UsuarioSesion,
    id: string,
    vigenciaMeses: number | null,
    trabajadoresConfirmados = 0,
    ahora = new Date(),
  ): Promise<VigenciaCursoDto> {
    const empresaId = this.empresa(s);
    return this.db.$transaction(async (tx) => {
      // El proceso de recertificación toma FOR SHARE: nunca lee una vigencia a medio cambiar.
      const filas = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM capacitaciones
        WHERE id = ${id}::uuid AND empresa_id = ${empresaId}::uuid FOR UPDATE`;
      if (!filas.length) throw new NotFoundException(MSJ_NO_EXISTE);
      if (vigenciaMeses !== null) {
        const vencidos = await this.contar(tx, empresaId, id, vigenciaMeses, ahora);
        if (vencidos && vencidos !== trabajadoresConfirmados)
          throw new ConflictException(
            `Con esta vigencia ${vencidos === 1 ? '1 trabajador quedaría vencido' : `${vencidos} trabajadores quedarían vencidos`} de inmediato. Revisa el número y confirma.`,
          );
      }
      return tx.capacitacion.update({
        where: { id },
        data: { vigenciaMeses },
        select: { vigenciaMeses: true },
      });
    });
  }

  private async contar(
    db: Pick<Prisma.TransactionClient, '$queryRaw'>,
    empresaId: string,
    cursoId: string,
    meses: number,
    ahora: Date,
  ) {
    const filas = await db.$queryRaw<AprobacionVencida[]>(
      consultaVencidas(empresaId, hoyEnPeru(ahora), { cursoId, meses }),
    );
    return filas.length;
  }
}
