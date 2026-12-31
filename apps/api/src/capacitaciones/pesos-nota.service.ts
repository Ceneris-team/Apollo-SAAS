import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { UsuarioSesion } from '../auth/decoradores';
import { Prisma } from '../generated/prisma/client';
import type { RedondeoNota } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { esConfigurable, filtroCapacitacion } from './acceso';
import {
  actividadesCalificables,
  errorPesos,
  leerPesos,
  repartoSinPesos,
  type PesosNota,
} from './pesos-nota';

/** Lo que hace falta para saber qué actividades califican (también en la revisión del curso). */
export const datosActividades = {
  capsulas: {
    orderBy: [{ orden: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      tipo: true,
      titulo: true,
      revisionesJuego: {
        orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
        take: 1,
        select: { contenido: true },
      },
    },
  },
  preguntas: { select: { capsulaId: true } },
} satisfies Prisma.CapacitacionSelect;

const datosPesos = {
  ...datosActividades,
  id: true,
  titulo: true,
  estado: true,
  notaMinima: true,
  pesosNota: true,
  redondeoNota: true,
  preguntasEvaluacion: true,
} satisfies Prisma.CapacitacionSelect;

/** HU-52: pesos de cada actividad en la nota y regla de redondeo. */
@Injectable()
export class PesosNotaService {
  constructor(private readonly db: PrismaService) {}

  private async curso(tx: Prisma.TransactionClient, s: UsuarioSesion, id: string) {
    const curso = await tx.capacitacion.findFirst({
      where: filtroCapacitacion(s, id),
      select: datosPesos,
    });
    if (!curso) throw new NotFoundException('No se encontró la capacitación.');
    return curso;
  }

  /**
   * HU-12 / DEF-197: para el administrador el curso en revisión sigue configurable;
   * cambiar las preguntas por intento puede descuadrar los pesos y es él quien los
   * corrige antes de publicar. Para el supervisor manda `ESTADOS_EDITABLES`.
   */
  private respuesta(
    curso: Prisma.CapacitacionGetPayload<{ select: typeof datosPesos }>,
    rol: string,
  ) {
    const actividades = actividadesCalificables(
      curso.capsulas,
      curso.preguntas,
      curso.preguntasEvaluacion,
    );
    const pesos = leerPesos(curso.pesosNota);
    return {
      capacitacion: {
        id: curso.id,
        titulo: curso.titulo,
        estado: curso.estado,
        editable: esConfigurable(curso.estado, rol),
      },
      notaMinima: curso.notaMinima,
      redondeo: curso.redondeoNota,
      actividades,
      pesos,
      sinPesos: repartoSinPesos(actividades, curso.preguntasEvaluacion),
      /** Pesos guardados que ya no cuadran con las actividades actuales (p. ej. se agregó un juego). */
      error: pesos ? errorPesos(actividades, pesos) : null,
    };
  }

  async consultar(s: UsuarioSesion, id: string) {
    return this.respuesta(await this.curso(this.db, s, id), s.rol);
  }

  /**
   * CA1: solo se guardan pesos que suman 100 %. `pesos: null` vuelve a la distribución
   * equitativa (todas las preguntas y elementos de juego pesan igual).
   */
  async guardar(
    s: UsuarioSesion,
    id: string,
    dto: { pesos: PesosNota | null; redondeo: RedondeoNota },
  ) {
    const filtro = filtroCapacitacion(s, id);
    return this.db.$transaction(async (tx) => {
      const filas = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM capacitaciones
        WHERE id = ${id}::uuid AND empresa_id = ${filtro.empresaId}::uuid FOR UPDATE`;
      if (!filas.length) throw new NotFoundException('No se encontró la capacitación.');
      const curso = await this.curso(tx, s, id);
      if (!esConfigurable(curso.estado, s.rol))
        throw new ConflictException(
          s.rol === 'ADMINISTRADOR_EMPRESA'
            ? 'Solo puedes cambiar los pesos de capacitaciones en borrador, observadas o en revisión.'
            : 'Solo puedes cambiar los pesos de capacitaciones en borrador u observadas.',
        );
      if (dto.pesos) {
        const error = errorPesos(
          actividadesCalificables(curso.capsulas, curso.preguntas),
          dto.pesos,
        );
        if (error) throw new BadRequestException(error);
      }
      const actualizado = await tx.capacitacion.update({
        where: { id },
        data: { pesosNota: dto.pesos ?? Prisma.DbNull, redondeoNota: dto.redondeo },
        select: datosPesos,
      });
      return this.respuesta(actualizado, s.rol);
    });
  }
}
