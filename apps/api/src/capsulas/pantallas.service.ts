import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { UsuarioSesion } from '../auth/decoradores';
import {
  filtroCapacitacion,
  filtroCapacitacionTrabajador,
  puestosDelTrabajador,
} from '../capacitaciones/acceso';
import { PrismaService } from '../prisma/prisma.service';
import { esPantalla } from './politica';

type Opcion = { id: string; texto: string; correcta: boolean };
const preguntasPublicables = {
  orderBy: { orden: 'asc' as const },
  select: { id: true, enunciado: true, tipo: true, opciones: true, explicacion: true },
} as const;

@Injectable()
export class PantallasService {
  constructor(private readonly db: PrismaService) {}

  private async pantalla(s: UsuarioSesion, curso: string, id: string | null) {
    const puestos = s.rol === 'TRABAJADOR' ? await puestosDelTrabajador(this.db, s) : null;
    const capacitacion =
      s.rol === 'TRABAJADOR'
        ? puestos && filtroCapacitacionTrabajador(s, curso, puestos)
        : filtroCapacitacion(s, curso);
    if (!capacitacion) throw new NotFoundException('Pantalla no disponible.');
    if (id === null) {
      const disponible = await this.db.capacitacion.findFirst({
        where: capacitacion,
        select: { id: true, preguntas: { ...preguntasPublicables, where: { capsulaId: null } } },
      });
      if (!disponible) throw new NotFoundException('Práctica no disponible.');
      return {
        titulo: 'Preguntas de práctica',
        contenido: { texto: '' },
        preguntas: disponible.preguntas,
      };
    }
    const capsula = await this.db.capsula.findFirst({
      where: { id, tipo: 'DIAPOSITIVAS', materialId: null, capacitacion },
      select: {
        titulo: true,
        contenido: true,
        preguntas: preguntasPublicables,
      },
    });
    if (!capsula || !esPantalla(capsula.contenido))
      throw new NotFoundException('Pantalla no disponible.');
    return { ...capsula, contenido: capsula.contenido };
  }

  async abrir(s: UsuarioSesion, curso: string, id: string | null) {
    const pantalla = await this.pantalla(s, curso, id);
    return {
      titulo: pantalla.titulo,
      contenido: pantalla.contenido,
      preguntas: pantalla.preguntas.map(({ id, enunciado, tipo, opciones }) => ({
        id,
        enunciado,
        tipo,
        opciones: (opciones as Opcion[]).map(({ id, texto }) => ({ id, texto })),
      })),
    };
  }

  async responder(
    s: UsuarioSesion,
    curso: string,
    id: string | null,
    preguntaId: string,
    ids: string[],
  ) {
    const pantalla = await this.pantalla(s, curso, id);
    const pregunta = pantalla.preguntas.find(({ id }) => id === preguntaId);
    if (!pregunta) throw new NotFoundException('La pregunta no pertenece a esta pantalla.');
    const opciones = pregunta.opciones as Opcion[];
    const elegidas = new Set(ids);
    if (
      !ids.length ||
      elegidas.size !== ids.length ||
      ids.some((id) => !opciones.some((o) => o.id === id)) ||
      (pregunta.tipo !== 'OPCION_MULTIPLE' && ids.length !== 1)
    ) {
      throw new BadRequestException('Selecciona opciones válidas para esta pregunta.');
    }
    const correctas = opciones.filter(({ correcta }) => correcta);
    const correcta =
      ids.length === correctas.length && correctas.every(({ id }) => elegidas.has(id));
    if (s.rol === 'TRABAJADOR' && s.empresaId) {
      await this.db.eventoAprendizaje.create({
        data: {
          empresaId: s.empresaId,
          usuarioId: s.id,
          capacitacionId: curso,
          capsulaId: id,
          preguntaId,
          tipo: 'RESPUESTA_PREGUNTA',
          enunciado: pregunta.enunciado,
          opcionesElegidas: [...ids].sort(),
          correcta,
          datos: { tipoPregunta: pregunta.tipo },
        },
      });
    }
    return {
      correcta,
      respuestas: correctas.map(({ texto }) => texto),
      opcionesCorrectas: correctas.map(({ id }) => id),
      explicacion: pregunta.explicacion,
    };
  }
}
