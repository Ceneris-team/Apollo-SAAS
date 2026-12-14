import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { RegistrarAvanceVideoDto } from './avance-video.dto';
import { AvanceVideoService } from './avance-video.service';
import { MisCapacitacionesService } from './mis-capacitaciones.service';

/** HU-44: capacitaciones del trabajador según su puesto. */
@Roles('TRABAJADOR')
@Controller('mis-capacitaciones')
export class MisCapacitacionesController {
  constructor(
    private readonly servicio: MisCapacitacionesService,
    private readonly avanceVideo: AvanceVideoService,
  ) {}
  @Get()
  listar(@UsuarioActual() s: UsuarioSesion) {
    return this.servicio.listar(s);
  }
  /** DEF-16: cápsulas de una capacitación que le toca, para abrir sus diapositivas. */
  @Get(':id/capsulas')
  capsulas(@UsuarioActual() s: UsuarioSesion, @Param('id', ParseUUIDPipe) id: string) {
    return this.servicio.capsulas(s, id);
  }
  /** HU-45: video de una cápsula con lo que ya vio (no puede adelantar más allá). */
  @Get(':id/capsulas/:capsulaId/video')
  video(
    @UsuarioActual() s: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('capsulaId', ParseUUIDPipe) capsulaId: string,
  ) {
    return this.avanceVideo.obtener(s, id, capsulaId);
  }
  /** HU-45 (CA2): el servidor valida cada avance contra el tiempo real transcurrido. */
  @Post(':id/capsulas/:capsulaId/avance')
  @HttpCode(200)
  avance(
    @UsuarioActual() s: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('capsulaId', ParseUUIDPipe) capsulaId: string,
    @Body() dto: RegistrarAvanceVideoDto,
  ) {
    return this.avanceVideo.registrar(s, id, capsulaId, dto.segundo);
  }
}
