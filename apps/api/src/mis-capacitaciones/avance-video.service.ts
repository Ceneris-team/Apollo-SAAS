import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { UsuarioSesion } from '../auth/decoradores';
import { filtroCapacitacionTrabajador, puestosDelTrabajador } from '../capacitaciones/acceso';
import { firmarVideoCapsula } from '../capsulas/video.service';
import type { Prisma } from '../generated/prisma/client';
import { AlmacenMaterial } from '../materiales/almacen';
import { PrismaService } from '../prisma/prisma.service';
import { validarAvance, type EstadoAvance, type Fragmento } from './avance-video';
import { MSJ_SOLO_CONSULTA } from './mis-capacitaciones.service';
import { estadoDe, puedeContinuar } from './politica';

export const MSJ_AVANCE_RECHAZADO =
  'El avance no coincide con el tiempo de reproducción: solo cuenta lo que realmente viste.';
export const MSJ_SIN_AVANCE = 'Esta capacitación ya no admite avance.';

type FilaAvance = {
  segundo_maximo: number;
  ultimo_reporte_en: Date | null;
  completada_en: Date | null;
};

/**
 * HU-45: reproductor de video del trabajador. El servidor es el único que decide
 * cuánto vio: el cliente solo informa su posición y se acepta si cabe en el
 * tiempo real transcurrido. No existe un «marcar como visto».
 */
@Injectable()
export class AvanceVideoService {
  private readonly log = new Logger(AvanceVideoService.name);

  constructor(
    private readonly db: PrismaService,
    private readonly almacen: AlmacenMaterial,
  ) {}

  /** Capacitación visible para el trabajador y cápsula de video lista. */
  private async contexto(s: UsuarioSesion, cursoId: string, capsulaId: string) {
    if (s.rol !== 'TRABAJADOR' || !s.empresaId) throw new ForbiddenException();
    const puestos = await puestosDelTrabajador(this.db, s);
    if (!puestos) throw new ForbiddenException();
    const curso = await this.db.capacitacion.findFirst({
      where: filtroCapacitacionTrabajador(s, cursoId, puestos),
      select: {
        id: true,
        empresaId: true,
        notaMinima: true,
        intentos: true,
        asignaciones: { select: { puestoId: true } },
      },
    });
    if (!curso) throw new NotFoundException('La capacitación no existe o no tienes acceso.');
    const capsula = await this.db.capsula.findFirst({
      where: { id: capsulaId, capacitacionId: cursoId },
      include: { material: { select: { claveS3: true, estado: true, extension: true } } },
    });
    if (!capsula) throw new NotFoundException('Cápsula no encontrada.');
    if (capsula.tipo !== 'VIDEO' || !capsula.material)
      throw new BadRequestException('Esta cápsula no es de video.');
    if (capsula.material.estado !== 'LISTO')
      throw new BadRequestException('El video todavía no está listo.');
    const avanceCurso = await this.db.avanceCapacitacion.findFirst({
      where: { usuarioId: s.id, capacitacionId: cursoId },
      select: {
        capsulasCompletadas: true,
        mejorNota: true,
        intentosUsados: true,
        iniciadoEn: true,
      },
    });
    const estado = estadoDe(avanceCurso, curso.notaMinima, curso.intentos);
    const delPuestoActual =
      puestos.actual !== null && curso.asignaciones.some((a) => a.puestoId === puestos.actual);
    const { inicioSeg, finSeg } = capsula.contenido as unknown as Fragmento;
    return {
      curso,
      capsula,
      material: capsula.material,
      fragmento: { inicioSeg, finSeg },
      estado,
      delPuestoActual,
      registra: puedeContinuar(delPuestoActual, estado),
    };
  }

  /** URL firmada del video y lo que ya vio, para retomar y limitar el adelanto (CA1). */
  async obtener(s: UsuarioSesion, cursoId: string, capsulaId: string) {
    const c = await this.contexto(s, cursoId, capsulaId);
    const fila = await this.db.avanceCapsula.findUnique({
      where: { usuarioId_capsulaId: { usuarioId: s.id, capsulaId } },
      select: { segundoMaximo: true, completadaEn: true },
    });
    // Aprobada: ya vio todo el curso, el repaso es libre.
    const completada = fila?.completadaEn != null || c.estado === 'APROBADA';
    const { inicioSeg, finSeg } = c.fragmento;
    const segundoMaximo = completada
      ? finSeg
      : Math.min(finSeg, Math.max(inicioSeg, fila?.segundoMaximo ?? inicioSeg));
    return {
      ...(await firmarVideoCapsula(this.almacen, c.capsula, c.material)),
      avance: { segundoMaximo, completada, registra: c.registra },
    };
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

      const primerReporte = estado.ultimoReporteEn === null;
      const recienCompletada = r.completada;
      await tx.avanceCapsula.update({
        where: { usuarioId_capsulaId: { usuarioId: s.id, capsulaId } },
        data: {
          ultimoReporteEn: ahora,
          ...(r.cambio ? { segundoMaximo: r.segundoMaximo } : {}),
          ...(recienCompletada ? { completadaEn: ahora } : {}),
        },
      });
      if (primerReporte || recienCompletada)
        await this.actualizarAvanceCurso(tx, s.id, cursoId, ahora, recienCompletada);
      return { segundoMaximo: r.segundoMaximo, completada: r.completada };
    });
  }

  /** Marca el curso como iniciado y recalcula las cápsulas completadas (HU-44). */
  private async actualizarAvanceCurso(
    tx: Prisma.TransactionClient,
    usuarioId: string,
    capacitacionId: string,
    ahora: Date,
    recontar: boolean,
  ) {
    await tx.avanceCapacitacion.createMany({
      data: [{ usuarioId, capacitacionId, iniciadoEn: ahora }],
      skipDuplicates: true,
    });
    // Serializa el conteo: dos cápsulas completadas a la vez no se pisan el total.
    await tx.$queryRaw`
      SELECT id FROM avances_capacitacion
      WHERE usuario_id = ${usuarioId}::uuid AND capacitacion_id = ${capacitacionId}::uuid
      FOR UPDATE`;
    const completadas = recontar
      ? await tx.avanceCapsula.count({
          where: { usuarioId, capacitacionId, completadaEn: { not: null } },
        })
      : undefined;
    await tx.avanceCapacitacion.updateMany({
      where: { usuarioId, capacitacionId, iniciadoEn: null },
      data: { iniciadoEn: ahora },
    });
    if (completadas !== undefined)
      await tx.avanceCapacitacion.updateMany({
        where: { usuarioId, capacitacionId },
        data: { capsulasCompletadas: completadas },
      });
  }
}
