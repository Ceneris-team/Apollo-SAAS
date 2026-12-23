import { NotFoundException } from '@nestjs/common';
import type { HistorialCapacitacionesDto } from '@apollo/shared/src/dtos/historial-capacitaciones.dto';
import type { PrismaService } from '../prisma/prisma.service';
import { estadoDe, porcentaje } from '../mis-capacitaciones/politica';
import { leerCalificacion, notaDelIntento } from '../mis-capacitaciones/detalle-nota';
import { z } from '@apollo/schemas';

const certificadoAnteriorSchema = z.object({
  curso: z.string(),
  fecha: z.string().refine((fecha) => !Number.isNaN(Date.parse(fecha))),
  nota: z.number().min(0).max(20).optional(),
});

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
          { eventosAprendizaje: { some: { usuarioId, empresaId, tipo: 'CURSO_CALIFICADO' } } },
        ],
      },
      select: {
        id: true,
        titulo: true,
        notaMinima: true,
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
            completadoEn: true,
            certificadosAnteriores: { select: { codigo: true, datos: true } },
          },
        },
        eventosAprendizaje: {
          where: { empresaId, usuarioId, tipo: 'CURSO_CALIFICADO' },
          orderBy: [{ ocurridoEn: 'desc' }, { id: 'desc' }],
          select: { id: true, ocurridoEn: true, datos: true },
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
            reemplazadoPor: { select: { codigo: true } },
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
        const estadoBase = estadoDe(avance, curso.notaMinima, curso.intentos);
        const estado =
          estadoBase === 'SIN_INTENTOS' && avance?.completadoEn && avance.mejorNota !== null
            ? 'DESAPROBADA'
            : estadoBase;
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
          vigente: !c.reemplazadoPor,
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
        return {
          id: curso.id,
          titulo: curso.titulo,
          estado,
          avance:
            estado === 'APROBADA'
              ? 100
              : porcentaje(avance?.capsulasCompletadas ?? 0, curso._count.capsulas),
          nota: avance?.mejorNota ?? null,
          intentosUsados: avance?.intentosUsados ?? 0,
          intentosMaximos: curso.intentos,
          evaluaciones: curso.eventosAprendizaje.map((evento) => {
            const calificacion = leerCalificacion(evento.datos);
            return {
              id: evento.id,
              fecha: evento.ocurridoEn.toISOString(),
              nota: calificacion ? notaDelIntento(calificacion) : null,
            };
          }),
          asignadaEn: fechas[0] ?? null,
          iniciadoEn: avance?.iniciadoEn?.toISOString() ?? null,
          completadoEn: avance?.completadoEn?.toISOString() ?? null,
          aprobadoEn: avance?.aprobadoEn?.toISOString() ?? null,
          certificados: [...certificados, ...anteriores],
        };
      }),
    };
  });
}
