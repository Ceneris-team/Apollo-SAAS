import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { UsuarioSesion } from '../auth/decoradores';
import { PrismaService } from '../prisma/prisma.service';
import { contextoVideoTrabajador, MSJ_SIN_AVANCE } from './avance-video.service';
import { MSJ_SOLO_CONSULTA } from './mis-capacitaciones.service';
import {
  eleccionValida,
  esCorrecta,
  filtroIntento,
  preguntasResueltas,
  type OpcionGuardada,
} from './preguntas-video';

export const MSJ_ELECCION_INVALIDA = 'Selecciona opciones válidas para esta pregunta.';

/**
 * HU-46: preguntas dentro del video del trabajador. El trabajador nunca recibe
 * cuál es la correcta: responde y el servidor corrige, devuelve la explicación y
 * registra cada envío como evento de aprendizaje (CA3).
 */
@Injectable()
export class PreguntasVideoService {
  constructor(private readonly db: PrismaService) {}

  /** CA1: preguntas ancladas al video, sin respuestas, y cuáles ya respondió bien. */
  async listar(s: UsuarioSesion, cursoId: string, capsulaId: string) {
    const c = await contextoVideoTrabajador(this.db, s, cursoId, capsulaId);
    // D4: aprobado o solo consulta: las preguntas no bloquean ni se registran.
    if (!c.registra) return { registra: false, preguntas: [] };
    const [preguntas, resueltas] = await Promise.all([
      this.db.pregunta.findMany({
        where: { capsulaId, capacitacionId: cursoId, segundo: { not: null } },
        orderBy: [{ segundo: 'asc' }, { id: 'asc' }],
        select: { id: true, tipo: true, enunciado: true, opciones: true, segundo: true },
      }),
      preguntasResueltas(this.db, s.id, capsulaId, c.intentoDesde),
    ]);
    return {
      registra: true,
      preguntas: preguntas.map(({ id, tipo, enunciado, opciones, segundo }) => ({
        id,
        tipo,
        enunciado,
        segundo: segundo!,
        // Solo id y texto: el trabajador no recibe cuál es la correcta.
        opciones: (opciones as unknown as OpcionGuardada[]).map(({ id, texto }) => ({
          id,
          texto,
        })),
        resuelta: resueltas.has(id),
      })),
    };
  }

  /**
   * CA2 y CA3: corrige la respuesta, devuelve la explicación (sin revelar la
   * correcta, D2) y registra el envío. Un reintento de red con la misma `clave`
   * devuelve el mismo resultado sin duplicar el evento.
   */
  async responder(
    s: UsuarioSesion,
    cursoId: string,
    capsulaId: string,
    preguntaId: string,
    entrada: { clave: string; opciones: string[] },
  ) {
    const c = await contextoVideoTrabajador(this.db, s, cursoId, capsulaId);
    if (!c.registra)
      throw new ForbiddenException(c.delPuestoActual ? MSJ_SIN_AVANCE : MSJ_SOLO_CONSULTA);
    const pregunta = await this.db.pregunta.findFirst({
      where: { id: preguntaId, capsulaId, capacitacionId: cursoId, segundo: { not: null } },
      select: {
        id: true,
        tipo: true,
        enunciado: true,
        opciones: true,
        explicacion: true,
        segundo: true,
      },
    });
    if (!pregunta) throw new NotFoundException('La pregunta no pertenece a este video.');
    const opciones = pregunta.opciones as unknown as OpcionGuardada[];
    if (!eleccionValida(pregunta.tipo, opciones, entrada.opciones))
      throw new BadRequestException(MSJ_ELECCION_INVALIDA);
    const correcta = esCorrecta(opciones, entrada.opciones);

    return this.db.$transaction(async (tx) => {
      // Serializa los envíos del trabajador a esta pregunta: el número de intento no se repite.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`evento-pregunta:${s.id}:${preguntaId}`}, 0))`;
      const previo = await tx.eventoAprendizaje.findUnique({
        where: { usuarioId_clave: { usuarioId: s.id, clave: entrada.clave } },
        select: { preguntaId: true, correcta: true, numeroIntento: true },
      });
      if (previo) {
        if (previo.preguntaId !== preguntaId)
          throw new ConflictException('Este envío ya se usó en otra pregunta.');
        return {
          correcta: previo.correcta,
          explicacion: pregunta.explicacion,
          numeroIntento: previo.numeroIntento,
        };
      }
      const anteriores = await tx.eventoAprendizaje.count({
        where: {
          usuarioId: s.id,
          preguntaId,
          tipo: 'RESPUESTA_PREGUNTA_VIDEO',
          ...filtroIntento(c.intentoDesde),
        },
      });
      const evento = await tx.eventoAprendizaje.create({
        data: {
          empresaId: c.curso.empresaId,
          usuarioId: s.id,
          capacitacionId: cursoId,
          capsulaId,
          preguntaId,
          tipo: 'RESPUESTA_PREGUNTA_VIDEO',
          clave: entrada.clave,
          opcionesElegidas: [...entrada.opciones].sort(),
          correcta,
          numeroIntento: anteriores + 1,
          segundoVideo: pregunta.segundo,
          versionPreguntas: c.curso.versionPreguntas,
          enunciado: pregunta.enunciado,
        },
        select: { numeroIntento: true },
      });
      return { correcta, explicacion: pregunta.explicacion, numeroIntento: evento.numeroIntento };
    });
  }
}
