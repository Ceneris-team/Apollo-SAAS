import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  asignacionesVigentes,
  bloquearCursoPublicado,
  puestosDelTrabajador,
} from '../capacitaciones/acceso';
import type { UsuarioSesion } from '../auth/decoradores';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MSJ_SOLO_CONSULTA } from './mis-capacitaciones.service';
import { bloquearIntentoCurso } from './cierre-curso.service';
import {
  esEnvioViejo,
  MAX_BYTES_PUNTO,
  guardadoAvanceSchema,
  puntoVigente,
  unirConGuardado,
} from './punto-guardado';
import { completadasVerificadas, MSJ_CAPSULA_BLOQUEADA, prefijoCompletado } from './orden-capsulas';
import { examenVencido, examenVigente } from './examen-final';
import { opcionesPregunta, registrarEventosRecorrido } from './eventos-recorrido';
import { eleccionValida } from './preguntas-video';

@Injectable()
export class AvanceCursoService {
  constructor(private readonly db: PrismaService) {}

  /**
   * HU-47 CA1: guarda dónde quedó el trabajador (cada 10 s y al salir). Solo en
   * cursos que todavía puede avanzar (HU-16) y en el intento en curso.
   */
  async guardar(s: UsuarioSesion, cursoId: string, cuerpo: unknown, ahora = new Date()) {
    if (s.rol !== 'TRABAJADOR' || !s.empresaId) throw new ForbiddenException();
    // El límite es en bytes del cuerpo UTF-8, no en largo de cadena: un cuerpo con
    // caracteres multibyte tiene más bytes que code units y debe rechazarse igual (DEF-164).
    if (Buffer.byteLength(JSON.stringify(cuerpo ?? null), 'utf8') > MAX_BYTES_PUNTO)
      throw new BadRequestException('El avance enviado es demasiado grande.');
    const entrada = guardadoAvanceSchema.safeParse(cuerpo);
    if (!entrada.success) throw new BadRequestException('El avance enviado no es válido.');
    const { eventos, ...punto } = entrada.data;
    const puestos = await puestosDelTrabajador(this.db, s);
    if (!puestos) throw new ForbiddenException();
    const empresaId = s.empresaId;

    const curso = await this.db.capacitacion.findFirst({
      where: {
        id: cursoId,
        empresaId,
        estado: 'PUBLISHED',
        OR: asignacionesVigentes(empresaId, s.id, puestos.actual),
      },
      select: {
        versionCapsulas: true,
        versionPreguntas: true,
        notaMinima: true,
        intentos: true,
        capsulas: {
          orderBy: [{ orden: 'asc' }, { id: 'asc' }],
          select: { id: true, tipo: true, contenido: true },
        },
      },
    });
    if (!curso) {
      // De un puesto anterior: visible, pero ya no se puede avanzar (HU-16).
      const deAntes = await this.db.avanceCapacitacion.findFirst({
        where: { usuarioId: s.id, capacitacionId: cursoId, capacitacion: { empresaId } },
        select: { id: true },
      });
      if (deAntes) throw new ForbiddenException(MSJ_SOLO_CONSULTA);
      throw new NotFoundException('La capacitación no existe o no tienes acceso.');
    }
    if (`${curso.versionCapsulas}:${curso.versionPreguntas}` !== punto.version)
      throw new ConflictException('El recorrido cambió. Abre nuevamente la capacitación.');

    const identidad = { usuarioId: s.id, capacitacionId: cursoId };
    const capsulas = new Set(curso.capsulas.map(({ id }) => id));
    // Mismo candado que finalizar y reintentar: los guardados de varias pestañas o
    // dispositivos y el cierre del intento no se pisan entre sí.
    const guardado = await this.db.$transaction(async (tx) => {
      await bloquearIntentoCurso(tx, s.id, cursoId);
      const anterior = await tx.avanceCapacitacion.findUnique({
        where: { usuarioId_capacitacionId: identidad },
        select: {
          reiniciadoEn: true,
          completadoEn: true,
          mejorNota: true,
          intentosUsados: true,
          iniciadoEn: true,
          puntoGuardado: true,
          examen: true,
        },
      });
      if (anterior?.reiniciadoEn?.toISOString() !== punto.intento)
        throw new ConflictException('El intento cambió. Abre nuevamente la capacitación.');
      // Ya terminó este intento (o aprobó / agotó intentos): no hay nada que retomar.
      if (
        anterior?.completadoEn ||
        (anterior?.mejorNota ?? -1) >= curso.notaMinima ||
        (anterior?.intentosUsados ?? 0) >= curso.intentos
      )
        return false;
      const previo = puntoVigente(anterior?.puntoGuardado, punto.version, punto.intento);
      const verificadas = await completadasVerificadas(
        tx,
        s,
        cursoId,
        curso.capsulas,
        anterior?.reiniciadoEn,
      );
      const guardadas = new Set(previo?.completadas ?? []);
      const completas = new Set(
        curso.capsulas
          .filter((c) => (c.tipo === 'DIAPOSITIVAS' ? guardadas.has(c.id) : verificadas.has(c.id)))
          .map((c) => c.id),
      );
      const limite = prefijoCompletado(curso.capsulas, completas);
      const actual = curso.capsulas[limite];
      // Una pantalla/diapositiva puede completarse únicamente cuando es la siguiente disponible.
      if (actual?.tipo === 'DIAPOSITIVAS' && punto.completadas.includes(actual.id)) {
        const preguntas = await tx.pregunta.findMany({
          where: { capacitacionId: cursoId, capsulaId: actual.id },
          select: { id: true, tipo: true, opciones: true },
        });
        for (const pregunta of preguntas) {
          const respuesta =
            punto.respuestas[actual.id]?.[pregunta.id] ??
            previo?.respuestas[actual.id]?.[pregunta.id];
          if (
            !eleccionValida(
              pregunta.tipo,
              opcionesPregunta.parse(pregunta.opciones),
              respuesta?.ids ?? [],
            )
          )
            throw new ConflictException(
              'Responde las preguntas de esta pantalla antes de continuar.',
            );
        }
        completas.add(actual.id);
      }
      const siguiente = prefijoCompletado(curso.capsulas, completas);
      const permitidas = new Set(curso.capsulas.slice(0, siguiente + 1).map(({ id }) => id));
      const finalHabilitado = siguiente === curso.capsulas.length;
      const accesible = (id: string) => (id === 'preguntas' ? finalHabilitado : permitidas.has(id));
      if (
        punto.completadas.some((id) =>
          id === 'preguntas' ? !finalHabilitado : capsulas.has(id) && !completas.has(id),
        ) ||
        (punto.seccionId && !accesible(punto.seccionId)) ||
        Object.keys(punto.posiciones).some((id) => capsulas.has(id) && !accesible(id)) ||
        Object.keys(punto.respuestas).some(
          (id) => (id === 'preguntas' || capsulas.has(id)) && !accesible(id),
        ) ||
        eventos?.some((evento) =>
          'capsulaId' in evento ? !accesible(evento.capsulaId) : !finalHabilitado,
        )
      )
        throw new ConflictException(MSJ_CAPSULA_BLOQUEADA);
      if (eventos?.length) {
        await bloquearCursoPublicado(tx, cursoId, empresaId);
        const versionActual = await tx.capacitacion.findUnique({
          where: { id: cursoId },
          select: { versionCapsulas: true, versionPreguntas: true },
        });
        if (
          !versionActual ||
          `${versionActual.versionCapsulas}:${versionActual.versionPreguntas}` !== punto.version
        )
          throw new ConflictException('El recorrido cambió. Abre nuevamente la capacitación.');
        const examen = eventos.some(({ tipo }) => tipo === 'RESPUESTA_PREGUNTA')
          ? examenVigente(anterior?.examen, anterior?.reiniciadoEn, curso.versionPreguntas)
          : null;
        if (examenVencido(examen, new Date()))
          throw new ConflictException('El tiempo de la evaluación final ha vencido.');
        const preguntasExamen = examen?.preguntas.length
          ? await tx.pregunta.findMany({
              where: {
                capacitacionId: cursoId,
                capsulaId: null,
                id: { in: examen.preguntas.map(({ id }) => id) },
              },
              select: { id: true, tipo: true, opciones: true, enunciado: true },
            })
          : [];
        await registrarEventosRecorrido(tx, eventos, {
          ...identidad,
          empresaId,
          ahora,
          version: punto.version,
          versionPreguntas: curso.versionPreguntas,
          intentoDesde: anterior?.reiniciadoEn,
          capsulas: curso.capsulas,
          preguntasExamen,
        });
      }
      if (esEnvioViejo(punto, previo)) return false;
      const unido = unirConGuardado(punto, previo);
      unido.completadas = curso.capsulas.slice(0, siguiente).map(({ id }) => id);
      if (
        finalHabilitado &&
        (punto.completadas.includes('preguntas') || previo?.completadas.includes('preguntas'))
      )
        unido.completadas.push('preguntas');
      const cambios = {
        puntoGuardado: unido as Prisma.InputJsonValue,
        puntoGuardadoEn: ahora,
        // «Mis capacitaciones» muestra el porcentaje con este contador (HU-44).
        capsulasCompletadas: siguiente,
        iniciadoEn: anterior?.iniciadoEn ?? ahora,
      };
      await tx.avanceCapacitacion.upsert({
        where: { usuarioId_capacitacionId: identidad },
        update: cambios,
        create: { ...identidad, ...cambios },
      });
      if (eventos !== undefined) return true;
      // Clientes anteriores a HT-19 solo envían la posición actual.
      const datosComunes = { intento: punto.intento ?? null, version: punto.version };
      const evento = { ...identidad, empresaId, ocurridoEn: ahora };
      const posicionesVistas: Prisma.EventoAprendizajeCreateManyInput[] = [];
      for (const { id, tipo } of curso.capsulas) {
        if (tipo !== 'DIAPOSITIVAS') continue;
        const diapositiva = punto.posiciones[id]?.diapositiva;
        if (diapositiva !== undefined && diapositiva !== previo?.posiciones[id]?.diapositiva)
          posicionesVistas.push({
            ...evento,
            capsulaId: id,
            tipo: 'DIAPOSITIVA_VISTA',
            datos: { ...datosComunes, diapositiva },
          });
      }
      if (posicionesVistas.length)
        await tx.eventoAprendizaje.createMany({ data: posicionesVistas });
      return true;
    });
    if (!guardado) return { guardado: false };
    return { guardado: true, guardadoEn: ahora.toISOString() };
  }
}
