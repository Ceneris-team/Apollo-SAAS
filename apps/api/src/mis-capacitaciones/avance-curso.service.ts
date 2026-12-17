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
import { videosConPreguntasPendientes } from './preguntas-video';
import { examenVencido, examenVigente } from './examen-final';
import { registrarEventosRecorrido } from './eventos-recorrido';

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
        capsulas: { select: { id: true, tipo: true, contenido: true } },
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
      // HU-45/HU-46: un video cuenta solo si el servidor lo validó completo y sin
      // preguntas pendientes; lo que diga el navegador no basta.
      const videos = curso.capsulas.filter(({ tipo }) => tipo === 'VIDEO').map(({ id }) => id);
      const videosOk = new Set<string>();
      if (videos.length) {
        const desde = anterior?.reiniciadoEn;
        const [vistos, conPendientes] = await Promise.all([
          tx.avanceCapsula.findMany({
            where: {
              ...identidad,
              capsulaId: { in: videos },
              completadaEn: desde ? { gte: desde } : { not: null },
            },
            select: { capsulaId: true },
          }),
          videosConPreguntasPendientes(tx, s.id, cursoId, desde),
        ]);
        for (const { capsulaId } of vistos)
          if (!conPendientes.has(capsulaId)) videosOk.add(capsulaId);
      }
      const esVideo = new Set(videos);
      const cambios = {
        puntoGuardado: unido as Prisma.InputJsonValue,
        puntoGuardadoEn: ahora,
        // «Mis capacitaciones» muestra el porcentaje con este contador (HU-44).
        capsulasCompletadas: unido.completadas.filter(
          (id) => capsulas.has(id) && (!esVideo.has(id) || videosOk.has(id)),
        ).length,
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
