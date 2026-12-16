import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
} from 'class-validator';
import { Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { PantallasService } from './pantallas.service';

class RespuestaPantallaDto {
  @IsArray() @ArrayNotEmpty() @ArrayMaxSize(10) @IsString({ each: true }) ids!: string[];
  @IsOptional() @IsUUID() clave?: string;
  @IsOptional() @Matches(/^\d+:\d+$/) version?: string;
  @IsOptional() @IsDateString() intento?: string;
}

// HU-53: las preguntas sueltas son la evaluación final del trabajador
// (POST /mis-capacitaciones/:id/examen). Aquí solo las prueban el creador y el
// administrador: corregir una por una revelaría las respuestas antes de finalizar.
@Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR')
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
    return this.servicio.responder(s, curso, null, pregunta, dto);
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
    return this.servicio.responder(s, curso, id, pregunta, dto);
  }
}
