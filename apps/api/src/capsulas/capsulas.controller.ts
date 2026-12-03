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
  ActualizarCapsulaDto,
  CrearCapsulaDto,
  EliminarCapsulaDto,
  ReordenarCapsulasDto,
  TramoDiapositivasDto,
} from './capsulas.dto';
import { DiapositivasService } from './diapositivas.service';
import { CapsulasService } from './capsulas.service';
import { VideoCapsulaService } from './video.service';

@Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR')
@Controller('capacitaciones/:cursoId')
export class CapsulasController {
  constructor(
    private readonly servicio: CapsulasService,
    private readonly diapositivasServicio: DiapositivasService,
    private readonly videoServicio: VideoCapsulaService,
  ) {}
  @Get('capsulas')
  listar(@UsuarioActual() s: UsuarioSesion, @Param('cursoId', ParseUUIDPipe) c: string) {
    return this.servicio.listar(s, c);
  }
  @Post('capsulas')
  crear(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) c: string,
    @Body() dto: CrearCapsulaDto,
  ) {
    return this.servicio.crear(s, c, dto);
  }
  @Put('capsulas/orden')
  reordenar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) c: string,
    @Body() dto: ReordenarCapsulasDto,
  ) {
    return this.servicio.reordenar(s, c, dto);
  }
  @Patch('capsulas/:id')
  actualizar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) c: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ActualizarCapsulaDto,
  ) {
    return this.servicio.actualizar(s, c, id, dto);
  }
  @Delete('capsulas/:id')
  eliminar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) c: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: EliminarCapsulaDto,
  ) {
    return this.servicio.eliminar(s, c, id, q.version, q.desanclarPreguntas);
  }
  /**
   * HU-20: imágenes de una cápsula de diapositivas, con URLs firmadas para el tramo pedido.
   * DEF-16: el trabajador también las ve, solo de capacitaciones publicadas que le tocan.
   */
  @Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR', 'TRABAJADOR')
  @Get('capsulas/:id/diapositivas')
  diapositivas(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) c: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: TramoDiapositivasDto,
  ) {
    return this.diapositivasServicio.listar(s, c, id, q.desde, q.cantidad);
  }
  /** HU-26: URL firmada del video para elegir el momento de una pregunta y para la vista previa. */
  @Get('capsulas/:id/video')
  video(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) c: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.videoServicio.obtener(s, c, id);
  }
  @Get('recorrido')
  recorrido(@UsuarioActual() s: UsuarioSesion, @Param('cursoId', ParseUUIDPipe) c: string) {
    return this.servicio.recorrido(s, c);
  }
}
