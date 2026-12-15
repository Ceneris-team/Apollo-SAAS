import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { IsBoolean, IsIn, IsString, MaxLength } from 'class-validator';
import { Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { RevisionCursoService } from './revision-curso.service';

class ObservacionesDto {
  @IsString() @MaxLength(2000) observaciones!: string;
}

class OpcionesReproductorDto {
  @IsBoolean() permitirRetroceder!: boolean;
  @IsBoolean() permitirRepetirJuegos!: boolean;
}

class ModoCursoDto {
  @IsIn(['demo', 'revision']) modo!: 'demo' | 'revision';
}

@Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR')
@Controller('capacitaciones/:cursoId/revision')
export class RevisionCursoController {
  constructor(private readonly servicio: RevisionCursoService) {}

  @Get()
  consultar(@UsuarioActual() s: UsuarioSesion, @Param('cursoId', ParseUUIDPipe) id: string) {
    return this.servicio.consultar(s, id);
  }
  @Roles('ADMINISTRADOR_EMPRESA')
  @Put('reproductor')
  configurarReproductor(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) id: string,
    @Body() opciones: OpcionesReproductorDto,
  ) {
    return this.servicio.configurarReproductor(s, id, opciones);
  }
  @Post('enviar')
  enviar(@UsuarioActual() s: UsuarioSesion, @Param('cursoId', ParseUUIDPipe) id: string) {
    return this.servicio.transicion(s, id, 'enviar');
  }
  @Roles('ADMINISTRADOR_EMPRESA')
  @Post('devolver')
  devolver(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) id: string,
    @Body() dto: ObservacionesDto,
  ) {
    return this.servicio.transicion(s, id, 'devolver', dto.observaciones);
  }
  /** HU-12 (CA2): el supervisor puede intentarlo, pero el servicio lo envía a revisión. */
  @Post('publicar')
  publicar(@UsuarioActual() s: UsuarioSesion, @Param('cursoId', ParseUUIDPipe) id: string) {
    return this.servicio.transicion(s, id, 'publicar');
  }
  @Roles('ADMINISTRADOR_EMPRESA')
  @Post('modo')
  cambiarModo(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) id: string,
    @Body() dto: ModoCursoDto,
  ) {
    return this.servicio.transicion(s, id, dto.modo === 'demo' ? 'demo' : 'revisarPublicada');
  }
  @Roles('ADMINISTRADOR_EMPRESA')
  @Get('trabajadores')
  trabajadores(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) id: string,
    @Query('q') q?: string,
  ) {
    return this.servicio.trabajadores(s, id, typeof q === 'string' ? q : '');
  }
  @Roles('ADMINISTRADOR_EMPRESA')
  @Put('trabajadores/:usuarioId')
  agregar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) id: string,
    @Param('usuarioId', ParseUUIDPipe) usuarioId: string,
  ) {
    return this.servicio.asignar(s, id, usuarioId, true);
  }
  @Roles('ADMINISTRADOR_EMPRESA')
  @Delete('trabajadores/:usuarioId')
  quitar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) id: string,
    @Param('usuarioId', ParseUUIDPipe) usuarioId: string,
  ) {
    return this.servicio.asignar(s, id, usuarioId, false);
  }
}
