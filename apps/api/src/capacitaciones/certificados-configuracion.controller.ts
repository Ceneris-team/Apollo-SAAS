import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { MAX_FIRMAS_CERTIFICADO, z } from '@apollo/schemas';
import { BadRequestException } from '@nestjs/common';
import { Alcances, Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { CertificadosConfiguracionService } from './certificados-configuracion.service';

const datosFirma = z
  .object({
    nombre: z.string().trim().min(1).max(150),
    cargo: z.string().trim().max(150),
  })
  .strict();
const configuracionCurso = z
  .object({
    fechaLimite: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable(),
    firmaIds: z.array(z.string().uuid()).max(MAX_FIRMAS_CERTIFICADO),
  })
  .strict();
const archivoFirma = FileInterceptor('imagen', { limits: { fileSize: 2 * 1024 * 1024, files: 1 } });
const empresaOpcional = new ParseUUIDPipe({ optional: true });

@Controller()
@Roles('SUPERADMIN', 'ADMINISTRADOR_EMPRESA')
@Alcances({ SUPERADMIN: 'PLATAFORMA', ADMINISTRADOR_EMPRESA: 'EMPRESA' })
export class CertificadosConfiguracionController {
  constructor(private readonly servicio: CertificadosConfiguracionService) {}

  @Get('firmas')
  @Header('Cache-Control', 'private, no-store')
  listar(
    @UsuarioActual() sesion: UsuarioSesion,
    @Query('empresaId', empresaOpcional) empresa?: string,
  ) {
    return this.servicio.listar(sesion, empresa);
  }

  @Post('firmas')
  @UseInterceptors(archivoFirma)
  crear(
    @UsuarioActual() sesion: UsuarioSesion,
    @Query('empresaId', empresaOpcional) empresa: string | undefined,
    @Body() cuerpo: unknown,
    @UploadedFile() imagen?: Express.Multer.File,
  ) {
    const datos = datosFirma.safeParse(cuerpo);
    if (!datos.success) throw new BadRequestException('Revisa el nombre y el cargo de la firma.');
    return this.servicio.guardarFirma(sesion, empresa, datos.data, imagen);
  }

  @Patch('firmas/:id')
  @UseInterceptors(archivoFirma)
  editar(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('empresaId', empresaOpcional) empresa: string | undefined,
    @Body() cuerpo: unknown,
    @UploadedFile() imagen?: Express.Multer.File,
  ) {
    const datos = datosFirma.safeParse(cuerpo);
    if (!datos.success) throw new BadRequestException('Revisa el nombre y el cargo de la firma.');
    return this.servicio.guardarFirma(sesion, empresa, datos.data, imagen, id);
  }

  @Get('firmas/:id/imagen')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async imagen(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('empresaId', empresaOpcional) empresa?: string,
  ) {
    return new StreamableFile(await this.servicio.imagen(sesion, id, empresa), {
      type: 'image/png',
    });
  }

  @Delete('firmas/:id')
  @HttpCode(204)
  eliminar(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('empresaId', empresaOpcional) empresa?: string,
  ) {
    return this.servicio.eliminar(sesion, id, empresa);
  }

  @Get('capacitaciones/:id/configuracion-certificado')
  @Header('Cache-Control', 'private, no-store')
  configuracion(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('empresaId', empresaOpcional) empresa?: string,
  ) {
    return this.servicio.configuracion(sesion, id, empresa);
  }

  @Put('capacitaciones/:id/configuracion-certificado')
  guardarConfiguracion(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('empresaId', empresaOpcional) empresa: string | undefined,
    @Body() cuerpo: unknown,
  ) {
    const datos = configuracionCurso.safeParse(cuerpo);
    if (!datos.success)
      throw new BadRequestException(
        `Selecciona una fecha válida y hasta ${MAX_FIRMAS_CERTIFICADO} firmas.`,
      );
    return this.servicio.guardarConfiguracion(sesion, id, empresa, datos.data);
  }
}
