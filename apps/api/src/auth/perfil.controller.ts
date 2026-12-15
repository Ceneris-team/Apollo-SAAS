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
  StreamableFile,
  UploadedFile,
  UploadedFiles,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor, FileInterceptor } from '@nestjs/platform-express';
import { AuthService } from './auth.service';
import { CambiarClavePerfilDto } from './cambiar-password.dto';
import { ConsentimientoIdentidadInterceptor } from './consentimiento-identidad.interceptor';
import { FotoIdentidadTamanoFilter } from './foto-identidad-tamano.filter';
import { FOTOS_IDENTIDAD, MAX_FOTO_IDENTIDAD, type FotosIdentidad } from './fotos-identidad';
import { FamiliaSesionActual, Roles, UsuarioActual, type UsuarioSesion } from './decoradores';
import { ActualizarPerfilDto, PreferenciasPerfilDto } from './perfil.dto';
import { MAX_FOTO_PERFIL, PerfilService } from './perfil.service';

@Controller('perfil')
export class PerfilController {
  constructor(
    private readonly perfil: PerfilService,
    private readonly auth: AuthService,
  ) {}

  @Roles('TRABAJADOR')
  @Get('consentimiento-biometrico')
  @Header('Cache-Control', 'no-store')
  consentimiento(@UsuarioActual() usuario: UsuarioSesion) {
    return this.perfil.consentimiento(usuario);
  }

  @Roles('TRABAJADOR')
  @Put('consentimiento-biometrico')
  @Header('Cache-Control', 'no-store')
  aceptarConsentimiento(@UsuarioActual() usuario: UsuarioSesion, @Body() cuerpo: unknown) {
    return this.perfil.aceptarConsentimiento(usuario, cuerpo);
  }

  @Post('identidad')
  @Roles('TRABAJADOR')
  @Header('Cache-Control', 'no-store')
  @UseFilters(FotoIdentidadTamanoFilter)
  @UseInterceptors(
    ConsentimientoIdentidadInterceptor,
    FileFieldsInterceptor(
      FOTOS_IDENTIDAD.map((name) => ({ name, maxCount: 1 })),
      { limits: { files: 3, fields: 0, fileSize: MAX_FOTO_IDENTIDAD } },
    ),
  )
  enviarIdentidad(
    @UsuarioActual() usuario: UsuarioSesion,
    @UploadedFiles() fotos?: FotosIdentidad,
  ) {
    return this.perfil.enviarIdentidad(usuario, fotos);
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  obtener(@UsuarioActual() usuario: UsuarioSesion) {
    return this.perfil.obtener(usuario.id);
  }

  @Patch()
  @Header('Cache-Control', 'no-store')
  actualizar(@UsuarioActual() usuario: UsuarioSesion, @Body() dto: ActualizarPerfilDto) {
    return this.perfil.actualizar(usuario.id, dto);
  }

  @Get('foto')
  @Header('Cache-Control', 'private, no-store')
  @Header('Content-Security-Policy', "default-src 'none'; sandbox")
  @Header('X-Content-Type-Options', 'nosniff')
  async foto(@UsuarioActual() usuario: UsuarioSesion) {
    const { contenido, tipo } = await this.perfil.obtenerFoto(usuario.id);
    return new StreamableFile(contenido, { type: tipo });
  }

  @Put('foto')
  @UseInterceptors(FileInterceptor('foto', { limits: { fileSize: MAX_FOTO_PERFIL } }))
  guardarFoto(
    @UsuarioActual() usuario: UsuarioSesion,
    @UploadedFile() archivo?: Express.Multer.File,
  ) {
    return this.perfil.guardarFoto(usuario, archivo);
  }

  @Delete('foto')
  quitarFoto(@UsuarioActual() usuario: UsuarioSesion) {
    return this.perfil.quitarFoto(usuario.id);
  }

  @Get('preferencias')
  @Header('Cache-Control', 'no-store')
  preferencias(@UsuarioActual() usuario: UsuarioSesion) {
    return this.perfil.preferencias(usuario);
  }

  @Put('preferencias')
  guardarPreferencias(@UsuarioActual() usuario: UsuarioSesion, @Body() dto: PreferenciasPerfilDto) {
    return this.perfil.guardarPreferencias(usuario, dto);
  }

  @Patch('seguridad/password')
  @Header('Cache-Control', 'no-store')
  async cambiarPassword(
    @UsuarioActual() usuario: UsuarioSesion,
    @FamiliaSesionActual() familiaId: string,
    @Body() dto: CambiarClavePerfilDto,
  ) {
    await this.auth.actualizarPassword(usuario.id, familiaId, dto);
    return this.perfil.obtener(usuario.id);
  }

  @Get('seguridad/sesiones')
  @Header('Cache-Control', 'no-store')
  sesiones(@UsuarioActual() usuario: UsuarioSesion, @FamiliaSesionActual() familiaId: string) {
    return this.perfil.sesiones(usuario.id, familiaId);
  }

  @Delete('seguridad/sesiones')
  @HttpCode(204)
  revocarOtras(@UsuarioActual() usuario: UsuarioSesion, @FamiliaSesionActual() familiaId: string) {
    return this.perfil.revocarSesiones(usuario.id, familiaId);
  }

  @Delete('seguridad/sesiones/:id')
  @HttpCode(204)
  revocar(
    @UsuarioActual() usuario: UsuarioSesion,
    @FamiliaSesionActual() familiaId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.perfil.revocarSesiones(usuario.id, familiaId, id);
  }
}
