import {
  BadRequestException,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Injectable,
  NotFoundException,
  Param,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { idsEvaluacionRegistrada, z } from '@apollo/schemas';
import { Publico, Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import {
  asignacionesVigentes,
  bloquearCursoPublicado,
  puestosDelTrabajador,
} from '../capacitaciones/acceso';
import { datosEstadoCertificado, estadoCertificado } from '../capacitaciones/vigencia';
import {
  bloquearEmisionCertificados,
  emitirCertificado,
  firmasCertificado,
  firmasDelCurso,
  identidadVerificada,
} from '../certificados/emision';
import { origenVerificacionCertificados, urlVerificacion } from '../certificados/url-verificacion';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { recalcularNotaDesdeEvento } from './nota-eventos';
import { leerCalificacion, notaDelIntento } from './detalle-nota';
import {
  eleccionValida,
  esCorrecta,
  filtroIntento,
  videosConPreguntasPendientes,
} from './preguntas-video';
import {
  eventosRecorridoSchema,
  opcionesPregunta,
  registrarEventosRecorrido,
} from './eventos-recorrido';
import {
  ACTIVIDAD_EVALUACION,
  leerPesos,
  notaSobreVeinte,
  pesosDelIntento,
} from '../capacitaciones/pesos-nota';
import {
  examenSchema,
  examenVigente,
  examenVencido,
  preguntasAnteriores,
  sortearExamen,
  type ExamenFinal,
} from './examen-final';
import { fechaHoraPeru, reintentoDisponibleDesde } from './politica';
import { puntoVigente } from './punto-guardado';

/**
 * HU-54: quién abre el intento nuevo. TRABAJADOR: reintenta tras desaprobar
 * (respeta intentos y espera). REACTIVAR: el administrador reinicia el curso con
 * todos los intentos. ADICIONAL: el administrador habilita un intento más a quien
 * los agotó, conservando su mejor nota.
 */
type ModoReinicio = 'TRABAJADOR' | 'REACTIVAR' | 'ADICIONAL';

const cierreSchema = z
  .object({
    version: z.string().regex(/^\d+:\d+$/),
    intento: z.string().datetime().optional(),
    secciones: z.array(z.string().uuid()).max(1500),
    respuestas: z.record(z.string().uuid(), z.array(z.string().min(1).max(80)).min(1).max(24)),
    eventos: eventosRecorridoSchema.optional(),
  })
  .strict();
export const MSJ_VIDEOS_PENDIENTES = 'Aún faltan videos por ver completos.';
const datosCertificado = z.object({ nombre: z.string(), curso: z.string(), fecha: z.string() });
const notaCertificado = z.number().min(0).max(20);
const documentoCertificado = datosCertificado.extend({
  nota: notaCertificado.optional(),
  firmas: z
    .array(
      z.object({
        nombre: z.string().min(1),
        cargo: z.string().min(1).optional(),
        imagenUrl: z
          .union([
            z.string().regex(/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/),
            z
              .string()
              .url()
              .regex(/^https?:\/\//i),
          ])
          .optional(),
      }),
    )
    // Los certificados emitidos antes de HU-56 pueden conservar tres firmas.
    .max(3)
    .optional(),
});
export const MSJ_PREGUNTAS_VIDEO_PENDIENTES = 'Aún faltan preguntas del video por responder.';
export const MSJ_JUEGOS_PENDIENTES = 'Aún faltan minijuegos por completar.';
export const MSJ_EXAMEN_PENDIENTE = 'Abre nuevamente la evaluación final para responderla.';
const MSJ_DIAPOSITIVAS_PENDIENTES =
  'Completa las diapositivas y pantallas antes de abrir la evaluación.';
const MSJ_PREGUNTAS_PANTALLA_PENDIENTES =
  'Responde las preguntas de las pantallas antes de abrir la evaluación.';
const fallosSchema = z.object({ review: z.array(z.object({ itemId: z.string() })) });
const opcionesSchema = opcionesPregunta;

type CapsulaCurso = { id: string; tipo: string };

/**
 * HU-45: minijuegos calificados y videos validados en el intento actual (lo que
 * el servidor puede comprobar). Falla si falta algún video, alguna pregunta de
 * video (HU-46) o algún minijuego. HU-53: abrir la evaluación final exige lo mismo.
 */
async function actividadesVerificadas(
  tx: Prisma.TransactionClient,
  s: UsuarioSesion,
  cursoId: string,
  capsulas: readonly CapsulaCurso[],
  reiniciadoEn: Date | null | undefined,
) {
  const juegos = capsulas.filter(({ tipo }) => tipo === 'JUEGO');
  const intentos = juegos.length
    ? await tx.intentoJuego.findMany({
        where: {
          usuarioId: s.id,
          empresaId: s.empresaId!,
          ...(reiniciadoEn ? { completadoEn: { gte: reiniciadoEn } } : {}),
          revision: { capsulaId: { in: juegos.map(({ id }) => id) }, estado: 'PUBLISHED' },
        },
        orderBy: [{ completadoEn: 'desc' }, { id: 'desc' }],
        select: {
          id: true,
          resultado: true,
          revision: { select: { capsulaId: true, contenido: true } },
        },
      })
    : [];
  // HU-45 (CA2): un video cuenta solo si el servidor validó que se vio completo;
  // incluirlo en `secciones` no basta.
  const videos = capsulas.filter(({ tipo }) => tipo === 'VIDEO');
  const videosVistos = videos.length
    ? new Set(
        (
          await tx.avanceCapsula.findMany({
            where: {
              usuarioId: s.id,
              capacitacionId: cursoId,
              capsulaId: { in: videos.map(({ id }) => id) },
              completadaEn: reiniciadoEn ? { gte: reiniciadoEn } : { not: null },
            },
            select: { capsulaId: true },
          })
        ).map(({ capsulaId }) => capsulaId),
      )
    : new Set<string>();
  if (videos.some(({ id }) => !videosVistos.has(id)))
    throw new ConflictException(MSJ_VIDEOS_PENDIENTES);
  // HU-46: un video con preguntas sin responder bien en este intento no cuenta como visto.
  const conPendientes = videos.length
    ? await videosConPreguntasPendientes(tx, s.id, cursoId, reiniciadoEn)
    : new Set<string>();
  if (videos.some(({ id }) => conPendientes.has(id)))
    throw new ConflictException(MSJ_PREGUNTAS_VIDEO_PENDIENTES);
  if (juegos.some(({ id }) => !intentos.some(({ revision }) => revision.capsulaId === id)))
    throw new ConflictException(MSJ_JUEGOS_PENDIENTES);
  return intentos;
}

export { notaSobreVeinte };

@Injectable()
export class CierreCursoService {
  constructor(private readonly db: PrismaService) {}

  async reintentar(s: UsuarioSesion, cursoId: string) {
    if (s.rol !== 'TRABAJADOR' || !s.empresaId) throw new ForbiddenException();
    return this.reiniciar(this.db, s.empresaId, cursoId, s.id, 'TRABAJADOR');
  }

  private empresaGestionada(s: UsuarioSesion, empresaId?: string) {
    const empresa = s.rol === 'SUPERADMIN' ? empresaId : s.empresaId;
    if (!empresa || !['ADMINISTRADOR_EMPRESA', 'SUPERADMIN'].includes(s.rol))
      throw new ForbiddenException();
    return empresa;
  }

  async reactivar(s: UsuarioSesion, cursoId: string, usuarioId: string, empresaId?: string) {
    return this.reiniciar(
      this.db,
      this.empresaGestionada(s, empresaId),
      cursoId,
      usuarioId,
      'REACTIVAR',
    );
  }

  /** HU-54 CA2: un intento más para quien agotó los suyos sin aprobar. */
  async habilitarIntento(s: UsuarioSesion, cursoId: string, usuarioId: string, empresaId?: string) {
    return this.reiniciar(
      this.db,
      this.empresaGestionada(s, empresaId),
      cursoId,
      usuarioId,
      'ADICIONAL',
    );
  }

  async reemitir(s: UsuarioSesion, cursoId: string, usuarioId: string, empresaId?: string) {
    const empresa = this.empresaGestionada(s, empresaId);
    return this.db.$transaction(async (tx) => {
      await bloquearIntentoCurso(tx, usuarioId, cursoId);
      await bloquearCursoPublicado(tx, cursoId, empresa);
      const avance = await tx.avanceCapacitacion.findFirst({
        where: {
          usuarioId,
          capacitacionId: cursoId,
          capacitacion: { empresaId: empresa },
          usuario: { empresaId: empresa, rol: 'TRABAJADOR' },
          aprobadoEn: { not: null },
        },
        select: { id: true, certificado: true },
      });
      const anterior = avance?.certificado;
      if (!anterior || !avance)
        throw new NotFoundException(
          'El trabajador no tiene un certificado aprobado para reemitir.',
        );
      const firmas = await firmasDelCurso(tx, empresa, cursoId);
      if (!firmas.length)
        throw new ConflictException(
          'Asigna y guarda al menos una firma en la configuración del curso.',
        );
      if (
        isDeepStrictEqual(
          firmasCertificado.parse(firmas),
          firmasCertificado.safeParse(anterior.firmas).data,
        )
      )
        return { codigo: anterior.codigo, reemitido: false };

      const identidad = await identidadVerificada(tx, empresa, usuarioId);
      if (!identidad) {
        throw new ConflictException(
          'Verifica la identidad del trabajador antes de reemitir el certificado.',
        );
      }
      if (
        identidad.nombreCompleto !== anterior.nombreCompleto ||
        identidad.tipoDocumento !== anterior.tipoDocumento ||
        identidad.numeroDocumento !== anterior.numeroDocumento
      ) {
        throw new ConflictException(
          'Los datos verificados difieren de los del certificado original.',
        );
      }
      const certificado = await tx.certificado.create({
        data: {
          codigo: randomUUID(),
          reemplazaCodigo: anterior.codigo,
          empresaId: anterior.empresaId,
          usuarioId: anterior.usuarioId,
          capacitacionId: anterior.capacitacionId,
          nombreCompleto: anterior.nombreCompleto,
          tipoDocumento: anterior.tipoDocumento,
          numeroDocumento: anterior.numeroDocumento,
          capacitacionTitulo: anterior.capacitacionTitulo,
          nota: anterior.nota,
          aprobadoEn: anterior.aprobadoEn,
          empresaRazonSocial: anterior.empresaRazonSocial,
          empresaLogoUrl: anterior.empresaLogoUrl,
          empresaColorPrimario: anterior.empresaColorPrimario,
          empresaColorAcento: anterior.empresaColorAcento,
          plantillaVersion: anterior.plantillaVersion,
          firmas,
        },
        select: { codigo: true },
      });
      await tx.avanceCapacitacion.update({
        where: { id: avance.id },
        data: { certificadoCodigo: certificado.codigo },
      });
      return { codigo: certificado.codigo, reemitido: true };
    });
  }

  async trabajadores(s: UsuarioSesion, cursoId: string, texto: string, empresaId?: string) {
    const empresa = this.empresaGestionada(s, empresaId);
    const curso = await this.db.capacitacion.findFirst({
      where: { id: cursoId, empresaId: empresa, estado: 'PUBLISHED' },
      select: { intentos: true, asignaciones: { select: { puestoId: true } } },
    });
    if (!curso) throw new NotFoundException('No se encontró el curso publicado.');
    const q = texto.trim().slice(0, 100);
    const campos = ['nombres', 'apellidos', 'usuario'] as const;
    const usuarios = await this.db.usuario.findMany({
      where: {
        empresaId: empresa,
        activo: true,
        rol: 'TRABAJADOR',
        AND: q
          .split(/\s+/)
          .filter(Boolean)
          .map((palabra) => ({
            OR: campos.map((campo) => ({ [campo]: { contains: palabra, mode: 'insensitive' } })),
          })),
        OR: [
          { puestoId: { in: curso.asignaciones.map(({ puestoId }) => puestoId) } },
          { cursosAsignados: { some: { empresaId: empresa, capacitacionId: cursoId } } },
        ],
      },
      orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }, { id: 'asc' }],
      take: 31,
      select: {
        id: true,
        nombres: true,
        apellidos: true,
        usuario: true,
        avances: {
          where: { capacitacionId: cursoId },
          select: { intentosUsados: true, completadoEn: true, aprobadoEn: true },
          take: 1,
        },
      },
    });
    return {
      masResultados: usuarios.length > 30,
      trabajadores: usuarios.slice(0, 30).map(({ avances, ...usuario }) => {
        const avance = avances[0];
        return {
          ...usuario,
          intentosUsados: avance?.intentosUsados ?? 0,
          intentosMaximos: curso.intentos,
          estado: avance?.aprobadoEn
            ? 'Aprobado'
            : (avance?.intentosUsados ?? 0) >= curso.intentos
              ? 'Sin intentos'
              : avance?.completadoEn
                ? 'Evaluado'
                : 'Disponible',
        };
      }),
    };
  }

  async resultados(s: UsuarioSesion, cursoId: string, pagina: number, empresaId?: string) {
    const empresa = this.empresaGestionada(s, empresaId);
    const tamano = 30;
    return this.db.$transaction(async (tx) => {
      const curso = await tx.capacitacion.findFirst({
        where: {
          id: cursoId,
          empresaId: empresa,
          OR: [{ estado: 'PUBLISHED' }, { publicadaEn: { not: null } }],
        },
        select: { notaMinima: true },
      });
      if (!curso) throw new NotFoundException('No se encontró el curso publicado.');
      const where: Prisma.AvanceCapacitacionWhereInput = {
        capacitacionId: cursoId,
        usuario: { empresaId: empresa, rol: 'TRABAJADOR' },
        mejorNota: { not: null },
        OR: [
          { completadoEn: { not: null } },
          { intentosUsados: { gt: 0 } },
          { aprobadoEn: { not: null } },
        ],
      };
      const resumen = await tx.avanceCapacitacion.aggregate({
        where,
        _count: { _all: true, aprobadoEn: true },
        _avg: { mejorNota: true },
      });
      const total = resumen._count._all;
      const paginas = Math.max(1, Math.ceil(total / tamano));
      const actual = Math.min(paginas, Math.max(1, pagina));
      const filas = await tx.avanceCapacitacion.findMany({
        where,
        orderBy: [{ completadoEn: { sort: 'desc', nulls: 'last' } }, { id: 'asc' }],
        skip: (actual - 1) * tamano,
        take: tamano,
        select: {
          usuario: { select: { id: true, nombres: true, apellidos: true, usuario: true } },
          mejorNota: true,
          intentosUsados: true,
          completadoEn: true,
          aprobadoEn: true,
          certificadoCodigo: true,
        },
      });
      return {
        total,
        aprobados: resumen._count.aprobadoEn,
        promedio: resumen._avg.mejorNota,
        notaMinima: curso.notaMinima,
        pagina: actual,
        paginas,
        trabajadores: filas.map(({ usuario, completadoEn, aprobadoEn, ...resultado }) => ({
          ...usuario,
          ...resultado,
          aprobado: !!aprobadoEn,
          certificadoRetenido: !!aprobadoEn && !resultado.certificadoCodigo,
          completadoEn: (completadoEn ?? aprobadoEn)?.toISOString() ?? null,
        })),
      };
    });
  }

  private async reiniciar(
    db: PrismaService,
    empresaId: string,
    cursoId: string,
    usuarioId: string,
    modo: ModoReinicio,
  ) {
    const administrado = modo === 'REACTIVAR';
    return db.$transaction(async (tx) => {
      await bloquearIntentoCurso(tx, usuarioId, cursoId);
      await bloquearCursoPublicado(tx, cursoId, empresaId);
      const usuario = await tx.usuario.findFirst({
        where: { id: usuarioId, empresaId, activo: true, rol: 'TRABAJADOR' },
        select: { puestoId: true },
      });
      const curso =
        usuario &&
        (await tx.capacitacion.findFirst({
          where: {
            id: cursoId,
            empresaId,
            estado: 'PUBLISHED',
            OR: asignacionesVigentes(empresaId, usuarioId, usuario.puestoId),
          },
          select: { intentos: true, notaMinima: true, esperaIntentosHoras: true },
        }));
      if (!curso)
        throw new NotFoundException('El trabajador no tiene asignado este curso publicado.');
      const identidad = { usuarioId, capacitacionId: cursoId };
      const where = { usuarioId_capacitacionId: identidad };
      if (administrado) await bloquearEmisionCertificados(tx, empresaId, usuarioId);
      const anterior = await tx.avanceCapacitacion.findUnique({ where });
      const ahora = new Date();
      if (modo === 'TRABAJADOR') {
        if (!anterior?.completadoEn && anterior?.reiniciadoEn) return { disponible: true };
        if (
          !anterior?.completadoEn ||
          (anterior.mejorNota ?? -1) >= curso.notaMinima ||
          anterior.intentosUsados >= curso.intentos
        )
          throw new ConflictException('Este curso no tiene otro intento disponible.');
        // HU-54: la espera corre desde que terminó el intento desaprobado.
        const desde = reintentoDisponibleDesde(
          anterior.completadoEn,
          curso.esperaIntentosHoras,
          ahora,
        );
        if (desde)
          throw new ConflictException(
            `Podrás empezar otro intento desde el ${fechaHoraPeru(desde)}`,
          );
      }
      if (modo === 'ADICIONAL') {
        if (anterior?.aprobadoEn)
          throw new ConflictException('El trabajador ya aprobó esta capacitación.');
        if (!anterior || anterior.intentosUsados < curso.intentos)
          throw new ConflictException('El trabajador aún tiene intentos disponibles.');
      }
      // HU-53: el próximo intento evita las preguntas que el trabajador ya vio.
      const examenPrevio = examenSchema.safeParse(anterior?.examen);
      // Conserva el derecho al certificado al reiniciar el progreso del curso.
      const guardarCertificadoGanado =
        administrado &&
        anterior?.aprobadoEn &&
        anterior.mejorNota != null &&
        !anterior.certificadoCodigo &&
        !anterior.certificadoGanadoEn;
      const cambios = {
        reiniciadoEn: ahora,
        ...(modo === 'TRABAJADOR' ? { iniciadoEn: ahora } : {}),
        ...(administrado ? { iniciadoEn: null } : {}),
        completadoEn: null,
        firmaCierre: null,
        capsulasCompletadas: 0,
        // HU-47: el intento nuevo arranca desde el inicio.
        puntoGuardado: Prisma.DbNull,
        puntoGuardadoEn: null,
        examen: Prisma.DbNull,
        examenVenceEn: null,
        ...(examenPrevio.success
          ? { examenAnterior: examenPrevio.data.preguntas.map(({ id }) => id) }
          : {}),
        ...(administrado ? { intentosUsados: 0, mejorNota: null, aprobadoEn: null } : {}),
        // HU-54 CA2: deja exactamente un intento libre, aunque luego bajaran el máximo.
        ...(modo === 'ADICIONAL' ? { intentosUsados: curso.intentos - 1 } : {}),
        ...(guardarCertificadoGanado
          ? { certificadoGanadoEn: anterior.aprobadoEn, certificadoGanadoNota: anterior.mejorNota }
          : {}),
      };
      await tx.avanceCapacitacion.upsert({
        where,
        update: cambios,
        create: { ...identidad, ...cambios },
      });
      // HU-45: un intento nuevo pide ver los videos completos otra vez, como los minijuegos.
      await tx.avanceCapsula.deleteMany({ where: identidad });
      return { disponible: true };
    });
  }

  /**
   * HU-53: abre la evaluación final del intento actual. CA1: solo con las
   * cápsulas completas, con preguntas al azar del banco del curso publicado.
   * El sorteo se guarda: recargar devuelve las mismas preguntas y `finalizar`
   * corrige contra ellas. CA2: un intento nuevo sortea otras (ver `reiniciar`).
   */
  async abrirExamen(s: UsuarioSesion, cursoId: string) {
    if (s.rol !== 'TRABAJADOR' || !s.empresaId) throw new ForbiddenException();
    const puestos = await puestosDelTrabajador(this.db, s);
    if (!puestos) throw new ForbiddenException();
    return this.db.$transaction(async (tx) => {
      await bloquearIntentoCurso(tx, s.id, cursoId);
      await bloquearCursoPublicado(tx, cursoId, s.empresaId!);
      const curso = await tx.capacitacion.findFirst({
        where: {
          id: cursoId,
          empresaId: s.empresaId!,
          estado: 'PUBLISHED',
          OR: asignacionesVigentes(s.empresaId!, s.id, puestos.actual),
        },
        select: {
          versionCapsulas: true,
          versionPreguntas: true,
          intentos: true,
          preguntasEvaluacion: true,
          tiempoExamenMinutos: true,
          capsulas: {
            orderBy: [{ orden: 'asc' }, { id: 'asc' }],
            select: { id: true, tipo: true },
          },
          preguntas: {
            where: { capsulaId: null },
            orderBy: [{ orden: 'asc' }, { id: 'asc' }],
            select: { id: true, enunciado: true, tipo: true, opciones: true },
          },
        },
      });
      if (!curso) throw new NotFoundException('La capacitación no está disponible.');
      if (!curso.preguntas.length)
        throw new NotFoundException('Esta capacitación no tiene evaluación final.');
      const identidad = { usuarioId: s.id, capacitacionId: cursoId };
      const where = { usuarioId_capacitacionId: identidad };
      const anterior = await tx.avanceCapacitacion.findUnique({
        where,
        select: {
          reiniciadoEn: true,
          completadoEn: true,
          intentosUsados: true,
          examen: true,
          examenAnterior: true,
          puntoGuardado: true,
        },
      });
      if (anterior?.completadoEn)
        throw new ConflictException('Ya rendiste la evaluación final de este intento.');
      if ((anterior?.intentosUsados ?? 0) >= curso.intentos)
        throw new ConflictException('Ya usaste los intentos de esta capacitación.');
      await actividadesVerificadas(tx, s, cursoId, curso.capsulas, anterior?.reiniciadoEn);
      // Pantallas y diapositivas se completan en el punto guardado del recorrido.
      const diapositivas = curso.capsulas.filter(({ tipo }) => tipo === 'DIAPOSITIVAS');
      if (diapositivas.length) {
        const punto = puntoVigente(
          anterior?.puntoGuardado,
          `${curso.versionCapsulas}:${curso.versionPreguntas}`,
          anterior?.reiniciadoEn?.toISOString(),
        );
        if (!punto || diapositivas.some(({ id }) => !punto.completadas.includes(id)))
          throw new ConflictException(MSJ_DIAPOSITIVAS_PENDIENTES);
        const preguntas = await tx.pregunta.findMany({
          where: { capacitacionId: cursoId, capsulaId: { in: diapositivas.map(({ id }) => id) } },
          select: { id: true, capsulaId: true, tipo: true, opciones: true },
        });
        for (const pregunta of preguntas) {
          const ids = punto.respuestas[pregunta.capsulaId!]?.[pregunta.id]?.ids ?? [];
          if (!eleccionValida(pregunta.tipo, opcionesSchema.parse(pregunta.opciones), ids))
            throw new ConflictException(MSJ_PREGUNTAS_PANTALLA_PENDIENTES);
        }
      }
      const banco = new Map(
        curso.preguntas.map((p) => [p.id, { ...p, opciones: opcionesSchema.parse(p.opciones) }]),
      );
      let examen = examenVigente(anterior?.examen, anterior?.reiniciadoEn, curso.versionPreguntas);
      if (!examen || examen.preguntas.some(({ id }) => !banco.has(id))) {
        examen = {
          intento: anterior?.reiniciadoEn?.toISOString() ?? null,
          version: curso.versionPreguntas,
          ...(curso.tiempoExamenMinutos
            ? { venceEn: new Date(Date.now() + curso.tiempoExamenMinutos * 60_000).toISOString() }
            : {}),
          preguntas: sortearExamen(
            [...banco.values()],
            curso.preguntasEvaluacion,
            preguntasAnteriores(anterior?.examenAnterior),
          ),
        } satisfies ExamenFinal;
        const plazo = examen.venceEn ? new Date(examen.venceEn) : null;
        await tx.avanceCapacitacion.upsert({
          where,
          update: { examen, examenVenceEn: plazo },
          create: { ...identidad, examen, examenVenceEn: plazo, iniciadoEn: new Date() },
        });
      }
      // Sin las respuestas correctas ni las explicaciones: se corrige al finalizar.
      return {
        ...(examen.venceEn
          ? { venceEn: examen.venceEn, horaServidor: new Date().toISOString() }
          : {}),
        preguntas: examen.preguntas.map(({ id, opciones }) => {
          const pregunta = banco.get(id)!;
          const textos = new Map(pregunta.opciones.map((o) => [o.id, o.texto ?? '']));
          return {
            id,
            enunciado: pregunta.enunciado,
            tipo: pregunta.tipo,
            opciones: opciones
              .filter((opcion) => textos.has(opcion))
              .map((opcion) => ({ id: opcion, texto: textos.get(opcion)! })),
          };
        }),
      };
    });
  }

  async finalizar(s: UsuarioSesion, cursoId: string, cuerpo: unknown, soloVencido = false) {
    const entrada = cierreSchema.safeParse(cuerpo);
    if (!entrada.success) throw new BadRequestException('El avance enviado no es válido.');
    if (s.rol !== 'TRABAJADOR' || !s.empresaId) throw new ForbiddenException();
    const puestos = await puestosDelTrabajador(this.db, s);
    if (!puestos) throw new ForbiddenException();
    return this.db.$transaction(async (tx) => {
      await bloquearIntentoCurso(tx, s.id, cursoId);
      await bloquearCursoPublicado(tx, cursoId, s.empresaId!);
      const curso = await tx.capacitacion.findFirst({
        where: {
          id: cursoId,
          empresaId: s.empresaId!,
          estado: 'PUBLISHED',
          OR: asignacionesVigentes(s.empresaId!, s.id, puestos.actual),
        },
        select: {
          titulo: true,
          versionCapsulas: true,
          versionPreguntas: true,
          notaMinima: true,
          pesosNota: true,
          redondeoNota: true,
          intentos: true,
          esperaIntentosHoras: true,
          asignaciones: {
            where: { puestoId: puestos.actual ?? { in: [] } },
            select: { creadoEn: true },
          },
          asignacionesDirectas: {
            where: { empresaId: s.empresaId!, usuarioId: s.id },
            select: { creadoEn: true },
          },
          capsulas: {
            orderBy: [{ orden: 'asc' }, { id: 'asc' }],
            select: { id: true, tipo: true, contenido: true },
          },
          preguntas: {
            orderBy: [{ orden: 'asc' }, { id: 'asc' }],
            select: { id: true, capsulaId: true, tipo: true, opciones: true, enunciado: true },
          },
        },
      });
      if (!curso) throw new NotFoundException('La capacitación no está disponible para finalizar.');
      const identidad = { usuarioId: s.id, capacitacionId: cursoId };
      // Leer el código después del bloqueo: la aprobación de identidad puede haberlo emitido.
      await bloquearEmisionCertificados(tx, s.empresaId!, s.id);
      const anterior = await tx.avanceCapacitacion.findUnique({
        where: { usuarioId_capacitacionId: identidad },
      });
      if (anterior?.aprobadoEn) {
        const expiracion = examenSchema.safeParse(anterior.examen).data?.vencido
          ? { vencido: true }
          : {};
        if (anterior.certificadoCodigo) {
          return {
            nota: anterior.mejorNota!,
            aprobada: true,
            codigo: anterior.certificadoCodigo,
            ...expiracion,
          };
        }
        const titular = await identidadVerificada(tx, s.empresaId!, s.id);
        if (titular) {
          const codigo = await emitirCertificado(tx, {
            usuarioId: s.id,
            capacitacionId: cursoId,
            capacitacionTitulo: curso.titulo,
            nota: anterior.certificadoGanadoNota ?? anterior.mejorNota!,
            aprobadoEn: anterior.certificadoGanadoEn ?? anterior.aprobadoEn,
            identidad: titular,
            avisarLiberacion: true,
            firmasCurso: await firmasDelCurso(tx, s.empresaId!, cursoId),
          });
          await tx.avanceCapacitacion.update({
            where: { usuarioId_capacitacionId: identidad },
            data: { certificadoCodigo: codigo },
          });
          return { nota: anterior.mejorNota!, aprobada: true, codigo, ...expiracion };
        }
        return {
          nota: anterior.mejorNota!,
          aprobada: true,
          codigo: null,
          certificadoRetenido: true,
          ...expiracion,
        };
      }
      if (anterior?.reiniciadoEn?.toISOString() !== entrada.data.intento)
        throw new ConflictException('El intento cambió. Abre nuevamente la capacitación.');
      if (`${curso.versionCapsulas}:${curso.versionPreguntas}` !== entrada.data.version)
        throw new ConflictException('El recorrido cambió. Abre nuevamente la capacitación.');
      if (anterior?.completadoEn && anterior.firmaCierre && anterior.mejorNota !== null) {
        const reintentarDesde = reintentoDisponibleDesde(
          anterior.completadoEn,
          curso.esperaIntentosHoras,
        );
        return {
          nota: anterior.mejorNota,
          aprobada: false,
          codigo: null,
          ...(examenSchema.safeParse(anterior.examen).data?.vencido ? { vencido: true } : {}),
          ...(anterior.intentosUsados < curso.intentos
            ? {
                puedeReintentar: true,
                ...(reintentarDesde ? { reintentarDesde: reintentarDesde.toISOString() } : {}),
              }
            : {}),
        };
      }
      if (anterior?.completadoEn || (anterior?.intentosUsados ?? 0) >= curso.intentos)
        throw new ConflictException('Ya usaste los intentos de esta capacitación.');
      if (!curso.capsulas.length) throw new ConflictException('La capacitación no tiene cápsulas.');
      const intentos = await actividadesVerificadas(
        tx,
        s,
        cursoId,
        curso.capsulas,
        anterior?.reiniciadoEn,
      );
      // HU-53: las preguntas sueltas se corrigen solo si salieron en la evaluación
      // sorteada de este intento; las de video y pantalla, siempre.
      const sueltas = new Map(
        curso.preguntas.filter(({ capsulaId }) => !capsulaId).map((p) => [p.id, p]),
      );
      const examen = examenVigente(
        anterior?.examen,
        anterior?.reiniciadoEn,
        curso.versionPreguntas,
      );
      if (sueltas.size && (!examen || examen.preguntas.some(({ id }) => !sueltas.has(id))))
        throw new ConflictException(MSJ_EXAMEN_PENDIENTE);
      const evaluadas = [
        ...curso.preguntas.filter(({ capsulaId }) => capsulaId),
        ...(examen?.preguntas ?? []).map(({ id }) => sueltas.get(id)!),
      ];
      const ahora = new Date();
      const vencido = examenVencido(examen, ahora);
      if (soloVencido && !vencido) throw new ConflictException('El examen todavía no ha vencido.');
      const version = entrada.data.version;
      const intentoDesde = anterior?.reiniciadoEn;
      const empresaId = s.empresaId!;
      const contexto = {
        ...identidad,
        empresaId,
        version,
        intentoDesde,
        versionPreguntas: curso.versionPreguntas,
        ahora,
        capsulas: curso.capsulas,
        preguntasExamen: (examen?.preguntas ?? []).map(({ id }) => sueltas.get(id)!),
      };
      // Al vencer solo cuentan las respuestas que el servidor ya había recibido.
      await registrarEventosRecorrido(
        tx,
        (entrada.data.eventos ?? []).filter((e) => !vencido || e.tipo !== 'RESPUESTA_PREGUNTA'),
        contexto,
      );
      const vistos = new Set(entrada.data.secciones);
      const guardadas = new Set(
        puntoVigente(anterior?.puntoGuardado, version, entrada.data.intento)?.completadas,
      );
      const aportes: (
        | { intentoJuegoId: string; capsulaId: string; aciertos: boolean[] }
        | { preguntaId: string; opcionesElegidas: string[]; aciertos: boolean[]; eventoId?: string }
      )[] = [];
      // HU-52: los mismos aciertos agrupados por actividad, para aplicar los pesos.
      const porActividad = new Map<string, boolean[]>();
      const sumar = (actividad: string, resultados: boolean[]) => {
        porActividad.set(actividad, [...(porActividad.get(actividad) ?? []), ...resultados]);
      };

      const registro: unknown[] = [entrada.data.version];
      for (const capsula of curso.capsulas) {
        if (capsula.tipo !== 'JUEGO') {
          if (
            !vistos.has(capsula.id) ||
            (capsula.tipo === 'DIAPOSITIVAS' && !guardadas.has(capsula.id))
          )
            throw new ConflictException('Aún faltan secciones por completar.');
          continue;
        }
        const intento = intentos.find(({ revision }) => revision.capsulaId === capsula.id);
        if (!intento) throw new ConflictException(MSJ_JUEGOS_PENDIENTES);
        registro.push(intento.id);
        const elementos = idsEvaluacionRegistrada(intento.revision.contenido);
        if (!elementos) continue;
        const fallos = new Set(
          fallosSchema.parse(intento.resultado).review.map(({ itemId }) => itemId),
        );
        const resultados = elementos.map((id) => !fallos.has(id));
        aportes.push({
          intentoJuegoId: intento.id,
          capsulaId: capsula.id,
          aciertos: resultados,
        });
        sumar(capsula.id, resultados);
      }
      // HU-46 (D1): las preguntas del video se califican con el primer intento que
      // registró el servidor en este intento del curso; lo que envíe el navegador no cuenta.
      const idsVideos = new Set(
        curso.capsulas.filter(({ tipo }) => tipo === 'VIDEO').map(({ id }) => id),
      );
      const delVideo = curso.preguntas.filter(
        ({ capsulaId }) => capsulaId !== null && idsVideos.has(capsulaId),
      );
      const primeros = new Map<string, string[]>();
      if (delVideo.length)
        for (const evento of await tx.eventoAprendizaje.findMany({
          where: {
            ...identidad,
            tipo: 'RESPUESTA_PREGUNTA_VIDEO',
            preguntaId: { in: delVideo.map(({ id }) => id) },
            ...(anterior?.reiniciadoEn ? { ocurridoEn: { gte: anterior.reiniciadoEn } } : {}),
          },
          orderBy: [{ ocurridoEn: 'asc' }, { numeroIntento: 'asc' }],
          select: { preguntaId: true, opcionesElegidas: true },
        }))
          if (evento.preguntaId && !primeros.has(evento.preguntaId))
            primeros.set(evento.preguntaId, evento.opcionesElegidas);
      if (delVideo.some(({ id }) => !primeros.has(id)))
        throw new ConflictException(MSJ_PREGUNTAS_VIDEO_PENDIENTES);
      // Pantallas y evaluación final usan la última respuesta registrada para el intento.
      const otras = evaluadas.filter(({ id }) => !primeros.has(id));
      const ultimas = new Map<
        string,
        {
          id: string;
          opcionesElegidas: string[];
          correcta: boolean;
          versionada: boolean;
        }
      >();
      if (otras.length) {
        const respuestas = await tx.eventoAprendizaje.findMany({
          where: {
            ...identidad,
            empresaId,
            tipo: 'RESPUESTA_PREGUNTA',
            ...filtroIntento(intentoDesde),
            OR: [
              {
                versionPreguntas: curso.versionPreguntas,
                preguntaId: { in: otras.map(({ id }) => id) },
              },
              {
                versionPreguntas: 0,
                preguntaId: { in: otras.filter(({ capsulaId }) => capsulaId).map(({ id }) => id) },
              },
            ],
          },
          orderBy: [{ ocurridoEn: 'desc' }, { numeroIntento: 'desc' }, { id: 'desc' }],
          select: {
            id: true,
            preguntaId: true,
            opcionesElegidas: true,
            correcta: true,
            datos: true,
            versionPreguntas: true,
          },
        });
        for (const respuesta of respuestas) {
          if (!respuesta.preguntaId) continue;
          const { datos } = respuesta;
          const versionada =
            !!datos && typeof datos === 'object' && !Array.isArray(datos) && 'version' in datos;
          if (versionada && respuesta.versionPreguntas !== curso.versionPreguntas) continue;
          const actual = ultimas.get(respuesta.preguntaId);
          if (!actual || (versionada && !actual.versionada))
            ultimas.set(respuesta.preguntaId, { ...respuesta, versionada });
        }
      }
      for (const pregunta of evaluadas) {
        const respuesta = ultimas.get(pregunta.id);
        let ids = primeros.get(pregunta.id) ?? respuesta?.opcionesElegidas;
        const opciones = opcionesSchema.parse(pregunta.opciones);
        let eventoId = respuesta?.id;
        // Compatibilidad con evaluaciones iniciadas antes de que el reproductor enviara eventos.
        // Solo se importa una respuesta de la evaluación si todavía no hay una en el servidor.
        if (!ids && !pregunta.capsulaId && !vencido) {
          const anterior = entrada.data.respuestas[pregunta.id];
          if (anterior && eleccionValida(pregunta.tipo, opciones, anterior)) {
            ids = anterior;
            eventoId = randomUUID();
            await tx.eventoAprendizaje.create({
              data: {
                ...identidad,
                empresaId,
                id: eventoId,
                tipo: 'RESPUESTA_PREGUNTA',
                preguntaId: pregunta.id,
                enunciado: pregunta.enunciado,
                opcionesElegidas: [...ids].sort(),
                correcta: esCorrecta(opciones, ids),
                numeroIntento: 1,
                versionPreguntas: curso.versionPreguntas,
                ocurridoEn: ahora,
                datos: {
                  version,
                  intento: entrada.data.intento ?? null,
                  tipoPregunta: pregunta.tipo,
                },
              },
            });
          }
        }
        if (
          vencido &&
          !pregunta.capsulaId &&
          (!ids || !eleccionValida(pregunta.tipo, opciones, ids))
        ) {
          aportes.push({ preguntaId: pregunta.id, opcionesElegidas: [], aciertos: [false] });
          sumar(ACTIVIDAD_EVALUACION, [false]);
          registro.push([pregunta.id, []]);
          continue;
        }
        if (!ids || !eleccionValida(pregunta.tipo, opciones, ids))
          throw new ConflictException('Responde todas las preguntas antes de finalizar.');
        const correcta = respuesta?.versionada ? respuesta.correcta : esCorrecta(opciones, ids);
        aportes.push({
          preguntaId: pregunta.id,
          opcionesElegidas: [...ids].sort(),
          aciertos: [correcta],
          ...(eventoId ? { eventoId } : {}),
        });
        sumar(pregunta.capsulaId ?? ACTIVIDAD_EVALUACION, [correcta]);
        registro.push([pregunta.id, [...ids].sort()]);
      }
      const firmaCierre = createHash('sha256').update(JSON.stringify(registro)).digest('hex');
      const datos = {
        algoritmo: 2,
        ...(vencido ? { vencido: true } : {}),
        version: entrada.data.version,
        intento: entrada.data.intento ?? null,
        firmaCierre,
        seccionesVistas: curso.capsulas.filter(({ id }) => vistos.has(id)).map(({ id }) => id),
        mejorNotaAnterior: anterior?.mejorNota ?? 0,
        aportes,
        actividades: Array.from(porActividad, ([id, aciertos]) => ({ id, aciertos })),
        // Pesos aplicados: los guardados o, sin ellos, el reparto que muestra la pantalla.
        pesos: pesosDelIntento(leerPesos(curso.pesosNota), curso.capsulas, porActividad),
        redondeo: curso.redondeoNota,
      };
      const mejorNota = recalcularNotaDesdeEvento(datos);

      const aprobada = mejorNota >= curso.notaMinima;
      const aprobadoEn = aprobada ? (anterior?.aprobadoEn ?? ahora) : null;
      // HU-57: un certificado por trabajador y capacitación. Si ya tenía uno
      // (aprobó antes de una reactivación), se conserva tal cual (D4).
      let codigo = aprobadoEn ? (anterior?.certificadoCodigo ?? null) : null;
      if (aprobadoEn && !codigo) {
        const titular = await identidadVerificada(tx, s.empresaId!, s.id);
        if (titular) {
          codigo = await emitirCertificado(tx, {
            usuarioId: s.id,
            capacitacionId: cursoId,
            capacitacionTitulo: curso.titulo,
            nota: anterior?.certificadoGanadoNota ?? mejorNota,
            aprobadoEn: anterior?.certificadoGanadoEn ?? aprobadoEn,
            identidad: titular,
            avisarLiberacion: !!anterior?.certificadoGanadoEn,
            firmasCurso: await firmasDelCurso(tx, s.empresaId!, cursoId),
          });
        }
      }
      const cambios = {
        capsulasCompletadas: curso.capsulas.length,
        mejorNota,
        firmaCierre,
        completadoEn: ahora,
        ...(vencido && examen ? { examen: { ...examen, vencido: true } } : {}),
        ...(examen?.venceEn ? { examenVenceEn: null } : {}),
        // HU-47: el intento terminó; ya no hay punto que retomar.
        puntoGuardado: Prisma.DbNull,
        puntoGuardadoEn: null,
        aprobadoEn,
        intentosUsados: anterior?.aprobadoEn
          ? anterior.intentosUsados
          : (anterior?.intentosUsados ?? 0) + 1,
        ...(codigo && !anterior?.certificadoCodigo ? { certificadoCodigo: codigo } : {}),
      };
      await tx.avanceCapacitacion.upsert({
        where: { usuarioId_capacitacionId: identidad },
        update: cambios,
        create: { ...identidad, ...cambios, iniciadoEn: ahora },
      });
      await tx.eventoAprendizaje.create({
        data: {
          ...identidad,
          empresaId: s.empresaId!,
          tipo: 'CURSO_CALIFICADO',
          ocurridoEn: ahora,
          datos: {
            ...datos,
            notaRegistrada: mejorNota,
            // HU-68: cada aprobación queda registrada en el evento inmutable,
            // independientemente del certificado o del avance de futuros intentos.
            ...(aprobadoEn && {
              aprobacionHistorica: {
                titulo: curso.titulo,
                nota: mejorNota,
                notaMinima: curso.notaMinima,
                version: entrada.data.version,
                aprobadoEn: aprobadoEn.toISOString(),
                completadoEn: ahora.toISOString(),
                iniciadoEn: (anterior?.iniciadoEn ?? ahora).toISOString(),
                asignadaEn:
                  [...(curso.asignaciones ?? []), ...(curso.asignacionesDirectas ?? [])]
                    .map((a) => a.creadoEn.toISOString())
                    .sort()[0] ?? null,
                intentosUsados: cambios.intentosUsados,
                intentosMaximos: curso.intentos,
              },
            }),
          },
        },
      });
      return {
        nota: mejorNota,
        aprobada,
        codigo,
        ...(vencido ? { vencido: true } : {}),
        ...(aprobada && !codigo ? { certificadoRetenido: true } : {}),
        ...(!aprobada && cambios.intentosUsados < curso.intentos
          ? {
              puedeReintentar: true,
              // HU-54: cuándo podrá empezarlo si el curso pide esperar.
              ...(curso.esperaIntentosHoras > 0
                ? {
                    reintentarDesde: new Date(
                      ahora.getTime() + curso.esperaIntentosHoras * 3_600_000,
                    ).toISOString(),
                  }
                : {}),
            }
          : {}),
      };
    });
  }

  async recalcularNota(s: UsuarioSesion, cursoId: string, usuarioId: string, empresaId?: string) {
    const empresa = this.empresaGestionada(s, empresaId);
    return this.db.$transaction(async (tx) => {
      await bloquearIntentoCurso(tx, usuarioId, cursoId);
      const avance = await tx.avanceCapacitacion.findFirst({
        where: {
          usuarioId,
          capacitacionId: cursoId,
          capacitacion: { empresaId: empresa },
          usuario: { empresaId: empresa },
        },
        select: { mejorNota: true },
      });
      if (!avance) throw new NotFoundException('No se encontró el avance de la capacitación.');
      const evento = await tx.eventoAprendizaje.findFirst({
        where: { empresaId: empresa, usuarioId, capacitacionId: cursoId, tipo: 'CURSO_CALIFICADO' },
        orderBy: [{ ocurridoEn: 'desc' }, { id: 'desc' }],
        select: { id: true, ocurridoEn: true, datos: true },
      });
      if (!evento)
        return {
          notaRegistrada: avance.mejorNota,
          notaRecalculada: null,
          coincide: null,
          evento: null,
          estadoVerificacion: avance.mejorNota === null ? 'SIN_NOTA' : 'SIN_EVENTO_CALIFICACION',
        };
      const notaRecalculada = recalcularNotaDesdeEvento(evento.datos);
      const eventos = await tx.eventoAprendizaje.findMany({
        where: { empresaId: empresa, usuarioId, capacitacionId: cursoId, tipo: 'CURSO_CALIFICADO' },
        select: { datos: true },
      });
      const notaConEvidencia = eventos.some(({ datos }) => {
        const calificacion = leerCalificacion(datos);
        return (
          avance.mejorNota !== null &&
          calificacion !== null &&
          Math.abs(notaDelIntento(calificacion) - avance.mejorNota) < 1e-9
        );
      });
      const datos = evento.datos;
      const notaEnEvento =
        datos &&
        typeof datos === 'object' &&
        !Array.isArray(datos) &&
        typeof datos.notaRegistrada === 'number'
          ? datos.notaRegistrada
          : null;
      return {
        notaRegistrada: avance.mejorNota,
        notaRecalculada,
        coincide: notaRecalculada === avance.mejorNota,
        estadoVerificacion:
          avance.mejorNota === null
            ? 'SIN_NOTA'
            : notaConEvidencia
              ? 'EVENTO_DISPONIBLE'
              : 'SIN_EVENTO_CALIFICACION',
        evento: {
          id: evento.id,
          ocurridoEn: evento.ocurridoEn.toISOString(),
          notaRegistrada: notaEnEvento,
        },
      };
    });
  }

  async verificar(codigo: string) {
    if (!z.string().uuid().safeParse(codigo).success)
      throw new NotFoundException('Certificado no encontrado');
    return this.db.withTenantContext(null, true, async () => {
      const certificado = await this.db.certificado.findUnique({
        where: { codigo },
        select: {
          nombreCompleto: true,
          capacitacionTitulo: true,
          aprobadoEn: true,
          ...datosEstadoCertificado,
        },
      });
      if (certificado) {
        return {
          nombre: certificado.nombreCompleto,
          curso: certificado.capacitacionTitulo,
          fecha: certificado.aprobadoEn.toISOString(),
          estado: estadoCertificado(certificado),
        };
      }
      const anterior = await this.db.certificadoAnterior.findUnique({ where: { codigo } });
      const datos = datosCertificado.safeParse(anterior?.datos);
      if (!datos.success) throw new NotFoundException('Certificado no encontrado');
      return { ...datos.data, estado: 'Reemplazado' as const };
    });
  }

  async documento(s: UsuarioSesion, codigo: string) {
    if (!z.string().uuid().safeParse(codigo).success)
      throw new NotFoundException('Certificado no encontrado');
    if (
      s.rol !== 'SUPERADMIN' &&
      (!s.empresaId || !['ADMINISTRADOR_EMPRESA', 'TRABAJADOR'].includes(s.rol))
    )
      throw new ForbiddenException();
    const origen = origenVerificacionCertificados();
    const verificacion = origen ? { urlVerificacion: urlVerificacion(codigo, origen) } : {};
    const certificado = await this.db.certificado.findFirst({
      where: {
        codigo,
        ...(s.rol !== 'SUPERADMIN' ? { empresaId: s.empresaId! } : {}),
        ...(s.rol === 'TRABAJADOR' ? { usuarioId: s.id } : {}),
      },
      select: {
        nombreCompleto: true,
        tipoDocumento: true,
        numeroDocumento: true,
        capacitacionTitulo: true,
        nota: true,
        aprobadoEn: true,
        empresaRazonSocial: true,
        firmas: true,
        ...datosEstadoCertificado,
      },
    });
    if (!certificado) {
      const anterior = await this.db.certificadoAnterior.findFirst({
        where: {
          codigo,
          avance: {
            ...(s.rol !== 'SUPERADMIN' ? { capacitacion: { empresaId: s.empresaId! } } : {}),
            ...(s.rol === 'TRABAJADOR' ? { usuarioId: s.id } : {}),
          },
        },
      });
      const datos = documentoCertificado.safeParse(anterior?.datos);
      if (!datos.success) throw new NotFoundException('Certificado no encontrado');
      return {
        ...datos.data,
        nota: datos.data.nota ?? null,
        estado: 'Reemplazado' as const,
        pdfServidor: false,
        ...verificacion,
      };
    }
    const firmas = firmasCertificado.safeParse(certificado.firmas);
    const estado = estadoCertificado(certificado);
    return {
      nombre: certificado.nombreCompleto,
      tipoDocumento: certificado.tipoDocumento,
      numeroDocumento: certificado.numeroDocumento,
      curso: certificado.capacitacionTitulo,
      fecha: certificado.aprobadoEn.toISOString(),
      nota: certificado.nota,
      empresa: certificado.empresaRazonSocial,
      ...verificacion,
      firmas: firmas.success ? firmas.data : [],
      ...(estado !== 'Vigente' && { estado }),
    };
  }
}

export function bloquearIntentoCurso(
  tx: Prisma.TransactionClient,
  usuarioId: string,
  cursoId: string,
) {
  const clave = `cierre-curso:${usuarioId}:${cursoId.toLowerCase()}`;
  return tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${clave}, 0))`;
}

@Controller('certificados')
export class CertificadosController {
  constructor(private readonly cierre: CierreCursoService) {}

  @Get(':codigo')
  @Publico()
  verificar(@Param('codigo') codigo: string) {
    return this.cierre.verificar(codigo);
  }

  @Get(':codigo/documento')
  @Roles('TRABAJADOR', 'ADMINISTRADOR_EMPRESA', 'SUPERADMIN')
  @Header('Cache-Control', 'private, no-store')
  documento(@UsuarioActual() s: UsuarioSesion, @Param('codigo') codigo: string) {
    return this.cierre.documento(s, codigo);
  }
}
