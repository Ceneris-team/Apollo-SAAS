import {
  BadRequestException,
  ForbiddenException,
  Injectable,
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
import { saldoTrasAvance, validarAvance, type EstadoAvance, type Fragmento } from './avance-video';
import { registrarManipulacion } from './manipulacion';
import {
  limitarPorPregunta,
  MARGEN_PREGUNTA_SEG,
  segundoPrimeraPendiente,
} from './preguntas-video';
import { MSJ_SOLO_CONSULTA } from './mis-capacitaciones.service';
import { bloquearIntentoCurso } from './cierre-curso.service';
import { exigirCapsulaDesbloqueada } from './orden-capsulas';

export const MSJ_AVANCE_RECHAZADO =
  'El avance no coincide con el tiempo de reproducción: solo cuenta lo que realmente viste.';
export const MSJ_SIN_AVANCE = 'Esta capacitación ya no admite avance.';

type FilaAvance = {
  segundo_maximo: number;
  ultimo_reporte_en: Date | null;
  completada_en: Date | null;
  saldo_seg: number;
};

/**
 * Capacitación visible para el trabajador, cápsula de video lista y si aún puede
 * avanzar. La comparten el avance del video (HU-45) y sus preguntas (HU-46).
 */
export async function contextoVideoTrabajador(
  db: Pick<
    Prisma.TransactionClient,
    | 'usuario'
    | 'historialPuesto'
    | 'capacitacion'
    | 'capsula'
    | 'avanceCapacitacion'
    | 'intentoJuego'
    | 'avanceCapsula'
    | 'pregunta'
    | 'eventoAprendizaje'
  >,
  s: UsuarioSesion,
  cursoId: string,
  capsulaId: string,
) {
  if (s.rol !== 'TRABAJADOR' || !s.empresaId) throw new ForbiddenException();
  const puestos = await puestosDelTrabajador(db, s);
  if (!puestos) throw new ForbiddenException();
  const curso = await db.capacitacion.findFirst({
    where: filtroCapacitacionTrabajador(s, cursoId, puestos),
    select: { id: true, empresaId: true, intentos: true, versionPreguntas: true },
  });
  if (!curso) throw new NotFoundException('La capacitación no existe o no tienes acceso.');
  const capsula = await db.capsula.findFirst({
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
    db.capacitacion.findFirst({
      where: {
        id: cursoId,
        empresaId: s.empresaId,
        estado: 'PUBLISHED',
        OR: asignacionesVigentes(s.empresaId, s.id, puestos.actual),
      },
      select: { id: true },
    }),
    db.avanceCapacitacion.findFirst({
      where: { usuarioId: s.id, capacitacionId: cursoId },
      select: { aprobadoEn: true, completadoEn: true, intentosUsados: true, reiniciadoEn: true },
    }),
  ]);
  await exigirCapsulaDesbloqueada(db, s, cursoId, capsulaId);
  const aprobada = !!avanceCurso?.aprobadoEn;
  const enCurso =
    !aprobada && !avanceCurso?.completadoEn && (avanceCurso?.intentosUsados ?? 0) < curso.intentos;
  const { inicioSeg, finSeg } = capsula.contenido as unknown as Fragmento;
  return {
    curso,
    fragmento: { inicioSeg, finSeg },
    aprobada,
    delPuestoActual: !!vigente,
    registra: !!vigente && enCurso,
    /** HU-42: inicio del intento vigente; lo anterior no cuenta. */
    intentoDesde: avanceCurso?.reiniciadoEn ?? null,
  };
}

/**
 * HU-45: avance del trabajador en las cápsulas de video. El servidor es el único
 * que decide cuánto vio: el reproductor solo informa su posición y se acepta si
 * cabe en el tiempo real transcurrido. No existe un «marcar como visto»: el
 * cierre del curso exige este registro (CierreCursoService.finalizar).
 */
@Injectable()
export class AvanceVideoService {
  constructor(private readonly db: PrismaService) {}

  private contexto(s: UsuarioSesion, cursoId: string, capsulaId: string) {
    return contextoVideoTrabajador(this.db, s, cursoId, capsulaId);
  }

  /** Lo que ya vio, para retomar y limitar el adelanto (CA1). */
  async obtener(s: UsuarioSesion, cursoId: string, capsulaId: string) {
    const c = await this.contexto(s, cursoId, capsulaId);
    const fila = await this.db.avanceCapsula.findUnique({
      where: { usuarioId_capsulaId: { usuarioId: s.id, capsulaId } },
      select: { segundoMaximo: true, completadaEn: true },
    });
    const { inicioSeg, finSeg } = c.fragmento;
    // Aprobada: ya vio todo el curso, el repaso es libre.
    if (c.aprobada) return { segundoMaximo: finSeg, completada: true, registra: c.registra };
    // HU-46: con preguntas sin responder (p. ej. agregadas al republicar), el video
    // no cuenta como completo y se retoma en la primera pendiente.
    const pendiente = c.registra
      ? await segundoPrimeraPendiente(this.db, s.id, capsulaId, c.intentoDesde)
      : null;
    const completada = fila?.completadaEn != null && pendiente === null;
    let segundoMaximo = completada
      ? finSeg
      : Math.min(finSeg, Math.max(inicioSeg, fila?.segundoMaximo ?? inicioSeg));
    if (pendiente !== null)
      segundoMaximo = Math.max(inicioSeg, Math.min(segundoMaximo, pendiente + MARGEN_PREGUNTA_SEG));
    return { segundoMaximo, completada, registra: c.registra };
  }

  /**
   * CA2: registra la posición informada por el reproductor. Si avanza más de lo
   * que permite el tiempo real transcurrido, responde 422, no reconoce el avance
   * y deja el intento en la auditoría (APO-411).
   */
  async registrar(
    s: UsuarioSesion,
    cursoId: string,
    capsulaId: string,
    segundo: number,
    ahora = new Date(),
  ) {
    if (s.rol !== 'TRABAJADOR' || !s.empresaId) throw new ForbiddenException();
    const r = await this.db.$transaction(async (tx) => {
      await bloquearIntentoCurso(tx, s.id, cursoId);
      const c = await contextoVideoTrabajador(tx, s, cursoId, capsulaId);
      if (!c.registra)
        throw new ForbiddenException(c.delPuestoActual ? MSJ_SIN_AVANCE : MSJ_SOLO_CONSULTA);
      const { fragmento } = c;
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
        SELECT segundo_maximo, ultimo_reporte_en, completada_en, saldo_seg
        FROM avances_capsula
        WHERE usuario_id = ${s.id}::uuid AND capsula_id = ${capsulaId}::uuid
        FOR UPDATE`;
      if (!fila) throw new NotFoundException('Cápsula no encontrada.');
      const estado: EstadoAvance = {
        segundoMaximo: Number(fila.segundo_maximo),
        ultimoReporteEn: fila.ultimo_reporte_en,
        completadaEn: fila.completada_en,
        saldoSeg: Number(fila.saldo_seg),
      };
      // HU-46: sin responder sus preguntas, un video ya completo deja de contar como tal.
      const pendiente = await segundoPrimeraPendiente(tx, s.id, capsulaId, c.intentoDesde);
      const vigente = estado.completadaEn !== null && pendiente === null;
      const r = validarAvance(
        vigente ? estado : { ...estado, completadaEn: null },
        fragmento,
        segundo,
        ahora,
      );
      if (r.tipo === 'fuera_de_rango')
        throw new BadRequestException('La posición del video no es válida.');
      if (r.tipo === 'rechazado') {
        // No se reconoce el avance, pero el reloj del saldo queda en marcha: así un
        // reproductor que se resincroniza puede seguir sumando lo que de verdad ve.
        await tx.avanceCapsula.update({
          where: { usuarioId_capsulaId: { usuarioId: s.id, capsulaId } },
          data: { ultimoReporteEn: ahora, saldoSeg: r.saldoSeg },
        });
        return {
          rechazado: true as const,
          empresaId: c.curso.empresaId,
          segundoMaximo: r.segundoMaximo,
        };
      }
      if (vigente) return { segundoMaximo: r.segundoMaximo, completada: true };
      // HU-46 (CA1): sin responder la pregunta, el avance no pasa de ella ni completa el video.
      const a = limitarPorPregunta(r, estado.segundoMaximo, pendiente);

      await tx.avanceCapsula.update({
        where: { usuarioId_capsulaId: { usuarioId: s.id, capsulaId } },
        data: {
          ultimoReporteEn: ahora,
          saldoSeg: saldoTrasAvance(r.saldoSeg, estado.segundoMaximo, a.segundoMaximo),
          ...(a.cambio ? { segundoMaximo: a.segundoMaximo } : {}),
          ...(a.completada ? { completadaEn: ahora } : {}),
        },
      });
      if (a.cambio || a.completada) {
        await tx.eventoAprendizaje.create({
          data: {
            empresaId: c.curso.empresaId,
            usuarioId: s.id,
            capacitacionId: cursoId,
            capsulaId,
            tipo: 'VIDEO_VISTO',
            ocurridoEn: ahora,
            datos: {
              desde: estado.segundoMaximo,
              hasta: a.segundoMaximo,
              completada: a.completada,
              intento: c.intentoDesde?.toISOString() ?? null,
            },
          },
        });
      }
      // Primer reporte o primer avance real (un rechazo previo pudo arrancar el reloj).
      const primerAvance = a.cambio && estado.segundoMaximo <= fragmento.inicioSeg;
      if (estado.ultimoReporteEn === null || primerAvance)
        await this.marcarIniciado(tx, s.id, cursoId, ahora);
      return { segundoMaximo: a.segundoMaximo, completada: a.completada };
    });
    if (r.rechazado) {
      // Fuera de la transacción: la evidencia queda aunque se responda con error.
      await registrarManipulacion(this.db, {
        empresaId: r.empresaId,
        usuarioId: s.id,
        capacitacionId: cursoId,
        capsulaId,
        tipo: 'AVANCE_VIDEO',
        valorEnviado: segundo,
        avanceValidado: r.segundoMaximo,
        ocurridoEn: ahora,
      });
      throw new UnprocessableEntityException({
        statusCode: 422,
        message: MSJ_AVANCE_RECHAZADO,
        segundoMaximo: r.segundoMaximo,
      });
    }
    return r;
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
