import { NotFoundException } from '@nestjs/common';
import type {
  AprobacionHistoricaDto,
  HistorialCapacitacionesDto,
} from '@apollo/shared/src/dtos/historial-capacitaciones.dto';
import type { PrismaService } from '../prisma/prisma.service';
import { estadoDe, porcentaje } from '../mis-capacitaciones/politica';
import { leerCalificacion, notaDelIntento } from '../mis-capacitaciones/detalle-nota';
import { z } from '@apollo/schemas';
import { datosEstadoCertificado, estadoCertificado } from '../capacitaciones/vigencia';

const certificadoAnteriorSchema = z.object({
  curso: z.string(),
  fecha: z.string().refine((fecha) => !Number.isNaN(Date.parse(fecha))),
  nota: z.number().min(0).max(20).optional(),
});

const fechaHistorica = z.string().refine((fecha) => !Number.isNaN(Date.parse(fecha)));
const aprobacionHistoricaSchema = z.object({
  aprobacionHistorica: z.object({
    titulo: z.string(),
    nota: z.number().min(0).max(20).nullable(),
    notaMinima: z.number().min(0).max(20).nullable(),
    version: z.string().nullable(),
    aprobadoEn: fechaHistorica,
    completadoEn: fechaHistorica,
    iniciadoEn: fechaHistorica.nullable(),
    asignadaEn: fechaHistorica.nullable(),
    intentosUsados: z.number().int().nonnegative().nullable(),
    intentosMaximos: z.number().int().nonnegative().nullable(),
  }),
});

function leerAprobacion(datos: unknown): AprobacionHistoricaDto | null {
  const resultado = aprobacionHistoricaSchema.safeParse(datos);
  if (!resultado.success) return null;
  const aprobacion = resultado.data.aprobacionHistorica;
  return { ...aprobacion, aprobadoEn: new Date(aprobacion.aprobadoEn).toISOString() };
}

/** HU-68: asignaciones actuales y registros históricos, incluso si el curso se despublicó. */
export async function historialCapacitaciones(
  prisma: PrismaService,
  empresaId: string,
  usuarioId: string,
): Promise<HistorialCapacitacionesDto> {
  return prisma.$transaction(async (tx) => {
    const usuario = await tx.usuario.findFirst({
      where: { id: usuarioId, empresaId, rol: 'TRABAJADOR' },
      select: {
        nombres: true,
        apellidos: true,
        puestoId: true,
        sede: { select: { nombre: true } },
        area: { select: { nombre: true } },
        puesto: { select: { nombre: true } },
      },
    });
    if (!usuario) throw new NotFoundException('Trabajador no encontrado.');

    const asignado = {
      OR: [
        { asignacionesDirectas: { some: { empresaId, usuarioId } } },
        ...(usuario.puestoId ? [{ asignaciones: { some: { puestoId: usuario.puestoId } } }] : []),
      ],
    };
    const cursos = await tx.capacitacion.findMany({
      where: {
        empresaId,
        OR: [
          { estado: 'PUBLISHED', ...asignado },
          { avances: { some: { usuarioId } } },
          { certificados: { some: { usuarioId, empresaId } } },
          {
            eventosAprendizaje: {
              some: {
                usuarioId,
                empresaId,
                tipo: { in: ['CURSO_CALIFICADO', 'CURSO_APROBADO_HISTORICO'] },
              },
            },
          },
        ],
      },
      select: {
        id: true,
        titulo: true,
        intentos: true,
        _count: { select: { capsulas: true } },
        asignaciones: {
          where: { puestoId: usuario.puestoId ?? { in: [] } },
          select: { creadoEn: true },
        },
        asignacionesDirectas: { where: { empresaId, usuarioId }, select: { creadoEn: true } },
        avances: {
          where: { usuarioId },
          select: {
            capsulasCompletadas: true,
            mejorNota: true,
            intentosUsados: true,
            iniciadoEn: true,
            aprobadoEn: true,
            certificadoGanadoEn: true,
            certificadoGanadoNota: true,
            completadoEn: true,
            certificadosAnteriores: { select: { codigo: true, datos: true } },
          },
        },
        eventosAprendizaje: {
          where: {
            empresaId,
            usuarioId,
            tipo: { in: ['CURSO_CALIFICADO', 'CURSO_APROBADO_HISTORICO'] },
          },
          orderBy: [{ ocurridoEn: 'desc' }, { id: 'desc' }],
          select: { id: true, ocurridoEn: true, tipo: true, datos: true },
        },
        certificados: {
          where: { empresaId, usuarioId },
          orderBy: { emitidoEn: 'desc' },
          select: {
            codigo: true,
            capacitacionTitulo: true,
            nota: true,
            aprobadoEn: true,
            emitidoEn: true,
            ...datosEstadoCertificado,
          },
        },
      },
      orderBy: [{ titulo: 'asc' }, { id: 'asc' }],
    });
    return {
      trabajador: `${usuario.nombres} ${usuario.apellidos}`,
      sede: usuario.sede?.nombre ?? null,
      area: usuario.area?.nombre ?? null,
      puesto: usuario.puesto?.nombre ?? null,
      capacitaciones: cursos.map((curso) => {
        const avance = curso.avances[0] ?? null;
        const fechas = [
          ...(usuario.puestoId ? curso.asignaciones : []),
          ...curso.asignacionesDirectas,
        ]
          .map((a) => a.creadoEn.toISOString())
          .sort();
        const certificados = curso.certificados.map((c) => ({
          codigo: c.codigo,
          titulo: c.capacitacionTitulo,
          nota: c.nota,
          aprobadoEn: c.aprobadoEn.toISOString(),
          emitidoEn: c.emitidoEn.toISOString(),
          vigente: estadoCertificado(c) === 'Vigente',
          ...(estadoCertificado(c) === 'Vencido' ? { vencido: true } : {}),
        }));
        const anteriores = (avance?.certificadosAnteriores ?? []).flatMap((c) => {
          const datos = certificadoAnteriorSchema.safeParse(c.datos);
          if (!datos.success || certificados.some((actual) => actual.codigo === c.codigo))
            return [];
          return [
            {
              codigo: c.codigo,
              titulo: datos.data.curso,
              nota: datos.data.nota ?? null,
              aprobadoEn: datos.data.fecha,
              emitidoEn: null,
              vigente: false,
            },
          ];
        });
        const todosCertificados = [...certificados, ...anteriores];

        // La primera aprobación acreditada es el resultado principal del curso;
        // las reactivaciones pueden añadir aprobaciones, pero no sustituirlo.
        const porFecha = new Map<string, AprobacionHistoricaDto>();
        const agregar = (aprobacion: AprobacionHistoricaDto) => {
          const aprobadoEn = new Date(aprobacion.aprobadoEn).toISOString();
          if (!porFecha.has(aprobadoEn)) porFecha.set(aprobadoEn, { ...aprobacion, aprobadoEn });
        };
        for (const evento of curso.eventosAprendizaje) {
          const aprobacion = leerAprobacion(evento.datos);
          if (aprobacion) agregar(aprobacion);
        }
        // Compatibilidad con registros aprobados anteriores al snapshot. Una
        // nota mínima vigente nunca es evidencia de una aprobación histórica.
        const legado = (aprobadoEn: string, titulo: string, nota: number | null) => {
          const mismoIntento = avance?.aprobadoEn?.toISOString() === aprobadoEn;
          agregar({
            titulo,
            nota,
            notaMinima: null,
            version: null,
            aprobadoEn,
            completadoEn: mismoIntento
              ? (avance?.completadoEn?.toISOString() ?? aprobadoEn)
              : aprobadoEn,
            iniciadoEn: mismoIntento ? (avance?.iniciadoEn?.toISOString() ?? null) : null,
            asignadaEn: fechas.find((fecha) => fecha <= aprobadoEn) ?? null,
            intentosUsados: mismoIntento ? (avance?.intentosUsados ?? null) : null,
            intentosMaximos: null,
          });
        };
        for (const certificado of todosCertificados) {
          legado(
            new Date(certificado.aprobadoEn).toISOString(),
            certificado.titulo,
            certificado.nota,
          );
        }
        if (avance?.certificadoGanadoEn) {
          legado(
            avance.certificadoGanadoEn.toISOString(),
            curso.titulo,
            avance.certificadoGanadoNota ?? null,
          );
        }
        if (avance?.aprobadoEn) {
          legado(avance.aprobadoEn.toISOString(), curso.titulo, avance.mejorNota ?? null);
        }
        const aprobaciones = [...porFecha.values()].sort((a, b) =>
          a.aprobadoEn.localeCompare(b.aprobadoEn),
        );
        const primera = aprobaciones[0];
        const estadoBase = primera
          ? 'APROBADA'
          : estadoDe(avance, Number.POSITIVE_INFINITY, curso.intentos);
        const estado =
          estadoBase === 'SIN_INTENTOS' && avance?.completadoEn && avance.mejorNota !== null
            ? 'DESAPROBADA'
            : estadoBase;
        return {
          id: curso.id,
          titulo: primera?.titulo ?? curso.titulo,
          estado,
          avance:
            estado === 'APROBADA'
              ? 100
              : porcentaje(avance?.capsulasCompletadas ?? 0, curso._count.capsulas),
          nota: primera ? primera.nota : (avance?.mejorNota ?? null),
          intentosUsados: primera ? primera.intentosUsados : (avance?.intentosUsados ?? 0),
          intentosMaximos: primera ? primera.intentosMaximos : curso.intentos,
          aprobaciones,
          evaluaciones: curso.eventosAprendizaje
            .filter((evento) => evento.tipo !== 'CURSO_APROBADO_HISTORICO')
            .map((evento) => {
              const calificacion = leerCalificacion(evento.datos);
              return {
                id: evento.id,
                fecha: evento.ocurridoEn.toISOString(),
                nota: calificacion ? notaDelIntento(calificacion) : null,
              };
            }),
          asignadaEn: primera ? primera.asignadaEn : (fechas[0] ?? null),
          iniciadoEn: primera ? primera.iniciadoEn : (avance?.iniciadoEn?.toISOString() ?? null),
          completadoEn: primera
            ? primera.completadoEn
            : (avance?.completadoEn?.toISOString() ?? null),
          aprobadoEn: primera?.aprobadoEn ?? null,
          certificados: todosCertificados,
        };
      }),
    };
  });
}
