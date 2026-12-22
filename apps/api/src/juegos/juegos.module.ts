import {
  Body,
  Controller,
  Get,
  Header,
  Module,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { JuegosService } from './juegos.service';
import { AiGatewayModule } from '../ai-gateway/ai-gateway.module';

@Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR')
@Controller('capacitaciones/:cursoId/imagenes-juegos')
class ImagenesJuegosController {
  constructor(private readonly servicio: JuegosService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  listar(@UsuarioActual() s: UsuarioSesion, @Param('cursoId', ParseUUIDPipe) cursoId: string) {
    return this.servicio.imagenesDelCurso(s, cursoId);
  }
}

@Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR', 'SUPERADMIN')
@Controller('capacitaciones/:cursoId/capsulas/:capsulaId/juego')
class JuegoAutorController {
  constructor(private readonly servicio: JuegosService) {}

  @Post('generar-escenario')
  generarEscenario(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) curso: string,
    @Param('capsulaId', ParseUUIDPipe) capsula: string,
    @Body() entrada: { tema?: unknown },
  ) {
    return this.servicio.generarEscenario(s, curso, capsula, entrada?.tema);
  }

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

  @Roles('ADMINISTRADOR_EMPRESA', 'SUPERADMIN')
  @Post(':revisionId/publicar')
  publicar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) curso: string,
    @Param('capsulaId', ParseUUIDPipe) capsula: string,
    @Param('revisionId', ParseUUIDPipe) revision: string,
  ) {
    return this.servicio.cambiarEstado(s, curso, capsula, revision, 'publicar');
  }

  @Get('vista-previa')
  previaActual(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) curso: string,
    @Param('capsulaId', ParseUUIDPipe) capsula: string,
  ) {
    return this.servicio.vistaPreviaActual(s, curso, capsula);
  }

  @Get(':revisionId/vista-previa')
  previa(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) curso: string,
    @Param('capsulaId', ParseUUIDPipe) capsula: string,
    @Param('revisionId', ParseUUIDPipe) revision: string,
  ) {
    return this.servicio.vistaPrevia(s, curso, capsula, revision);
  }

  @Post(':revisionId/vista-previa')
  resultadoPrevia(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) curso: string,
    @Param('capsulaId', ParseUUIDPipe) capsula: string,
    @Param('revisionId', ParseUUIDPipe) revision: string,
    @Body() answer: unknown,
  ) {
    return this.servicio.corregirVistaPrevia(s, curso, capsula, revision, answer);
  }
}

@Roles('TRABAJADOR')
@Controller('mis-capacitaciones/:cursoId/capsulas/:capsulaId/juego')
class JuegoTrabajadorController {
  constructor(private readonly servicio: JuegosService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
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

  @Post('temporizado/respuesta')
  responderTemporizado(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) curso: string,
    @Param('capsulaId', ParseUUIDPipe) capsula: string,
    @Body() input: unknown,
  ) {
    return this.servicio.responderTemporizado(s, curso, capsula, input);
  }

  @Post('temporizado/repetir')
  repetirTemporizado(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) curso: string,
    @Param('capsulaId', ParseUUIDPipe) capsula: string,
  ) {
    return this.servicio.jugar(s, curso, capsula, true);
  }
}

@Module({
  imports: [AiGatewayModule],
  controllers: [ImagenesJuegosController, JuegoAutorController, JuegoTrabajadorController],
  providers: [JuegosService],
})
export class JuegosModule {}
