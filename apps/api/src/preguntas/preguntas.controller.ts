import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import {
  GuardarPreguntaDto,
  MarcarRevisadaDto,
  OrdenPreguntasDto,
  RegenerarPreguntaDto,
  VersionPreguntasDto,
} from './preguntas.dto';
import { PreguntasService } from './preguntas.service';

/** HU-26: banco de preguntas manuales de la capacitación. */
@Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR')
@Controller('capacitaciones/:cursoId/preguntas')
export class PreguntasController {
  constructor(private readonly servicio: PreguntasService) {}
  @Get()
  listar(@UsuarioActual() s: UsuarioSesion, @Param('cursoId', ParseUUIDPipe) c: string) {
    return this.servicio.listar(s, c);
  }
  @Post()
  crear(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) c: string,
    @Body() dto: GuardarPreguntaDto,
  ) {
    return this.servicio.crear(s, c, dto);
  }
  @Put('orden')
  ordenar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) c: string,
    @Body() dto: OrdenPreguntasDto,
  ) {
    return this.servicio.ordenar(s, c, dto);
  }
  @Put(':id')
  actualizar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) c: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GuardarPreguntaDto,
  ) {
    return this.servicio.actualizar(s, c, id, dto);
  }
  @Delete(':id')
  eliminar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) c: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: VersionPreguntasDto,
  ) {
    return this.servicio.eliminar(s, c, id, q.version);
  }
  @Post(':id/duplicar')
  duplicar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) c: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: VersionPreguntasDto,
  ) {
    return this.servicio.duplicar(s, c, id, q.version);
  }
  @Get(':id/fuente')
  fuente(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) c: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.servicio.fuente(s, c, id);
  }
  @Post(':id/regenerar')
  regenerar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) c: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RegenerarPreguntaDto,
  ) {
    return this.servicio.regenerar(s, c, id, dto);
  }
  @Patch(':id/revisar')
  revisar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) c: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MarcarRevisadaDto,
  ) {
    return this.servicio.revisar(s, c, id, dto.revisada);
  }
}
