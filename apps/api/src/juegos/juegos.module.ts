import { Body, Controller, Get, Module, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { JuegosService } from './juegos.service';

@Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR')
@Controller('capacitaciones/:cursoId/capsulas/:capsulaId/juego')
class JuegoAutorController {
  constructor(private readonly servicio: JuegosService) {}

  @Get()
  obtener(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) curso: string,
    @Param('capsulaId', ParseUUIDPipe) capsula: string,
  ) {
    return this.servicio.revisionAutor(s, curso, capsula);
  }

  @Put('borrador')
  guardar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) curso: string,
    @Param('capsulaId', ParseUUIDPipe) capsula: string,
    @Body() contenido: unknown,
  ) {
    return this.servicio.guardar(s, curso, capsula, contenido);
  }

  @Post(':revisionId/enviar')
  enviar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) curso: string,
    @Param('capsulaId', ParseUUIDPipe) capsula: string,
    @Param('revisionId', ParseUUIDPipe) revision: string,
  ) {
    return this.servicio.cambiarEstado(s, curso, capsula, revision, 'enviar');
  }

  @Roles('ADMINISTRADOR_EMPRESA')
  @Post(':revisionId/publicar')
  publicar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) curso: string,
    @Param('capsulaId', ParseUUIDPipe) capsula: string,
    @Param('revisionId', ParseUUIDPipe) revision: string,
  ) {
    return this.servicio.cambiarEstado(s, curso, capsula, revision, 'publicar');
  }
}

@Roles('TRABAJADOR')
@Controller('mis-capacitaciones/:cursoId/capsulas/:capsulaId/juego')
class JuegoTrabajadorController {
  constructor(private readonly servicio: JuegosService) {}

  @Get()
  jugar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) curso: string,
    @Param('capsulaId', ParseUUIDPipe) capsula: string,
  ) {
    return this.servicio.jugar(s, curso, capsula);
  }

  @Post('intentos')
  terminar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) curso: string,
    @Param('capsulaId', ParseUUIDPipe) capsula: string,
    @Body() answer: unknown,
  ) {
    return this.servicio.terminar(s, curso, capsula, answer);
  }
}

@Module({
  controllers: [JuegoAutorController, JuegoTrabajadorController],
  providers: [JuegosService],
})
export class JuegosModule {}
