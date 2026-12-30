import {
  Body,
  Controller,
  Get,
  HttpCode,
  Optional,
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
import { BitacoraService } from '../bitacora/bitacora.service';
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
  constructor(
    private readonly empresas: EmpresasService,
    @Optional() private readonly bitacora?: BitacoraService,
  ) {}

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
  async crear(
    @Body() dto: CrearEmpresaDto,
    @UploadedFile() logo: Express.Multer.File | undefined,
    @UsuarioActual() actor?: UsuarioSesion,
  ) {
    const empresa = await this.empresas.crear(dto, logo);
    if (actor && this.bitacora) {
      await this.bitacora.registrar({
        ambito: 'PLATAFORMA',
        empresaId: empresa.id,
        actor,
        accion: 'EMPRESA_CREADA',
        recursoTipo: 'EMPRESA',
        recursoId: empresa.id,
        recursoEtiqueta: empresa.razonSocial,
        detalle: `Subdominio: ${empresa.subdominio} · RUC: ${empresa.ruc}`,
      });
    }
    return empresa;
  }

  @Post(':id/administrador')
  async crearAdministrador(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: CrearAdministradorDto,
    @UsuarioActual() actor?: UsuarioSesion,
  ) {
    const resultado = await this.empresas.crearAdministrador(id, dto);
    if (actor && this.bitacora) {
      await this.bitacora.registrar({
        ambito: 'PLATAFORMA',
        empresaId: id,
        actor,
        accion: 'ADMIN_EMPRESA_CREADO',
        recursoTipo: 'USUARIO',
        recursoId: resultado.usuario.id,
        recursoEtiqueta: `${resultado.usuario.nombres} ${resultado.usuario.apellidos} (${resultado.usuario.usuario})`,
        detalle: 'Alta de administrador inicial de empresa (contraseña temporal emitida)',
      });
    }
    return resultado;
  }

  @Post(':id/administrador/restablecer-password')
  @HttpCode(200)
  async restablecerPasswordAdministrador(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @UsuarioActual() actor?: UsuarioSesion,
  ) {
    const resultado = await this.empresas.restablecerPasswordAdministrador(id);
    if (actor && this.bitacora) {
      await this.bitacora.registrar({
        ambito: 'PLATAFORMA',
        empresaId: id,
        actor,
        accion: 'PASSWORD_ADMIN_RESTABLECIDO',
        recursoTipo: 'USUARIO',
        recursoId: resultado.usuario.id,
        recursoEtiqueta: `${resultado.usuario.nombres} ${resultado.usuario.apellidos} (${resultado.usuario.usuario})`,
        detalle: 'Emisión de nueva contraseña temporal y cierre de sesiones activas',
      });
    }
    return resultado;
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
  async actualizarTema(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ActualizarTemaDto,
    @UsuarioActual() actor?: UsuarioSesion,
  ) {
    const resultado = await this.empresas.actualizarTema(id, dto);
    if (actor && this.bitacora) {
      const razonSocial = await this.bitacora.etiquetaEmpresaPorId(id);
      await this.bitacora.registrar({
        ambito: 'PLATAFORMA',
        empresaId: id,
        actor,
        accion: 'TEMA_EMPRESA_ACTUALIZADO',
        recursoTipo: 'TEMA_EMPRESA',
        recursoId: id,
        recursoEtiqueta: razonSocial,
        detalle: `Color primario: ${resultado.colorPrimario ?? 'predeterminado'} · Acento: ${resultado.colorAcento ?? 'predeterminado'}`,
      });
    }
    return resultado;
  }

  @Get(':id/auditoria')
  auditoria(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.empresas.auditoria(id);
  }
}
