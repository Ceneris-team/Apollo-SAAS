import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { UsuarioSesion } from '../auth/decoradores';
import {
  filtroCapacitacion,
  filtroCapacitacionTrabajador,
  puestosDelTrabajador,
  asignacionesVigentes,
  bloquearCursoPublicado,
} from '../capacitaciones/acceso';
import { PrismaService } from '../prisma/prisma.service';
import { esPantalla } from './politica';
import { bloquearIntentoCurso } from '../mis-capacitaciones/cierre-curso.service';
import { eleccionValida, esCorrecta, filtroIntento } from '../mis-capacitaciones/preguntas-video';
import { exigirCapsulaDesbloqueada } from '../mis-capacitaciones/orden-capsulas';

type Opcion = { id: string; texto: string; correcta: boolean };
type PreguntaPantalla = { tipo: string; opciones: unknown; explicacion: string };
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
    await exigirCapsulaDesbloqueada(this.db, s, curso, id);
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
    entrada: { ids: string[]; clave?: string; version?: string; intento?: string },
  ) {
    const ids = [...entrada.ids].sort();
    const corregir = (pregunta: PreguntaPantalla | undefined) => {
      if (!pregunta) throw new NotFoundException('La pregunta no pertenece a esta pantalla.');
      const opciones = pregunta.opciones as Opcion[];
      if (!eleccionValida(pregunta.tipo, opciones, ids))
        throw new BadRequestException('Selecciona opciones válidas para esta pregunta.');
      const correctas = opciones.filter(({ correcta }) => correcta);
      return {
        correcta: esCorrecta(opciones, ids),
        respuestas: correctas.map(({ texto }) => texto),
        opcionesCorrectas: correctas.map(({ id }) => id),
        explicacion: pregunta.explicacion,
      };
    };
    if (s.rol !== 'TRABAJADOR') {
      const pantalla = await this.pantalla(s, curso, id);
      return corregir(pantalla.preguntas.find(({ id }) => id === preguntaId));
    }
    const empresaId = s.empresaId;
    if (!empresaId || !id) throw new ForbiddenException();
    const puestos = await puestosDelTrabajador(this.db, s);
    if (!puestos) throw new ForbiddenException();
    return this.db.$transaction(async (tx) => {
      await bloquearIntentoCurso(tx, s.id, curso);
      await bloquearCursoPublicado(tx, curso, empresaId);
      const capsula = await tx.capsula.findFirst({
        where: {
          id,
          tipo: 'DIAPOSITIVAS',
          materialId: null,
          capacitacion: {
            id: curso,
            empresaId,
            OR: asignacionesVigentes(empresaId, s.id, puestos.actual),
          },
        },
        select: {
          contenido: true,
          preguntas: { ...preguntasPublicables, where: { id: preguntaId } },
          capacitacion: {
            select: {
              versionPreguntas: true,
              versionCapsulas: true,
              intentos: true,
              notaMinima: true,
            },
          },
        },
      });
      if (!capsula || !esPantalla(capsula.contenido))
        throw new NotFoundException('Pantalla no disponible.');
      await exigirCapsulaDesbloqueada(tx, s, curso, id);
      const pregunta = capsula.preguntas[0];
      const correccion = corregir(pregunta);
      const identidad = { usuarioId: s.id, capacitacionId: curso };
      const avance = await tx.avanceCapacitacion.findUnique({
        where: { usuarioId_capacitacionId: identidad },
        select: { reiniciadoEn: true, completadoEn: true, mejorNota: true, intentosUsados: true },
      });
      const { versionCapsulas, versionPreguntas, notaMinima, intentos } = capsula.capacitacion;
      const version = `${versionCapsulas}:${versionPreguntas}`;
      const intento = avance?.reiniciadoEn?.toISOString();
      if (
        entrada.version !== undefined &&
        (entrada.version !== version || entrada.intento !== intento)
      )
        throw new ConflictException(
          'El recorrido o el intento cambió. Abre nuevamente la capacitación.',
        );
      const clave = entrada.clave ?? randomUUID();
      const filtro = {
        ...identidad,
        empresaId,
        capsulaId: id,
        preguntaId,
        tipo: 'RESPUESTA_PREGUNTA' as const,
        versionPreguntas,
      };
      const previo = await tx.eventoAprendizaje.findUnique({
        where: { usuarioId_clave: { usuarioId: s.id, clave } },
      });
      if (previo) {
        if (
          previo.tipo !== filtro.tipo ||
          previo.capacitacionId !== curso ||
          previo.capsulaId !== id ||
          previo.preguntaId !== preguntaId ||
          previo.versionPreguntas !== versionPreguntas ||
          (avance?.reiniciadoEn && previo.ocurridoEn < avance.reiniciadoEn) ||
          JSON.stringify(previo.opcionesElegidas) !== JSON.stringify(ids)
        )
          throw new ConflictException('Este envío ya se usó en otra respuesta.');
        return { ...correccion, correcta: previo.correcta };
      }
      if (
        avance?.completadoEn ||
        (avance?.mejorNota ?? -1) >= notaMinima ||
        (avance?.intentosUsados ?? 0) >= intentos
      )
        throw new ConflictException('Ya terminaste este intento de la capacitación.');
      const ultimo = await tx.eventoAprendizaje.aggregate({
        where: { ...filtro, ...filtroIntento(avance?.reiniciadoEn) },
        _max: { numeroIntento: true },
      });
      await tx.eventoAprendizaje.create({
        data: {
          ...filtro,
          clave,
          enunciado: pregunta.enunciado,
          opcionesElegidas: ids,
          correcta: correccion.correcta,
          numeroIntento: (ultimo._max.numeroIntento ?? 0) + 1,
          // Usa la hora del envío, ya adquirido el candado del intento.
          ocurridoEn: new Date(),
          datos: { tipoPregunta: pregunta.tipo, version, intento: intento ?? null },
        },
      });
      return correccion;
    });
  }
}
