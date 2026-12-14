import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { UsuarioSesion } from '../auth/decoradores';
import {
  asignacionesVigentes,
  filtroCapacitacionTrabajador,
  puestosDelTrabajador,
} from '../capacitaciones/acceso';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { validarAvance, type EstadoAvance, type Fragmento } from './avance-video';
import { MSJ_SOLO_CONSULTA } from './mis-capacitaciones.service';

export const MSJ_AVANCE_RECHAZADO =
  'El avance no coincide con el tiempo de reproducción: solo cuenta lo que realmente viste.';
export const MSJ_SIN_AVANCE = 'Esta capacitación ya no admite avance.';

type FilaAvance = {
  segundo_maximo: number;
  ultimo_reporte_en: Date | null;
  completada_en: Date | null;
};

/**
 * HU-45: avance del trabajador en las cápsulas de video. El servidor es el único
 * que decide cuánto vio: el reproductor solo informa su posición y se acepta si
 * cabe en el tiempo real transcurrido. No existe un «marcar como visto»: el
 * cierre del curso exige este registro (CierreCursoService.finalizar).
 */
@Injectable()
export class AvanceVideoService {
  private readonly log = new Logger(AvanceVideoService.name);

  constructor(private readonly db: PrismaService) {}

  /** Capacitación visible para el trabajador, cápsula de video y si aún puede avanzar. */
  private async contexto(s: UsuarioSesion, cursoId: string, capsulaId: string) {
    if (s.rol !== 'TRABAJADOR' || !s.empresaId) throw new ForbiddenException();
    const puestos = await puestosDelTrabajador(this.db, s);
    if (!puestos) throw new ForbiddenException();
    const curso = await this.db.capacitacion.findFirst({
      where: filtroCapacitacionTrabajador(s, cursoId, puestos),
      select: { id: true, empresaId: true, intentos: true },
    });
    if (!curso) throw new NotFoundException('La capacitación no existe o no tienes acceso.');
    const capsula = await this.db.capsula.findFirst({
      where: { id: capsulaId, capacitacionId: cursoId },
      select: { tipo: true, contenido: true, material: { select: { estado: true } } },
    });
    if (!capsula) throw new NotFoundException('Cápsula no encontrada.');
    if (capsula.tipo !== 'VIDEO' || !capsula.material)
      throw new BadRequestException('Esta cápsula no es de video.');
    if (capsula.material.estado !== 'LISTO')
      throw new BadRequestException('El video todavía no está listo.');
    const [vigente, avanceCurso] = await Promise.all([
      // HU-16: solo se avanza en lo asignado hoy (puesto actual o asignación directa).
      this.db.capacitacion.findFirst({
        where: {
          id: cursoId,
          empresaId: s.empresaId,
          estado: 'PUBLISHED',
          OR: asignacionesVigentes(s.empresaId, s.id, puestos.actual),
        },
        select: { id: true },
      }),
      this.db.avanceCapacitacion.findFirst({
        where: { usuarioId: s.id, capacitacionId: cursoId },
        select: { aprobadoEn: true, completadoEn: true, intentosUsados: true },
      }),
    ]);
    const aprobada = !!avanceCurso?.aprobadoEn;
    const enCurso =
      !aprobada &&
      !avanceCurso?.completadoEn &&
      (avanceCurso?.intentosUsados ?? 0) < curso.intentos;
    const { inicioSeg, finSeg } = capsula.contenido as unknown as Fragmento;
    return {
      curso,
      fragmento: { inicioSeg, finSeg },
      aprobada,
      delPuestoActual: !!vigente,
      registra: !!vigente && enCurso,
    };
  }

  /** Lo que ya vio, para retomar y limitar el adelanto (CA1). */
  async obtener(s: UsuarioSesion, cursoId: string, capsulaId: string) {
    const c = await this.contexto(s, cursoId, capsulaId);
    const fila = await this.db.avanceCapsula.findUnique({
      where: { usuarioId_capsulaId: { usuarioId: s.id, capsulaId } },
      select: { segundoMaximo: true, completadaEn: true },
    });
    // Aprobada: ya vio todo el curso, el repaso es libre.
    const completada = fila?.completadaEn != null || c.aprobada;
    const { inicioSeg, finSeg } = c.fragmento;
    const segundoMaximo = completada
      ? finSeg
      : Math.min(finSeg, Math.max(inicioSeg, fila?.segundoMaximo ?? inicioSeg));
    return { segundoMaximo, completada, registra: c.registra };
  }

  /**
   * CA2: registra la posición informada por el reproductor. Si avanza más de lo
   * que permite el tiempo real transcurrido, responde 422 y no guarda nada.
   */
  async registrar(
    s: UsuarioSesion,
    cursoId: string,
    capsulaId: string,
    segundo: number,
    ahora = new Date(),
  ) {
    const c = await this.contexto(s, cursoId, capsulaId);
    if (!c.registra)
      throw new ForbiddenException(c.delPuestoActual ? MSJ_SIN_AVANCE : MSJ_SOLO_CONSULTA);
    const { fragmento } = c;

    return this.db.$transaction(async (tx) => {
      await tx.avanceCapsula.createMany({
        data: [
          {
            empresaId: c.curso.empresaId,
            usuarioId: s.id,
            capacitacionId: cursoId,
            capsulaId,
            segundoMaximo: fragmento.inicioSeg,
          },
        ],
        skipDuplicates: true,
      });
      // Bloquea la fila: dos pestañas no pueden validar a la vez sobre el mismo máximo.
      const [fila] = await tx.$queryRaw<FilaAvance[]>`
        SELECT segundo_maximo, ultimo_reporte_en, completada_en
        FROM avances_capsula
        WHERE usuario_id = ${s.id}::uuid AND capsula_id = ${capsulaId}::uuid
        FOR UPDATE`;
      if (!fila) throw new NotFoundException('Cápsula no encontrada.');
      const estado: EstadoAvance = {
        segundoMaximo: Number(fila.segundo_maximo),
        ultimoReporteEn: fila.ultimo_reporte_en,
        completadaEn: fila.completada_en,
      };
      const r = validarAvance(estado, fragmento, segundo, ahora);
      if (r.tipo === 'fuera_de_rango')
        throw new BadRequestException('La posición del video no es válida.');
      if (r.tipo === 'rechazado') {
        this.log.warn(
          `Avance de video rechazado: usuario=${s.id} capsula=${capsulaId} ` +
            `informado=${segundo} validado=${r.segundoMaximo}`,
        );
        // Lanzar dentro de la transacción la deshace: el rechazo no deja rastro en la tabla.
        throw new UnprocessableEntityException({
          statusCode: 422,
          message: MSJ_AVANCE_RECHAZADO,
          segundoMaximo: r.segundoMaximo,
        });
      }
      if (estado.completadaEn) return { segundoMaximo: r.segundoMaximo, completada: true };

      await tx.avanceCapsula.update({
        where: { usuarioId_capsulaId: { usuarioId: s.id, capsulaId } },
        data: {
          ultimoReporteEn: ahora,
          ...(r.cambio ? { segundoMaximo: r.segundoMaximo } : {}),
          ...(r.completada ? { completadaEn: ahora } : {}),
        },
      });
      if (estado.ultimoReporteEn === null) await this.marcarIniciado(tx, s.id, cursoId, ahora);
      return { segundoMaximo: r.segundoMaximo, completada: r.completada };
    });
  }

  /** HU-44: ver el primer video cuenta como capacitación iniciada («En curso»). */
  private async marcarIniciado(
    tx: Prisma.TransactionClient,
    usuarioId: string,
    capacitacionId: string,
    ahora: Date,
  ) {
    await tx.avanceCapacitacion.createMany({
      data: [{ usuarioId, capacitacionId, iniciadoEn: ahora }],
      skipDuplicates: true,
    });
    await tx.avanceCapacitacion.updateMany({
      where: { usuarioId, capacitacionId, iniciadoEn: null },
      data: { iniciadoEn: ahora },
    });
  }
}
