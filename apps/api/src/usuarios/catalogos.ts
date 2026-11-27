import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Injectable,
  Param,
  ParseEnumPipe,
  Post,
} from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import {
  Alcances,
  Roles,
  UsuarioActual,
  type UsuarioSesion,
} from '../auth/decoradores';
import { AreasService } from '../organizacion/areas.service';
import {
  PuestosService,
  puestoDisponible,
} from '../organizacion/puestos.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  estadoSede,
  hoyEnPeru,
  ordenarPorNombre,
} from '../sedes/sedes.service';

export const MSJ_SEDES_EN_SU_PANTALLA =
  'Las sedes se crean desde la pantalla de Sedes';

/** Catálogos mínimos por empresa para asignar a los usuarios (HU-08). */
export enum TipoCatalogo {
  sedes = 'sedes',
  areas = 'areas',
  puestos = 'puestos',
}

export const MSJ_PUESTO_SIN_AREA = 'Selecciona primero el área del puesto';

export class CrearCatalogoDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value,
  )
  @IsString()
  @IsNotEmpty({ message: 'El nombre es obligatorio' })
  @MaxLength(120)
  nombre!: string;

  /** HU-15: obligatorio para puestos (un puesto pertenece a una sola área). */
  @IsOptional()
  @IsUUID('4', { message: MSJ_PUESTO_SIN_AREA })
  areaId?: string;
}

@Injectable()
export class CatalogosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly areas: AreasService,
    private readonly puestos: PuestosService,
  ) {}

  async listar(tipo: TipoCatalogo, empresaId: string) {
    if (tipo === TipoCatalogo.sedes) {
      // HU-14: todas las sedes (para filtrar), marcando cuáles admiten usuarios nuevos.
      const sedes = await this.prisma.sede.findMany({
        where: { empresaId },
        select: {
          id: true,
          nombre: true,
          activa: true,
          vigenciaDesde: true,
          vigenciaHasta: true,
        },
      });
      const hoy = hoyEnPeru();
      return ordenarPorNombre(sedes).map((s) => ({
        id: s.id,
        nombre: s.nombre,
        disponible: estadoSede(s, hoy) === 'ACTIVA',
      }));
    }
    // HU-15: todas (para filtrar), marcando cuáles admiten usuarios nuevos.
    if (tipo === TipoCatalogo.areas) {
      const areas = await this.prisma.area.findMany({
        where: { empresaId },
        select: { id: true, nombre: true, activa: true },
      });
      return ordenarPorNombre(areas).map((a) => ({
        id: a.id,
        nombre: a.nombre,
        disponible: a.activa,
      }));
    }
    const puestos = await this.prisma.puesto.findMany({
      where: { empresaId },
      select: {
        id: true,
        nombre: true,
        areaId: true,
        activo: true,
        area: { select: { activa: true } },
      },
    });
    return ordenarPorNombre(puestos).map((p) => ({
      id: p.id,
      nombre: p.nombre,
      areaId: p.areaId,
      disponible: puestoDisponible(p),
    }));
  }

  /** Alta rápida desde el formulario de usuario, con las mismas reglas que su pantalla. */
  async crear(tipo: TipoCatalogo, empresaId: string, dto: CrearCatalogoDto) {
    // HU-14: las sedes llevan ubicación y vigencia; se crean desde su propia pantalla.
    if (tipo === TipoCatalogo.sedes)
      throw new BadRequestException(MSJ_SEDES_EN_SU_PANTALLA);
    if (tipo === TipoCatalogo.areas) {
      const area = await this.areas.crear(empresaId, dto.nombre);
      return { id: area.id, nombre: area.nombre, disponible: true };
    }
    if (!dto.areaId) throw new BadRequestException(MSJ_PUESTO_SIN_AREA);
    const puesto = await this.puestos.crear(empresaId, {
      nombre: dto.nombre,
      areaId: dto.areaId,
    });
    return {
      id: puesto.id,
      nombre: puesto.nombre,
      areaId: dto.areaId,
      disponible: true,
    };
  }
}

@Roles('ADMINISTRADOR_EMPRESA')
@Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA' })
@Controller('catalogos')
export class CatalogosController {
  constructor(private readonly catalogos: CatalogosService) {}

  @Get(':tipo')
  listar(
    @Param('tipo', new ParseEnumPipe(TipoCatalogo)) tipo: TipoCatalogo,
    @UsuarioActual() sesion: UsuarioSesion,
  ) {
    return this.catalogos.listar(tipo, sesion.empresaId!);
  }

  @Post(':tipo')
  crear(
    @Param('tipo', new ParseEnumPipe(TipoCatalogo)) tipo: TipoCatalogo,
    @Body() dto: CrearCatalogoDto,
    @UsuarioActual() sesion: UsuarioSesion,
  ) {
    return this.catalogos.crear(tipo, sesion.empresaId!, dto);
  }
}
