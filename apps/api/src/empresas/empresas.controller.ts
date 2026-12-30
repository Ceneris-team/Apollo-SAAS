import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UploadedFile,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { Alcances, Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { ActualizarTemaDto } from './dto/actualizar-tema.dto';
import { CambiarEstadoDto } from './dto/cambiar-estado.dto';
import { CrearAdministradorDto } from './dto/crear-administrador.dto';
import { CrearEmpresaDto } from './dto/crear-empresa.dto';
import { EmpresasService } from './empresas.service';
import { LogoTamanoFilter } from './logo-tamano.filter';
import { LOGO_MAX_BYTES } from './logo.validator';

@Roles('SUPERADMIN')
@Alcances({ SUPERADMIN: 'PLATAFORMA' })
@Controller('empresas')
export class EmpresasController {
  constructor(private readonly empresas: EmpresasService) {}

  @Get()
  listar() {
    return this.empresas.listar();
  }

  @Post()
  @UseFilters(LogoTamanoFilter)
  @UseInterceptors(
    FileInterceptor('logo', {
      storage: memoryStorage(),
      // Holgura sobre los 2 MB para que validarLogo responda con el mensaje en español;
      // por encima de esto multer corta la subida (413) sin leerla entera.
      limits: { fileSize: LOGO_MAX_BYTES * 2, files: 1 },
    }),
  )
  crear(
    @Body() dto: CrearEmpresaDto,
    @UploadedFile() logo: Express.Multer.File | undefined,
    @UsuarioActual() actor?: UsuarioSesion,
  ) {
    return this.empresas.crear(dto, logo, actor);
  }

  @Post(':id/administrador')
  crearAdministrador(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: CrearAdministradorDto,
    @UsuarioActual() actor?: UsuarioSesion,
  ) {
    return this.empresas.crearAdministrador(id, dto, actor);
  }

  @Post(':id/administrador/restablecer-password')
  @HttpCode(200)
  restablecerPasswordAdministrador(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @UsuarioActual() actor?: UsuarioSesion,
  ) {
    return this.empresas.restablecerPasswordAdministrador(id, actor);
  }

  @Patch(':id/suspender')
  suspender(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: CambiarEstadoDto,
    @UsuarioActual() usuario: UsuarioSesion,
  ) {
    return this.empresas.cambiarEstado(id, 'SUSPENDER', usuario.id, dto.motivo);
  }

  @Patch(':id/reactivar')
  reactivar(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: CambiarEstadoDto,
    @UsuarioActual() usuario: UsuarioSesion,
  ) {
    return this.empresas.cambiarEstado(id, 'REACTIVAR', usuario.id, dto.motivo);
  }

  /** HT-08: colores de marca de la empresa (tema). */
  @Patch(':id/tema')
  actualizarTema(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ActualizarTemaDto,
    @UsuarioActual() actor?: UsuarioSesion,
  ) {
    return this.empresas.actualizarTema(id, dto, actor);
  }

  @Get(':id/auditoria')
  auditoria(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.empresas.auditoria(id);
  }
}
