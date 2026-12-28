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
  Query,
  StreamableFile,
  UploadedFile,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { JuegosService } from './juegos.service';
import { AiGatewayModule } from '../ai-gateway/ai-gateway.module';
import { MAX_IMAGEN_JUEGO_BYTES } from './imagenes-banco';
import { ImagenJuegoSubidaFilter } from './imagen-juego-subida.filter';

const archivoImagenJuego = FileInterceptor('imagen', {
  limits: { fileSize: MAX_IMAGEN_JUEGO_BYTES, files: 1, fields: 4 },
});
const filtroSubidaImagenJuego = new ImagenJuegoSubidaFilter();

@Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR')
@Controller('capacitaciones/:cursoId/imagenes-juegos')
export class ImagenesJuegosController {
  constructor(private readonly servicio: JuegosService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  listar(@UsuarioActual() s: UsuarioSesion, @Param('cursoId', ParseUUIDPipe) cursoId: string) {
    return this.servicio.imagenesDelCurso(s, cursoId);
  }

  @Post(':juegoId/:espacioId')
  @UseFilters(filtroSubidaImagenJuego)
  @UseInterceptors(archivoImagenJuego)
  subir(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) cursoId: string,
    @Param('juegoId', ParseUUIDPipe) juegoId: string,
    @Param('espacioId') espacioId: string,
    @UploadedFile() archivo?: Express.Multer.File,
    @Body() cuerpo?: unknown,
  ) {
    return this.servicio.subirImagenEspacio(s, cursoId, juegoId, espacioId, archivo, cuerpo);
  }

  @Post(':juegoId/:espacioId/solo-texto')
  marcarSoloTexto(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) cursoId: string,
    @Param('juegoId', ParseUUIDPipe) juegoId: string,
    @Param('espacioId') espacioId: string,
  ) {
    return this.servicio.marcarEspacioSoloTexto(s, cursoId, juegoId, espacioId);
  }

  @Post(':juegoId/:espacioId/banco')
  asignarDelBanco(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) cursoId: string,
    @Param('juegoId', ParseUUIDPipe) juegoId: string,
    @Param('espacioId') espacioId: string,
    @Body() cuerpo?: { imagenId?: unknown },
  ) {
    return this.servicio.asignarImagenBancoEspacio(
      s,
      cursoId,
      juegoId,
      espacioId,
      cuerpo?.imagenId,
    );
  }
}

@Controller('imagenes-banco')
export class ImagenesBancoController {
  constructor(private readonly servicio: JuegosService) {}

  @Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR')
  @Get()
  @Header('Cache-Control', 'private, no-store')
  listar(
    @UsuarioActual() s: UsuarioSesion,
    @Query('q') consulta?: string,
    @Query('limite') limiteRaw?: string,
  ) {
    const limite =
      limiteRaw !== undefined && /^\d+$/.test(limiteRaw) ? Number(limiteRaw) : undefined;
    return this.servicio.listarBancoImagenes(s, consulta, limite);
  }

  @Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR', 'TRABAJADOR')
  @Get(':id')
  @Header('Content-Type', 'image/webp')
  @Header('Cache-Control', 'private, max-age=31536000, immutable')
  @Header('Content-Security-Policy', "default-src 'none'; sandbox")
  @Header('X-Content-Type-Options', 'nosniff')
  async obtener(
    @UsuarioActual() s: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('tamano') tamano?: string,
  ) {
    return new StreamableFile(
      await this.servicio.obtenerImagenBanco(s, id, tamano === 'movil' ? 'movil' : 'pc'),
    );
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
  @Header('Cache-Control', 'private, no-store')
  obtener(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) curso: string,
    @Param('capsulaId', ParseUUIDPipe) capsula: string,
    @Query('contexto') contexto?: string,
  ) {
    return contexto === '1'
      ? this.servicio.contextoAutor(s, curso, capsula)
      : this.servicio.revisionAutor(s, curso, capsula);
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
  controllers: [
    ImagenesJuegosController,
    ImagenesBancoController,
    JuegoAutorController,
    JuegoTrabajadorController,
  ],
  providers: [JuegosService],
})
export class JuegosModule {}
