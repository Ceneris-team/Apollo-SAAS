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
import { IsIn, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { Alcances, Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { PrismaService } from '../prisma/prisma.service';
import { hoyEnPeru } from '../sedes/hoy-en-peru';
import { consultaFormacion, filaFormacion, type FilaFormacionBD } from './reportes-formacion';
import { AlmacenMaterial } from '../materiales/almacen';
import { MaterialesModule } from '../materiales/materiales.module';
import { DocumentosPdfModule } from '../documentos-pdf/documentos-pdf.module';
import { DocumentosPdfService } from '../documentos-pdf/documentos-pdf.service';
import { historialCapacitaciones } from './historial-capacitaciones';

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

  @IsOptional()
  @IsIn(['VENCIDA'])
  estado?: 'VENCIDA';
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
  @Header('Cache-Control', 'private, no-store')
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

  private async empresaReporte(sesion: UsuarioSesion) {
    if (!sesion.empresaId) return 'Apollo';
    const empresa = await this.prisma.empresa.findFirst({
      where: { id: sesion.empresaId },
      select: { razonSocial: true },
    });
    return empresa?.razonSocial?.trim() || 'Apollo';
  }

  @Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR')
  @Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA', SUPERVISOR: 'EMPRESA' })
  @Get('reportes/pdf')
  @Header('Cache-Control', 'private, no-store')
  async reportePdf(@UsuarioActual() sesion: UsuarioSesion, @Query() consulta: ReporteDto) {
    const reporte = await this.obtenerReportes(sesion, consulta);
    const [limite, empresa] = await Promise.all([
      this.limiteSupervisor(sesion),
      this.empresaReporte(sesion),
    ]);
    const pdf = await this.documentosPdf.reporte(reporte.items, reporte.pagina, limite, empresa);
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: `attachment; filename="reporte-formacion-pagina-${reporte.pagina}.pdf"`,
    });
  }

  private async obtenerReportes(sesion: UsuarioSesion, consulta: ReporteDto) {
    const usuario = alcance(sesion, consulta);
    const hoy = hoyEnPeru();
    const filas = await this.prisma.$queryRaw<FilaFormacionBD[]>(
      consultaFormacion(usuario, hoy, consulta.pagina, POR_PAGINA, consulta.estado === 'VENCIDA'),
    );
    return pagina(
      filas.map((fila) => filaFormacion(fila, hoy)),
      consulta.pagina,
    );
  }

  @Roles('ADMINISTRADOR_EMPRESA')
  @Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA' })
  @Get('trabajadores/:id/historial')
  @Header('Cache-Control', 'private, no-store')
  async historial(@UsuarioActual() sesion: UsuarioSesion, @Param('id', ParseUUIDPipe) id: string) {
    if (sesion.rol !== 'ADMINISTRADOR_EMPRESA' || !sesion.empresaId) throw new ForbiddenException();
    return historialCapacitaciones(this.prisma, sesion.empresaId, id);
  }

  @Roles('ADMINISTRADOR_EMPRESA')
  @Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA' })
  @Get('trabajadores/:id/historial/pdf')
  @Header('Cache-Control', 'private, no-store')
  async historialPdf(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const historial = await this.historial(sesion, id);
    const pdf = await this.documentosPdf.historialCapacitaciones(historial);
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: `attachment; filename="historial-capacitaciones-${id}.pdf"`,
    });
  }
}

@Module({
  imports: [DocumentosPdfModule, MaterialesModule],
  controllers: [EspaciosController],
})
export class EspaciosModule {}
