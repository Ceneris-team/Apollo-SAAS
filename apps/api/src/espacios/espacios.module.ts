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

function alcance(sesion: UsuarioSesion, filtros: ReporteDto = new ReporteDto()) {
  const { empresaId, rol, sedeId, areaId } = sesion;
  if (!empresaId || (rol !== 'ADMINISTRADOR_EMPRESA' && rol !== 'SUPERVISOR'))
    throw new ForbiddenException();
  if (rol === 'SUPERVISOR') {
    if (
      !sedeId ||
      !areaId ||
      (filtros.sedeId && filtros.sedeId !== sedeId) ||
      (filtros.areaId && filtros.areaId !== areaId)
    )
      throw new ForbiddenException('El equipo se limita a tu sede y área asignadas.');
    return { empresaId, sedeId, areaId, rol: 'TRABAJADOR' as const };
  }
  return { empresaId, sedeId: filtros.sedeId, areaId: filtros.areaId, rol: 'TRABAJADOR' as const };
}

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
@Alcances({ SUPERVISOR: 'SEDE_AREA' })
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

  @Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR')
  @Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA', SUPERVISOR: 'SEDE_AREA' })
  @Get('reportes')
  async reportes(@UsuarioActual() sesion: UsuarioSesion, @Query() consulta: ReporteDto) {
    return this.obtenerReportes(sesion, consulta);
  }

  @Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR')
  @Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA', SUPERVISOR: 'SEDE_AREA' })
  @Get('reportes/pdf')
  @Header('Cache-Control', 'private, no-store')
  async reportePdf(@UsuarioActual() sesion: UsuarioSesion, @Query() consulta: ReporteDto) {
    const reporte = await this.obtenerReportes(sesion, consulta);
    const pdf = await this.documentosPdf.reporte(reporte.items, reporte.pagina);
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: `attachment; filename="reporte-formacion-pagina-${reporte.pagina}.pdf"`,
    });
  }

  private async obtenerReportes(sesion: UsuarioSesion, consulta: ReporteDto) {
    const usuario = alcance(sesion, consulta);
    const filas = await this.prisma.avanceCapacitacion.findMany({
      where: { usuario, capacitacion: { empresaId: usuario.empresaId, estado: 'PUBLISHED' } },
      select: {
        id: true,
        capsulasCompletadas: true,
        mejorNota: true,
        usuario: {
          select: {
            nombres: true,
            apellidos: true,
            sede: { select: { nombre: true } },
            area: { select: { nombre: true } },
          },
        },
        capacitacion: {
          select: { titulo: true, notaMinima: true, _count: { select: { capsulas: true } } },
        },
      },
      orderBy: [{ actualizadoEn: 'desc' }, { id: 'asc' }],
      skip: (consulta.pagina - 1) * POR_PAGINA,
      take: POR_PAGINA + 1,
    });
    return pagina(
      filas.map((fila) => {
        const aprobada = fila.mejorNota !== null && fila.mejorNota >= fila.capacitacion.notaMinima;
        return {
          id: fila.id,
          trabajador: `${fila.usuario.nombres} ${fila.usuario.apellidos}`,
          sede: fila.usuario.sede?.nombre ?? null,
          area: fila.usuario.area?.nombre ?? null,
          capacitacion: fila.capacitacion.titulo,
          nota: fila.mejorNota,
          aprobada,
          avance: aprobada
            ? 100
            : porcentaje(fila.capsulasCompletadas, fila.capacitacion._count.capsulas),
        };
      }),
      consulta.pagina,
    );
  }
}

@Module({
  imports: [DocumentosPdfModule, MaterialesModule],
  controllers: [EspaciosController],
})
export class EspaciosModule {}
