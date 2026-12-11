import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsString } from 'class-validator';
import { Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { PantallasService } from './pantallas.service';

class RespuestaPantallaDto {
  @IsArray() @ArrayNotEmpty() @ArrayMaxSize(10) @IsString({ each: true }) ids!: string[];
}

@Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR', 'TRABAJADOR')
@Controller('capacitaciones/:cursoId/practica')
export class PracticaCursoController {
  constructor(private readonly servicio: PantallasService) {}

  @Get()
  abrir(@UsuarioActual() s: UsuarioSesion, @Param('cursoId', ParseUUIDPipe) curso: string) {
    return this.servicio.abrir(s, curso, null);
  }

  @Post('preguntas/:preguntaId')
  responder(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) curso: string,
    @Param('preguntaId', ParseUUIDPipe) pregunta: string,
    @Body() dto: RespuestaPantallaDto,
  ) {
    return this.servicio.responder(s, curso, null, pregunta, dto.ids);
  }
}

@Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR', 'TRABAJADOR')
@Controller('capacitaciones/:cursoId/capsulas/:id/pantalla')
export class PantallasController {
  constructor(private readonly servicio: PantallasService) {}

  @Get()
  abrir(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) curso: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.servicio.abrir(s, curso, id);
  }

  @Post('preguntas/:preguntaId')
  responder(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) curso: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('preguntaId', ParseUUIDPipe) pregunta: string,
    @Body() dto: RespuestaPantallaDto,
  ) {
    return this.servicio.responder(s, curso, id, pregunta, dto.ids);
  }
}
