import {
  Controller,
  ForbiddenException,
  Get,
  Header,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Query,
  Redirect,
  StreamableFile,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { Alcances, Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { PrismaService } from '../prisma/prisma.service';
import { porcentaje } from '../mis-capacitaciones/politica';
import { AlmacenMaterial } from '../materiales/almacen';
import { MaterialesModule } from '../materiales/materiales.module';
import { DocumentosPdfModule } from '../documentos-pdf/documentos-pdf.module';
import { DocumentosPdfService } from '../documentos-pdf/documentos-pdf.service';

class PaginaDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100_000)
  pagina = 1;
}

class ReporteDto extends PaginaDto {
  @IsOptional()
  @IsUUID()
  sedeId?: string;

  @IsOptional()
  @IsUUID()
  areaId?: string;
}

const POR_PAGINA = 25;

/**
 * HU-12 (CA3): el supervisor solo ve trabajadores de su sede y área. Si le falta
 * una de las dos, se limita a la que tenga; sin ninguna no ve a nadie.
 */
export function alcance(sesion: UsuarioSesion, filtros: ReporteDto = new ReporteDto()) {
  const { empresaId, rol, sedeId, areaId } = sesion;
  if (!empresaId || (rol !== 'ADMINISTRADOR_EMPRESA' && rol !== 'SUPERVISOR'))
    throw new ForbiddenException();
  if (rol === 'SUPERVISOR') {
    if (!sedeId && !areaId) throw new ForbiddenException(MSJ_SIN_ALCANCE);
    if (
      (filtros.sedeId && filtros.sedeId !== sedeId) ||
      (filtros.areaId && filtros.areaId !== areaId)
    )
      throw new ForbiddenException('El equipo se limita a tu sede y área asignadas.');
    return {
      empresaId,
      ...(sedeId ? { sedeId } : {}),
      ...(areaId ? { areaId } : {}),
      rol: 'TRABAJADOR' as const,
    };
  }
  return { empresaId, sedeId: filtros.sedeId, areaId: filtros.areaId, rol: 'TRABAJADOR' as const };
}

export const MSJ_SIN_ALCANCE =
  'No tienes una sede ni un área asignadas. Pide a tu administrador que te las asigne.';

function pagina<T>(filas: T[], numero: number) {
  return {
    items: filas.slice(0, POR_PAGINA),
    pagina: numero,
    siguiente: filas.length > POR_PAGINA,
  };
}

function cursosAsignados(sesion: UsuarioSesion) {
  const trabajadores = alcance(sesion);
  return {
    empresaId: trabajadores.empresaId,
    estado: 'PUBLISHED' as const,
    asignaciones: {
      some: {
        puesto: {
          empresaId: trabajadores.empresaId,
          usuarios: { some: { ...trabajadores, activo: true } },
        },
      },
    },
  };
}

@Roles('SUPERVISOR')
@Alcances({ SUPERVISOR: 'EMPRESA' })
@Controller('espacios')
export class EspaciosController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly almacen: AlmacenMaterial,
    private readonly documentosPdf: DocumentosPdfService,
  ) {}

  @Get('equipo')
  @Header('Cache-Control', 'private, no-store')
  async equipo(@UsuarioActual() sesion: UsuarioSesion, @Query() consulta: PaginaDto) {
    const where = alcance(sesion);
    const [filas, activos, total] = await this.prisma.$transaction((tx) =>
      Promise.all([
        tx.usuario.findMany({
          where,
          select: {
            id: true,
            nombres: true,
            apellidos: true,
            activo: true,
            tipoDocumento: true,
            numeroDocumento: true,
            puesto: { select: { nombre: true } },
          },
          orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }, { id: 'asc' }],
          skip: (consulta.pagina - 1) * POR_PAGINA,
          take: POR_PAGINA + 1,
        }),
        tx.usuario.count({ where: { ...where, activo: true } }),
        tx.usuario.count({ where }),
      ]),
    );
    const equipo = filas.map(({ tipoDocumento, numeroDocumento, ...trabajador }) => ({
      ...trabajador,
      dni: tipoDocumento === 'DNI' ? numeroDocumento : null,
    }));
    return { ...pagina(equipo, consulta.pagina), activos, total };
  }

  @Get('capacitaciones-equipo')
  async capacitaciones(@UsuarioActual() sesion: UsuarioSesion, @Query() consulta: PaginaDto) {
    const filas = await this.prisma.capacitacion.findMany({
      where: cursosAsignados(sesion),
      select: { id: true, titulo: true, categoria: true, notaMinima: true },
      orderBy: [{ titulo: 'asc' }, { id: 'asc' }],
      skip: (consulta.pagina - 1) * POR_PAGINA,
      take: POR_PAGINA + 1,
    });
    return pagina(filas, consulta.pagina);
  }

  @Get('archivos-equipo')
  async archivos(@UsuarioActual() sesion: UsuarioSesion, @Query() consulta: PaginaDto) {
    const capacitacion = cursosAsignados(sesion);
    const filas = await this.prisma.materialCapacitacion.findMany({
      where: { empresaId: capacitacion.empresaId, estado: 'LISTO', capacitacion },
      select: { id: true, nombre: true, bytes: true, capacitacion: { select: { titulo: true } } },
      orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
      skip: (consulta.pagina - 1) * POR_PAGINA,
      take: POR_PAGINA + 1,
    });
    return pagina(
      filas.map(({ bytes, ...archivo }) => ({ ...archivo, bytes: Number(bytes) })),
      consulta.pagina,
    );
  }

  @Get('archivos-equipo/:id')
  @Header('Cache-Control', 'private, no-store')
  @Redirect()
  async abrirArchivo(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const capacitacion = cursosAsignados(sesion);
    const archivo = await this.prisma.materialCapacitacion.findFirst({
      where: { id, empresaId: capacitacion.empresaId, estado: 'LISTO', capacitacion },
      select: { claveS3: true },
    });
    if (!archivo) throw new NotFoundException('El archivo no está disponible para tu equipo.');
    return {
      url: await this.almacen.firmarLectura(archivo.claveS3, new Date(), 60),
      statusCode: 302,
    };
  }

  // HU-12 (CA3): el alcance del supervisor (sede y/o área) lo aplica `alcance()`.
  @Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR')
  @Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA', SUPERVISOR: 'EMPRESA' })
  @Get('reportes')
  async reportes(@UsuarioActual() sesion: UsuarioSesion, @Query() consulta: ReporteDto) {
    // Sin sede ni área no hay equipo que mostrar: la pantalla explica qué pedir.
    if (sesion.rol === 'SUPERVISOR' && !sesion.sedeId && !sesion.areaId)
      return { items: [], pagina: 1, siguiente: false, alcance: { sede: null, area: null } };
    const reporte = await this.obtenerReportes(sesion, consulta);
    return { ...reporte, alcance: await this.limiteSupervisor(sesion) };
  }

  /** Nombres de la sede y el área que limitan al supervisor; null para el administrador. */
  private async limiteSupervisor(sesion: UsuarioSesion) {
    if (sesion.rol !== 'SUPERVISOR' || !sesion.empresaId) return null;
    const empresaId = sesion.empresaId;
    const [sede, area] = await Promise.all([
      sesion.sedeId
        ? this.prisma.sede.findFirst({
            where: { id: sesion.sedeId, empresaId },
            select: { nombre: true },
          })
        : null,
      sesion.areaId
        ? this.prisma.area.findFirst({
            where: { id: sesion.areaId, empresaId },
            select: { nombre: true },
          })
        : null,
    ]);
    return { sede: sede?.nombre ?? null, area: area?.nombre ?? null };
  }

  @Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR')
  @Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA', SUPERVISOR: 'EMPRESA' })
  @Get('reportes/pdf')
  @Header('Cache-Control', 'private, no-store')
  async reportePdf(@UsuarioActual() sesion: UsuarioSesion, @Query() consulta: ReporteDto) {
    const reporte = await this.obtenerReportes(sesion, consulta);
    const pdf = await this.documentosPdf.reporte(
      reporte.items,
      reporte.pagina,
      await this.limiteSupervisor(sesion),
    );
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: `attachment; filename="reporte-formacion-pagina-${reporte.pagina}.pdf"`,
    });
  }

  private async obtenerReportes(sesion: UsuarioSesion, consulta: ReporteDto) {
    const usuario = alcance(sesion, consulta);
    const [avances, trabajadores] = await Promise.all([
      this.prisma.avanceCapacitacion.findMany({
        where: { usuario, capacitacion: { empresaId: usuario.empresaId, estado: 'PUBLISHED' } },
        select: {
          id: true,
          usuarioId: true,
          capacitacionId: true,
          capsulasCompletadas: true,
          mejorNota: true,
          intentosUsados: true,
          usuario: {
            select: {
              nombres: true,
              apellidos: true,
              sede: { select: { nombre: true } },
              area: { select: { nombre: true } },
            },
          },
          capacitacion: {
            select: {
              titulo: true,
              notaMinima: true,
              intentos: true,
              _count: { select: { capsulas: true } },
            },
          },
        },
      }),
      // DEF-168: trabajadores vigentes del alcance para incluir a los asignados que no empezaron.
      this.prisma.usuario.findMany({
        where: { ...usuario, activo: true },
        select: {
          id: true,
          nombres: true,
          apellidos: true,
          puestoId: true,
          sede: { select: { nombre: true } },
          area: { select: { nombre: true } },
        },
      }),
    ]);

    const iniciados = new Set(avances.map((a) => `${a.usuarioId}:${a.capacitacionId}`));
    const filas = [
      ...avances.map((fila) => {
        const aprobada = fila.mejorNota !== null && fila.mejorNota >= fila.capacitacion.notaMinima;
        const desaprobada =
          !aprobada &&
          fila.mejorNota !== null &&
          fila.intentosUsados >= fila.capacitacion.intentos &&
          fila.capsulasCompletadas >= fila.capacitacion._count.capsulas;
        const estado: 'Aprobada' | 'Desaprobada' | 'En progreso' = aprobada
          ? 'Aprobada'
          : desaprobada
            ? 'Desaprobada'
            : 'En progreso';
        return {
          id: fila.id,
          trabajador: `${fila.usuario.nombres} ${fila.usuario.apellidos}`,
          sede: fila.usuario.sede?.nombre ?? null,
          area: fila.usuario.area?.nombre ?? null,
          capacitacion: fila.capacitacion.titulo,
          nota: fila.mejorNota as number | null,
          aprobada,
          estado,
          intentosUsados: fila.intentosUsados,
          intentosPermitidos: fila.capacitacion.intentos,
          avance: aprobada
            ? 100
            : porcentaje(fila.capsulasCompletadas, fila.capacitacion._count.capsulas),
        };
      }),
      // DEF-168: asignado sin avance → aparece con 0 % y sin nota.
      ...(await this.asignadosSinAvance(usuario.empresaId, trabajadores, iniciados)),
    ].sort(
      (a, b) =>
        a.trabajador.localeCompare(b.trabajador, 'es') ||
        a.capacitacion.localeCompare(b.capacitacion, 'es'),
    );

    const desde = (consulta.pagina - 1) * POR_PAGINA;
    return pagina(filas.slice(desde, desde + POR_PAGINA + 1), consulta.pagina);
  }

  /**
   * DEF-168: por cada trabajador del alcance, las capacitaciones publicadas que
   * tiene asignadas (directa o por puesto) y en las que aún no registra avance.
   */
  private async asignadosSinAvance(
    empresaId: string,
    trabajadores: {
      id: string;
      nombres: string;
      apellidos: string;
      puestoId: string | null;
      sede: { nombre: string } | null;
      area: { nombre: string } | null;
    }[],
    iniciados: Set<string>,
  ) {
    const ids = trabajadores.map((t) => t.id);
    if (!ids.length) return [];
    const puestoIds = [
      ...new Set(trabajadores.map((t) => t.puestoId).filter((p): p is string => Boolean(p))),
    ];
    const cursos = await this.prisma.capacitacion.findMany({
      where: {
        empresaId,
        estado: 'PUBLISHED',
        OR: [
          { asignacionesDirectas: { some: { usuarioId: { in: ids } } } },
          ...(puestoIds.length
            ? [{ asignaciones: { some: { puestoId: { in: puestoIds } } } }]
            : []),
        ],
      },
      select: {
        id: true,
        titulo: true,
        intentos: true,
        asignacionesDirectas: { where: { usuarioId: { in: ids } }, select: { usuarioId: true } },
        asignaciones: { where: { puestoId: { in: puestoIds } }, select: { puestoId: true } },
      },
    });
    const filas: {
      id: string;
      trabajador: string;
      sede: string | null;
      area: string | null;
      capacitacion: string;
      nota: number | null;
      aprobada: boolean;
      avance: number;
    }[] = [];
    for (const curso of cursos) {
      const directos = new Set(curso.asignacionesDirectas.map((a) => a.usuarioId));
      const puestos = new Set(curso.asignaciones.map((a) => a.puestoId));
      for (const t of trabajadores) {
        const asignado = directos.has(t.id) || (t.puestoId !== null && puestos.has(t.puestoId));
        if (!asignado || iniciados.has(`${t.id}:${curso.id}`)) continue;
        filas.push({
          id: `${t.id}:${curso.id}`,
          trabajador: `${t.nombres} ${t.apellidos}`,
          sede: t.sede?.nombre ?? null,
          area: t.area?.nombre ?? null,
          capacitacion: curso.titulo,
          nota: null,
          aprobada: false,
          avance: 0,
        });
      }
    }
    return filas;
  }
}

@Module({
  imports: [DocumentosPdfModule, MaterialesModule],
  controllers: [EspaciosController],
})
export class EspaciosModule {}
