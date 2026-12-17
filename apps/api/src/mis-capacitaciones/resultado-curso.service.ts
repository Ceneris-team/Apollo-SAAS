import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { ResultadoMiCapacitacionDto } from '@apollo/shared/src/dtos/mis-capacitaciones.dto';
import type { UsuarioSesion } from '../auth/decoradores';
import { PrismaService } from '../prisma/prisma.service';
import { detallePorActividad, leerCalificacion, notaDelIntento } from './detalle-nota';

export const MSJ_SIN_RESULTADO = 'Aún no tienes una nota en esta capacitación.';

/**
 * HU-55: nota del trabajador en una capacitación y el detalle por actividad.
 * La nota mostrada es la del mejor intento, y el detalle es el de ese mismo intento.
 */
@Injectable()
export class ResultadoCursoService {
  constructor(private readonly db: PrismaService) {}

  async resultado(s: UsuarioSesion, cursoId: string): Promise<ResultadoMiCapacitacionDto> {
    if (s.rol !== 'TRABAJADOR' || !s.empresaId) throw new ForbiddenException();
    const identidad = { usuarioId: s.id, capacitacionId: cursoId };
    const avance = await this.db.avanceCapacitacion.findFirst({
      where: {
        ...identidad,
        capacitacion: { empresaId: s.empresaId, estado: 'PUBLISHED' },
      },
      select: {
        mejorNota: true,
        intentosUsados: true,
        capacitacion: {
          select: {
            notaMinima: true,
            intentos: true,
            capsulas: {
              orderBy: [{ orden: 'asc' }, { id: 'asc' }],
              select: { id: true, tipo: true, titulo: true },
            },
            preguntas: { select: { id: true, capsulaId: true } },
          },
        },
      },
    });
    if (!avance || avance.mejorNota === null) throw new NotFoundException(MSJ_SIN_RESULTADO);
    const { capacitacion: curso, mejorNota } = avance;

    // Del más reciente al más antiguo: el primero que alcanzó la mejor nota es el intento que cuenta.
    const eventos = await this.db.eventoAprendizaje.findMany({
      where: { ...identidad, empresaId: s.empresaId, tipo: 'CURSO_CALIFICADO' },
      orderBy: [{ ocurridoEn: 'desc' }, { id: 'desc' }],
      select: { ocurridoEn: true, datos: true },
    });
    const mejor = eventos
      .map(({ ocurridoEn, datos }) => ({ ocurridoEn, calificacion: leerCalificacion(datos) }))
      .find(
        ({ calificacion }) =>
          calificacion && Math.abs(notaDelIntento(calificacion) - mejorNota) < 1e-9,
      );

    return {
      nota: mejorNota,
      notaMinima: curso.notaMinima,
      aprobada: mejorNota >= curso.notaMinima,
      intentosUsados: avance.intentosUsados,
      intentosMaximos: curso.intentos,
      calificadoEn: mejor?.ocurridoEn.toISOString() ?? null,
      actividades: mejor?.calificacion
        ? detallePorActividad(
            mejor.calificacion,
            curso.capsulas,
            new Map(curso.preguntas.map(({ id, capsulaId }) => [id, capsulaId])),
          )
        : [],
    };
  }
}
