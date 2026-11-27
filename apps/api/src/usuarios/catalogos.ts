import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Injectable,
  Param,
  ParseEnumPipe,
  Post,
} from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Prisma } from '../generated/prisma/client';
import { Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { PrismaService } from '../prisma/prisma.service';
import { escaparLike, estadoSede, hoyEnPeru, ordenarPorNombre } from '../sedes/sedes.service';

export const MSJ_SEDES_EN_SU_PANTALLA = 'Las sedes se crean desde la pantalla de Sedes';

/** Catálogos mínimos por empresa para asignar a los usuarios (HU-08). */
export enum TipoCatalogo {
  sedes = 'sedes',
  areas = 'areas',
  puestos = 'puestos',
}

const ETIQUETA: Record<TipoCatalogo, string> = {
  sedes: 'una sede',
  areas: 'un área',
  puestos: 'un puesto',
};

export class CrearCatalogoDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value,
  )
  @IsString()
  @IsNotEmpty({ message: 'El nombre es obligatorio' })
  @MaxLength(120)
  nombre!: string;
}

@Injectable()
export class CatalogosService {
  constructor(private readonly prisma: PrismaService) {}

  // Los tres modelos tienen la misma forma (id, empresaId, nombre).
  private delegado(tipo: TipoCatalogo) {
    const delegados = { sedes: this.prisma.sede, areas: this.prisma.area, puestos: this.prisma.puesto };
    return delegados[tipo] as unknown as typeof this.prisma.sede;
  }

  async listar(tipo: TipoCatalogo, empresaId: string) {
    if (tipo === TipoCatalogo.sedes) {
      // HU-14: todas las sedes (para filtrar), marcando cuáles admiten usuarios nuevos.
      const sedes = await this.prisma.sede.findMany({
        where: { empresaId },
        select: { id: true, nombre: true, activa: true, vigenciaDesde: true, vigenciaHasta: true },
      });
      const hoy = hoyEnPeru();
      return ordenarPorNombre(sedes).map((s) => ({ id: s.id, nombre: s.nombre, disponible: estadoSede(s, hoy) === 'ACTIVA' }));
    }
    return ordenarPorNombre(
      await this.delegado(tipo).findMany({
        where: { empresaId },
        select: { id: true, nombre: true },
      }),
    );
  }

  async crear(tipo: TipoCatalogo, empresaId: string, nombre: string) {
    // HU-14: las sedes llevan ubicación y vigencia; se crean desde su propia pantalla.
    if (tipo === TipoCatalogo.sedes) throw new BadRequestException(MSJ_SEDES_EN_SU_PANTALLA);
    const existente = await this.delegado(tipo).findFirst({
      where: { empresaId, nombre: { equals: escaparLike(nombre), mode: 'insensitive' } },
      select: { id: true },
    });
    const msj = `Ya existe ${ETIQUETA[tipo]} con ese nombre`;
    if (existente) throw new ConflictException(msj);
    try {
      return await this.delegado(tipo).create({
        data: { empresaId, nombre },
        select: { id: true, nombre: true },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(msj);
      }
      throw error;
    }
  }
}

@Roles('ADMINISTRADOR_EMPRESA')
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
    return this.catalogos.crear(tipo, sesion.empresaId!, dto.nombre);
  }
}
