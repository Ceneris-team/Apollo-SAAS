import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Put,
  Query,
} from '@nestjs/common';
import { IsInt, Max, Min, ValidateIf } from 'class-validator';
import { Alcances, Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { Opcional } from '../validacion';
import { VIGENCIA_MAX_MESES, VIGENCIA_MIN_MESES } from './vigencia';
import { MSJ_VIGENCIA_INVALIDA, VigenciaService } from './vigencia.service';

const mensaje = { message: MSJ_VIGENCIA_INVALIDA };

export class GuardarVigenciaDto {
  /** null: la capacitación no vence. */
  @ValidateIf((_objeto, valor) => valor !== null)
  @IsInt(mensaje)
  @Min(VIGENCIA_MIN_MESES, mensaje)
  @Max(VIGENCIA_MAX_MESES, mensaje)
  vigenciaMeses!: number | null;

  /** Trabajadores que el administrador aceptó dejar vencidos de inmediato. */
  @Opcional()
  @IsInt()
  @Min(0)
  trabajadoresConfirmados?: number;
}

@Roles('ADMINISTRADOR_EMPRESA')
@Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA' })
@Controller('capacitaciones/:id/vigencia')
export class VigenciaController {
  constructor(private readonly servicio: VigenciaService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  consultar(@UsuarioActual() s: UsuarioSesion, @Param('id', ParseUUIDPipe) id: string) {
    return this.servicio.consultar(s, id);
  }

  @Get('impacto')
  @Header('Cache-Control', 'private, no-store')
  impacto(
    @UsuarioActual() s: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('meses', ParseIntPipe) meses: number,
  ) {
    return this.servicio.impacto(s, id, meses);
  }

  @Put()
  guardar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GuardarVigenciaDto,
  ) {
    return this.servicio.guardar(s, id, dto.vigenciaMeses, dto.trabajadoresConfirmados);
  }
}
