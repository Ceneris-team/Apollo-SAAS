import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { filtroCapacitacionTrabajador, puestosDelTrabajador } from '../capacitaciones/acceso';
import { PrismaService } from '../prisma/prisma.service';
import type { UsuarioSesion } from '../auth/decoradores';
import { hoyEnPeru } from '../sedes/sedes.service';
import { vencimientoDe } from '../capacitaciones/vigencia';
import { esPantalla } from '../capsulas/politica';
import { puntoVigente } from './punto-guardado';
import {
  comparar,
  diasEntre,
  estadoDe,
  porcentaje,
  puedeContinuar,
  urgenciaDe,
  reintentoDisponibleDesde,
  type Estado,
} from './politica';
import { videosConPreguntasPendientes } from './preguntas-video';
import { examenSchema, examenVencido } from './examen-final';

type AsignacionVisible = {
  fechaLimite: Date | null;
  capacitacion: {
    id: string;
    titulo: string;
    descripcion: string;
    categoria: string;
    duracionMinutos: number;
    notaMinima: number;
    intentos: number;
    fechaLimite: Date | null;
    vigenciaMeses: number | null;
    _count: { capsulas: number };
  };
};

export const MSJ_SOLO_CONSULTA =
  'Esta capacitación es de tu puesto anterior: queda solo para consulta.';

const aTexto = (fecha: Date | null) => (fecha ? fecha.toISOString().slice(0, 10) : null);

/**
 * DEF-191: una fecha límite absoluta no debe haber vencido antes del ingreso
 * del trabajador. Hasta definir un plazo propio, no hereda la fecha vencida.
 */
export function fechaLimiteDesdeIngreso(
  fechaLimite: Date | null,
  creadoEn: Date | null | undefined,
) {
  if (!fechaLimite || !creadoEn) return fechaLimite;
  const ingreso = hoyEnPeru(creadoEn);
  const limite = aTexto(fechaLimite);
  return limite && limite < ingreso ? null : fechaLimite;
}

const capacitacionVisible = {
  id: true,
  titulo: true,
  descripcion: true,
  categoria: true,
  duracionMinutos: true,
  notaMinima: true,
  intentos: true,
  fechaLimite: true,
  vigenciaMeses: true,
  _count: { select: { capsulas: true } },
} as const;

@Injectable()
export class MisCapacitacionesService {
  constructor(private readonly db: PrismaService) {}

  /**
   * CA1 y CA2 de HU-44. Solo capacitaciones publicadas y asignadas al puesto
   * actual del trabajador. Las que aprobó en un puesto anterior se conservan
   * como historial (su certificado no desaparece al cambiar de puesto).
   */
  async listar(s: UsuarioSesion, ahora = new Date()) {
    if (s.rol !== 'TRABAJADOR' || !s.empresaId) throw new ForbiddenException();
    const usuario = await this.db.usuario.findFirst({
      where: { id: s.id, empresaId: s.empresaId },
      select: {
        nombres: true,
        creadoEn: true,
        puestoId: true,
        puesto: { select: { nombre: true } },
        // HU-77: aprobaciones vencidas; la más reciente de cada curso es la que se recertifica.
        recertificaciones: {
          orderBy: { aprobadoEn: 'asc' },
          select: {
            capacitacionId: true,
            aprobadoEn: true,
            nota: true,
            certificadoCodigo: true,
            certificado: { select: { estadoPdf: true, pdfClave: true } },
            vencioEn: true,
            creadoEn: true,
          },
        },
      },
    });
    if (!usuario) throw new ForbiddenException();
    const previas = new Map((usuario.recertificaciones ?? []).map((r) => [r.capacitacionId, r]));
    /** Una recertificación no hereda el plazo que ya había pasado cuando se generó. */
    const plazo = (limite: Date | null, cursoId: string) =>
      fechaLimiteDesdeIngreso(
        fechaLimiteDesdeIngreso(limite, usuario.creadoEn),
        previas.get(cursoId)?.creadoEn,
      );
    const hoy = hoyEnPeru(ahora);

    const puestoId = usuario.puestoId;
    const [asignaciones, avances, directas] = await Promise.all([
      puestoId
        ? this.db.asignacionCapacitacion.findMany({
            where: {
              puestoId,
              capacitacion: { empresaId: s.empresaId, estado: 'PUBLISHED' },
            },
            select: {
              fechaLimite: true,
              capacitacion: { select: capacitacionVisible },
            },
          })
        : Promise.resolve([] as AsignacionVisible[]),
      this.db.avanceCapacitacion.findMany({
        // DEF-22: un borrador nunca cuenta, aunque tenga avance.
        where: { usuarioId: s.id, capacitacion: { empresaId: s.empresaId, estado: 'PUBLISHED' } },
        select: {
          capacitacionId: true,
          capsulasCompletadas: true,
          mejorNota: true,
          intentosUsados: true,
          iniciadoEn: true,
          aprobadoEn: true,
          certificadoCodigo: true,
          certificadoGanadoEn: true,
          certificadoGanadoNota: true,
          certificado: {
            select: { aprobadoEn: true, nota: true, estadoPdf: true, pdfClave: true },
          },
          completadoEn: true,
          examen: true,
          actualizadoEn: true,
          capacitacion: { select: capacitacionVisible },
        },
      }),
      this.db.asignacionTrabajador.findMany({
        where: {
          empresaId: s.empresaId,
          usuarioId: s.id,
          capacitacion: { empresaId: s.empresaId, estado: 'PUBLISHED' },
        },
        select: { capacitacion: { select: capacitacionVisible } },
      }),
    ]);
    const avancePor = new Map(avances.map((a) => [a.capacitacionId, a]));

    type Cap = (typeof asignaciones)[number]['capacitacion'];
    const armar = (c: Cap, fechaLimite: Date | null, historial: boolean) => {
      const avance = avancePor.get(c.id) ?? null;
      const estado: Estado = estadoDe(avance, c.notaMinima, c.intentos);
      const total = c._count.capsulas;
      const completadas = Math.min(avance?.capsulasCompletadas ?? 0, total);
      const limite = aTexto(fechaLimite);
      const diasRestantes = limite ? diasEntre(hoy, limite) : null;
      const intentosUsados = avance?.intentosUsados ?? 0;
      const examen = examenSchema.safeParse(avance?.examen).data;
      const vencido =
        examen?.vencido || (!avance?.completadoEn && examenVencido(examen ?? null, ahora));
      // HU-77: mientras no vuelva a aprobar, su constancia es la de la aprobación vencida.
      const previa = avance?.aprobadoEn ? undefined : previas.get(c.id);
      const constancia =
        avance?.certificado ??
        (avance?.certificadoGanadoEn && avance.certificadoGanadoNota != null
          ? { aprobadoEn: avance.certificadoGanadoEn, nota: avance.certificadoGanadoNota }
          : (previa ?? null));
      const certificadoCodigo = avance?.certificadoCodigo ?? previa?.certificadoCodigo;
      const certificadoPdf = avance?.certificadoCodigo ? avance.certificado : previa?.certificado;
      // Una fila emitida no implica que exista el archivo. Usar la misma regla que /pdf.
      const certificadoEstadoPdf =
        certificadoPdf?.estadoPdf === 'GENERADO' && !certificadoPdf.pdfClave
          ? 'PENDIENTE'
          : certificadoPdf?.estadoPdf;
      return {
        id: c.id,
        titulo: c.titulo,
        descripcion: c.descripcion,
        categoria: c.categoria,
        duracionMinutos: c.duracionMinutos,
        estado,
        ...(vencido ? { examenVencido: true } : {}),
        avance: {
          // Aprobada cuenta como completa aunque el registro de cápsulas quede atrás.
          porcentaje: estado === 'APROBADA' ? 100 : porcentaje(completadas, total),
          completadas: estado === 'APROBADA' ? total : completadas,
          total,
        },
        nota: {
          mejor: avance?.mejorNota ?? null,
          minima: c.notaMinima,
          intentosUsados,
          intentosMaximos: c.intentos,
          intentosRestantes: Math.max(0, c.intentos - intentosUsados),
        },
        fechaLimite: limite,
        diasRestantes,
        urgencia: urgenciaDe(estado, diasRestantes),
        aprobadoEn: avance?.aprobadoEn?.toISOString() ?? null,
        ...(constancia
          ? {
              constancia: {
                nota: constancia.nota,
                aprobadoEn: constancia.aprobadoEn.toISOString(),
              },
            }
          : {}),
        // HU-62: o el código del certificado emitido, o la marca de que quedó
        // retenido esperando la identidad. `undefined` no se serializa, así que
        // el cuerpo de la respuesta no cambia, pero el tipo sí los declara.
        certificadoCodigo: certificadoCodigo ?? undefined,
        ...(certificadoCodigo && certificadoEstadoPdf ? { certificadoEstadoPdf } : {}),
        certificadoRetenido:
          !certificadoCodigo && (estado === 'APROBADA' || avance?.certificadoGanadoEn || previa)
            ? (true as const)
            : undefined,
        ...(previa ? { recertificacion: { vencioEn: aTexto(previa.vencioEn)! } } : {}),
        ...(avance?.aprobadoEn && c.vigenciaMeses
          ? { venceEn: vencimientoDe(avance.aprobadoEn, c.vigenciaMeses) }
          : {}),
        ...(avance?.completadoEn ? { completadoEn: avance.completadoEn.toISOString() } : {}),
        historial,
        // HU-16: solo cuentan como obligatorias las del puesto actual.
        obligatoria: !historial,
        soloConsulta: false,
        actualizadoEn: avance?.actualizadoEn ?? null,
      };
    };

    const items = asignaciones.map((a) =>
      armar(
        a.capacitacion,
        plazo(a.fechaLimite ?? a.capacitacion.fechaLimite, a.capacitacion.id),
        false,
      ),
    );
    const asignadas = new Set(items.map((i) => i.id));
    for (const { capacitacion } of directas) {
      if (asignadas.has(capacitacion.id)) continue;
      items.push(armar(capacitacion, plazo(capacitacion.fechaLimite, capacitacion.id), false));
      asignadas.add(capacitacion.id);
    }
    // HU-16: lo que tiene avance pero ya no es del puesto actual (cambió de puesto).
    const consulta: typeof items = [];
    // DEF-22: lo que sigue en curso necesita un antecedente válido: la capacitación
    // tuvo que estar asignada a un puesto que el trabajador ocupó antes (HU-16).
    const deAntes = await this.dePuestosAnteriores(
      s,
      avances.map((a) => a.capacitacionId).filter((id) => !asignadas.has(id)),
    );
    for (const a of avances) {
      if (asignadas.has(a.capacitacionId)) continue;
      const item = armar(a.capacitacion, null, true);
      // HU-77: venció, pero ya no le corresponde (cambió de puesto): no hay nada que
      // recertificar y se conserva como historial de lo que aprobó.
      const previa = a.aprobadoEn ? undefined : previas.get(a.capacitacionId);
      if (previa) {
        const { recertificacion, ...historico } = item;
        void recertificacion;
        items.push({
          ...historico,
          estado: 'APROBADA',
          avance: { porcentaje: 100, completadas: item.avance.total, total: item.avance.total },
          nota: { ...item.nota, mejor: previa.nota },
          aprobadoEn: previa.aprobadoEn.toISOString(),
          urgencia: null,
        });
        continue;
      }
      // CA2 (DEF-67): lo aprobado se conserva siempre como historial, con su nota,
      // fecha y certificado, aunque el curso ya no esté asignado a ningún puesto
      // que tuvo: aprobarlo es prueba de que le correspondió.
      if (item.estado === 'APROBADA' || a.certificadoGanadoEn || a.certificadoCodigo) {
        items.push(item);
        continue;
      }
      if (!deAntes.has(a.capacitacionId)) continue;
      // Lo que estaba en curso sigue visible, pero solo para consulta: ya no se puede terminar.
      else if (item.estado === 'EN_CURSO' || item.estado === 'SIN_INTENTOS')
        consulta.push({ ...item, soloConsulta: true });
      // Lo que nunca empezó del puesto anterior simplemente desaparece.
    }
    items.sort(comparar);
    consulta.sort(comparar);

    const cuenta = (e: Estado) => items.filter((i) => i.estado === e).length;
    const porVencer = items
      .filter((i) => i.estado !== 'APROBADA' && i.diasRestantes !== null)
      .sort((a, b) => a.diasRestantes! - b.diasRestantes!)[0];
    const continuar = items
      .filter((i) => i.estado === 'EN_CURSO' && i.actualizadoEn)
      .sort((a, b) => b.actualizadoEn!.getTime() - a.actualizadoEn!.getTime())[0];

    return {
      trabajador: {
        nombres: usuario.nombres,
        puesto: usuario.puesto?.nombre ?? null,
      },
      hoy,
      sinPuesto: !usuario.puestoId && directas.length === 0,
      resumen: {
        total: items.length,
        pendientes: cuenta('PENDIENTE'),
        enCurso: cuenta('EN_CURSO'),
        sinIntentos: cuenta('SIN_INTENTOS'),
        aprobadas: cuenta('APROBADA'),
        soloConsulta: consulta.length,
        proximoVencimiento: porVencer
          ? {
              id: porVencer.id,
              titulo: porVencer.titulo,
              diasRestantes: porVencer.diasRestantes!,
            }
          : null,
      },
      continuarId: continuar?.id ?? null,
      // Las de solo consulta van al final y no cuentan en el resumen.
      capacitaciones: [...items, ...consulta].map((i) => {
        const { actualizadoEn, ...publico } = i;
        void actualizadoEn;
        return publico;
      }),
    };
  }

  /** Capacitaciones (de `ids`) asignadas a algún puesto que el trabajador tuvo antes. */
  private async dePuestosAnteriores(s: UsuarioSesion, ids: string[]) {
    if (!ids.length) return new Set<string>();
    const puestos = await puestosDelTrabajador(this.db, s);
    if (!puestos?.anteriores.length) return new Set<string>();
    const asignaciones = await this.db.asignacionCapacitacion.findMany({
      where: { capacitacionId: { in: ids }, puestoId: { in: puestos.anteriores } },
      select: { capacitacionId: true },
    });
    return new Set(asignaciones.map((a) => a.capacitacionId));
  }

  /**
   * DEF-16 (HU-20): cápsulas de una capacitación visible para el trabajador, en
   * el orden del recorrido. Mismo filtro que el visor de diapositivas.
   */
  async capsulas(s: UsuarioSesion, capacitacionId: string) {
    if (s.rol !== 'TRABAJADOR' || !s.empresaId) throw new ForbiddenException();
    const puestos = await puestosDelTrabajador(this.db, s);
    if (!puestos) throw new ForbiddenException();
    const curso = await this.db.capacitacion.findFirst({
      where: filtroCapacitacionTrabajador(s, capacitacionId, puestos),
      select: {
        id: true,
        titulo: true,
        _count: { select: { preguntas: { where: { capsulaId: null } } } },
        permitirRetroceder: true,
        permitirRepetirJuegos: true,
        versionCapsulas: true,
        versionPreguntas: true,
        notaMinima: true,
        intentos: true,
        esperaIntentosHoras: true,
        preguntasEvaluacion: true,
        avances: {
          where: { usuarioId: s.id },
          select: {
            reiniciadoEn: true,
            completadoEn: true,
            mejorNota: true,
            intentosUsados: true,
            puntoGuardado: true,
          },
          take: 1,
        },
        capsulas: {
          orderBy: { orden: 'asc' },
          select: {
            id: true,
            titulo: true,
            tipo: true,
            contenido: true,
            revisionesJuego: {
              where: { estado: 'PUBLISHED', intentos: { some: { usuarioId: s.id } } },
              select: { id: true },
              take: 1,
            },
          },
        },
      },
    });
    if (!curso) throw new NotFoundException('La capacitación no existe o no tienes acceso.');
    const avance = curso.avances?.[0];
    const intento = avance?.reiniciadoEn;
    const activos = intento
      ? await this.db.intentoJuego.findMany({
          where: {
            empresaId: s.empresaId,
            usuarioId: s.id,
            completadoEn: { gte: intento },
            revision: { capsula: { capacitacionId }, estado: 'PUBLISHED' },
          },
          select: { revision: { select: { capsulaId: true } } },
        })
      : undefined;
    const juegosCompletados = activos
      ? [...new Set(activos.map(({ revision }) => revision.capsulaId))]
      : curso.capsulas.filter(({ revisionesJuego }) => revisionesJuego?.length).map(({ id }) => id);
    const versionRecorrido =
      curso.permitirRetroceder === undefined
        ? undefined
        : `${curso.versionCapsulas}:${curso.versionPreguntas}`;
    // HU-47 CA2: el último punto guardado, desde el dispositivo que sea.
    const puntoGuardado = avance?.completadoEn
      ? null
      : puntoVigente(avance?.puntoGuardado, versionRecorrido, intento?.toISOString());
    // HU-45: videos que el servidor validó como vistos completos en este intento.
    // HU-46: si les queda una pregunta sin responder bien, todavía no cuentan.
    const hayVideos = curso.capsulas.some(({ tipo }) => tipo === 'VIDEO');
    const [vistos, conPendientes] = hayVideos
      ? await Promise.all([
          this.db.avanceCapsula.findMany({
            where: {
              usuarioId: s.id,
              capacitacionId,
              completadaEn: intento ? { gte: intento } : { not: null },
            },
            select: { capsulaId: true },
          }),
          videosConPreguntasPendientes(this.db, s.id, capacitacionId, intento),
        ])
      : [[], new Set<string>()];
    const reintentarDesde = reintentoDisponibleDesde(
      avance?.completadoEn,
      curso.esperaIntentosHoras ?? 0,
    );
    const videosCompletados = vistos
      .map(({ capsulaId }) => capsulaId)
      .filter((id) => !conPendientes.has(id));
    return {
      id: curso.id,
      titulo: curso.titulo,
      // HU-53: preguntas que tendrá la evaluación final (las que se sortean).
      ...(curso._count?.preguntas
        ? {
            preguntasSueltas: Math.min(
              curso._count.preguntas,
              curso.preguntasEvaluacion ?? curso._count.preguntas,
            ),
          }
        : {}),
      ...(curso.permitirRetroceder === undefined
        ? {}
        : {
            versionRecorrido,
            opcionesReproductor: {
              permitirRetroceder: curso.permitirRetroceder,
              permitirRepetirJuegos: curso.permitirRepetirJuegos,
            },
          }),
      ...(intento ? { intento: intento.toISOString() } : {}),
      ...(avance?.completadoEn &&
      (avance.mejorNota ?? -1) < curso.notaMinima &&
      avance.intentosUsados < curso.intentos
        ? {
            puedeReintentar: true,
            // HU-54: mientras corre la espera, desde cuándo podrá empezar otro intento.
            ...(reintentarDesde ? { reintentarDesde: reintentarDesde.toISOString() } : {}),
          }
        : {}),
      ...(juegosCompletados.length ? { juegosCompletados } : {}),
      ...(puntoGuardado ? { puntoGuardado } : {}),
      ...(videosCompletados.length ? { videosCompletados } : {}),
      capsulas: curso.capsulas.map(({ id, titulo, tipo, contenido }) => ({
        id,
        titulo,
        tipo,
        ...(tipo === 'DIAPOSITIVAS' && esPantalla(contenido) ? { pantalla: true } : {}),
      })),
    };
  }

  /**
   * HU-16: la ejecución del curso (otra HU) debe llamar a esto antes de registrar
   * avance. Solo se avanza en capacitaciones publicadas del puesto actual; las de
   * un puesto anterior quedan solo para consulta.
   */
  async exigirPuedeContinuar(s: UsuarioSesion, capacitacionId: string, ahora = new Date()) {
    const lista = await this.listar(s, ahora);
    const c = lista.capacitaciones.find((x) => x.id === capacitacionId);
    if (c?.soloConsulta) throw new ForbiddenException(MSJ_SOLO_CONSULTA);
    if (!c || !puedeContinuar(c.obligatoria, c.estado)) throw new ForbiddenException();
  }
}
