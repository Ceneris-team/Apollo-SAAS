import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Put,
  StreamableFile,
  UploadedFile,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { Alcances, Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { ConfiguracionCertificadoService } from './configuracion.service';
import { FirmaTamanoFilter } from './firma-tamano.filter';
import { FIRMA_MAX_BYTES } from './imagenes';

/**
 * HU-57 (APO-262): plantilla del certificado de la propia empresa. Va en su
 * propia ruta para no chocar con `GET /certificados/:codigo` (verificación).
 */
@Roles('ADMINISTRADOR_EMPRESA')
@Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA' })
@Controller('configuracion-certificado')
export class ConfiguracionCertificadoController {
  constructor(private readonly configuracion: ConfiguracionCertificadoService) {}

  @Get('firmantes')
  @Header('Cache-Control', 'no-store')
  firmantes(@UsuarioActual() s: UsuarioSesion) {
    return this.configuracion.firmantes(s);
  }

  @Put('firmantes')
  guardarFirmantes(@UsuarioActual() s: UsuarioSesion, @Body() cuerpo: unknown) {
    return this.configuracion.guardarFirmantes(s, cuerpo);
  }

  @Post('firmas')
  @UseFilters(new FirmaTamanoFilter())
  @UseInterceptors(
    FileInterceptor('imagen', {
      storage: memoryStorage(),
      // Holgura para que normalizarFirma responda el mensaje en español.
      limits: { fileSize: FIRMA_MAX_BYTES * 2, files: 1 },
    }),
  )
  subirFirma(
    @UsuarioActual() s: UsuarioSesion,
    @UploadedFile() imagen: Express.Multer.File | undefined,
  ) {
    return this.configuracion.subirImagen(s, imagen);
  }

  @Get('firmas/:sha')
  @Header('Content-Type', 'image/png')
  // El contenido de un hash nunca cambia.
  @Header('Cache-Control', 'private, max-age=31536000, immutable')
  async firma(@UsuarioActual() s: UsuarioSesion, @Param('sha') sha: string) {
    return new StreamableFile(await this.configuracion.imagen(s, sha));
  }

  @Get('vista-previa')
  @Header('Content-Type', 'application/pdf')
  @Header('Content-Disposition', 'inline; filename="vista-previa-certificado.pdf"')
  @Header('Cache-Control', 'no-store')
  async vistaPrevia(@UsuarioActual() s: UsuarioSesion) {
    return new StreamableFile(await this.configuracion.vistaPrevia(s));
  }
}
