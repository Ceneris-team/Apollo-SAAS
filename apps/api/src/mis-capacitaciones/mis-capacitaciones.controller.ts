import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { RegistrarAvanceVideoDto } from './avance-video.dto';
import { AvanceVideoService } from './avance-video.service';
import { MisCapacitacionesService } from './mis-capacitaciones.service';
import { CierreCursoService } from './cierre-curso.service';
import { AvanceCursoService } from './avance-curso.service';
import { ResponderPreguntaVideoDto } from './preguntas-video.dto';
import { PreguntasVideoService } from './preguntas-video.service';
import { ResultadoCursoService } from './resultado-curso.service';

/** HU-44: capacitaciones del trabajador según su puesto. */
@Roles('TRABAJADOR')
@Controller('mis-capacitaciones')
export class MisCapacitacionesController {
  constructor(
    private readonly servicio: MisCapacitacionesService,
    private readonly cierre: CierreCursoService,
    private readonly avance: AvanceCursoService,
    private readonly avanceVideo: AvanceVideoService,
    private readonly preguntasVideo: PreguntasVideoService,
    private readonly resultadoCurso: ResultadoCursoService,
  ) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  listar(@UsuarioActual() s: UsuarioSesion) {
    return this.servicio.listar(s);
  }
  /** DEF-16: cápsulas de una capacitación que le toca, para abrir sus diapositivas. */
  @Get(':id/capsulas')
  capsulas(@UsuarioActual() s: UsuarioSesion, @Param('id', ParseUUIDPipe) id: string) {
    return this.servicio.capsulas(s, id);
  }

  /** HU-55: mi nota (la del mejor intento), si aprobé y el detalle por actividad. */
  @Get(':id/resultado')
  @Header('Cache-Control', 'private, no-store')
  resultado(@UsuarioActual() s: UsuarioSesion, @Param('id', ParseUUIDPipe) id: string) {
    return this.resultadoCurso.resultado(s, id);
  }

  /** HU-47: guarda el último punto del recorrido (cada 10 s y al salir). */
  @Put(':id/avance')
  @HttpCode(200)
  guardarAvance(
    @UsuarioActual() s: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() cuerpo: unknown,
  ) {
    return this.avance.guardar(s, id, cuerpo);
  }

  /**
   * HU-53: abre la evaluación final del intento actual con preguntas al azar
   * del banco. Repetir la llamada en el mismo intento devuelve las mismas.
   */
  @Post(':id/examen')
  @HttpCode(200)
  abrirExamen(@UsuarioActual() s: UsuarioSesion, @Param('id', ParseUUIDPipe) id: string) {
    return this.cierre.abrirExamen(s, id);
  }

  @Post(':id/finalizar')
  finalizar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() cuerpo: unknown,
  ) {
    return this.cierre.finalizar(s, id, cuerpo);
  }

  @Post(':id/reintentar')
  reintentar(@UsuarioActual() s: UsuarioSesion, @Param('id', ParseUUIDPipe) id: string) {
    return this.cierre.reintentar(s, id);
  }

  /** HU-45: lo que ya vio de un video; no puede adelantar más allá (CA1). */
  @Get(':id/capsulas/:capsulaId/avance')
  avanceVideoActual(
    @UsuarioActual() s: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('capsulaId', ParseUUIDPipe) capsulaId: string,
  ) {
    return this.avanceVideo.obtener(s, id, capsulaId);
  }

  /** HU-45 (CA2): el servidor valida cada avance contra el tiempo real transcurrido. */
  @Post(':id/capsulas/:capsulaId/avance')
  @HttpCode(200)
  registrarAvanceVideo(
    @UsuarioActual() s: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('capsulaId', ParseUUIDPipe) capsulaId: string,
    @Body() dto: RegistrarAvanceVideoDto,
  ) {
    return this.avanceVideo.registrar(s, id, capsulaId, dto.segundo);
  }

  /** HU-46 (CA1): preguntas que pausan el video, sin las respuestas correctas. */
  @Get(':id/capsulas/:capsulaId/preguntas')
  preguntasDelVideo(
    @UsuarioActual() s: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('capsulaId', ParseUUIDPipe) capsulaId: string,
  ) {
    return this.preguntasVideo.listar(s, id, capsulaId);
  }

  /** HU-46 (CA2 y CA3): corrige, devuelve la explicación y registra el evento de aprendizaje. */
  @Post(':id/capsulas/:capsulaId/preguntas/:preguntaId/respuesta')
  @HttpCode(200)
  responderPreguntaDelVideo(
    @UsuarioActual() s: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('capsulaId', ParseUUIDPipe) capsulaId: string,
    @Param('preguntaId', ParseUUIDPipe) preguntaId: string,
    @Body() dto: ResponderPreguntaVideoDto,
  ) {
    return this.preguntasVideo.responder(s, id, capsulaId, preguntaId, dto);
  }
}
