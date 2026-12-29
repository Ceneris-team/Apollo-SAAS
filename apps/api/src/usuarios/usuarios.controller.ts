import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Optional,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Alcances, Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { BitacoraService } from '../bitacora/bitacora.service';
import { BuscarUsuariosDto } from './dto/buscar-usuarios.dto';
import { CrearUsuarioDto } from './dto/crear-usuario.dto';
import { EditarUsuarioDto } from './dto/editar-usuario.dto';
import { MSJ_NO_A_SI_MISMO, UsuariosService } from './usuarios.service';
import {
  CambiarPuestoDto,
  CambiarPuestoMasivoDto,
  ImpactoPuestoDto,
} from './cambio-puesto/cambio-puesto.dto';
import { CambioPuestoService } from './cambio-puesto/cambio-puesto.service';

/** Gestión de usuarios de la propia empresa (HU-08). La empresa sale siempre de la sesión. */
@Roles('ADMINISTRADOR_EMPRESA')
@Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA' })
@Controller('usuarios')
export class UsuariosController {
  constructor(
    private readonly usuarios: UsuariosService,
    private readonly cambioPuesto: CambioPuestoService,
    @Optional() private readonly bitacora?: BitacoraService,
  ) {}

  /** HU-10: búsqueda paginada; exige al menos un filtro por el volumen de registros. */
  @Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR')
  @Alcances({
    ADMINISTRADOR_EMPRESA: 'EMPRESA',
    SUPERVISOR: 'SEDE_AREA',
  })
  @Get()
  buscar(@UsuarioActual() sesion: UsuarioSesion, @Query() filtros: BuscarUsuariosDto) {
    return this.usuarios.buscar(sesion.empresaId!, filtros, sesion);
  }

  @Get('sugerir')
  async sugerir(
    @UsuarioActual() sesion: UsuarioSesion,
    @Query('nombres') nombres = '',
    @Query('apellidos') apellidos = '',
  ) {
    return {
      usuario: await this.usuarios.sugerirUsuario(
        sesion.empresaId!,
        String(nombres).slice(0, 120),
        String(apellidos).slice(0, 120),
      ),
    };
  }

  @Get('disponible')
  async disponible(@UsuarioActual() sesion: UsuarioSesion, @Query('usuario') usuario = '') {
    return {
      disponible: await this.usuarios.usuarioDisponible(
        sesion.empresaId!,
        String(usuario).slice(0, 50),
      ),
    };
  }

  @Get('homonimos')
  async homonimos(
    @UsuarioActual() sesion: UsuarioSesion,
    @Query('nombres') nombres = '',
    @Query('apellidos') apellidos = '',
  ) {
    return {
      usuarios: await this.usuarios.homonimos(
        sesion.empresaId!,
        String(nombres).slice(0, 120),
        String(apellidos).slice(0, 120),
      ),
    };
  }

  @Post()
  async crear(@UsuarioActual() sesion: UsuarioSesion, @Body() dto: CrearUsuarioDto) {
    const resultado = await this.usuarios.crear(sesion.empresaId!, dto);
    if (this.bitacora) {
      await this.bitacora.registrar({
        ambito: 'EMPRESA',
        empresaId: sesion.empresaId!,
        actor: sesion,
        accion: 'USUARIO_CREADO',
        recursoTipo: 'USUARIO',
        recursoId: resultado.usuario.id,
        recursoEtiqueta: `${resultado.usuario.nombres} ${resultado.usuario.apellidos} (${resultado.usuario.usuario})`,
        detalle: `Alta de usuario con rol ${resultado.usuario.rol === 'SUPERVISOR' ? 'Supervisor' : 'Trabajador'}`,
      });
    }
    return resultado;
  }

  @Patch(':id/datos')
  async editar(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: EditarUsuarioDto,
  ) {
    if (id === sesion.id) throw new BadRequestException(MSJ_NO_A_SI_MISMO);
    const usuario = await this.usuarios.editar(sesion.empresaId!, id, dto);
    if (this.bitacora) {
      await this.bitacora.registrar({
        ambito: 'EMPRESA',
        empresaId: sesion.empresaId!,
        actor: sesion,
        accion: 'USUARIO_EDITADO',
        recursoTipo: 'USUARIO',
        recursoId: usuario.id,
        recursoEtiqueta: `${usuario.nombres} ${usuario.apellidos} (${usuario.usuario})`,
        detalle: 'Actualización de datos personales de usuario',
      });
    }
    return usuario;
  }

  // HU-11
  @Patch(':id/desactivar')
  async desactivar(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    const usuario = await this.usuarios.cambiarActivo(sesion.empresaId!, sesion.id, id, false);
    if (this.bitacora) {
      await this.bitacora.registrar({
        ambito: 'EMPRESA',
        empresaId: sesion.empresaId!,
        actor: sesion,
        accion: 'USUARIO_DESACTIVADO',
        recursoTipo: 'USUARIO',
        recursoId: usuario.id,
        recursoEtiqueta: `${usuario.nombres} ${usuario.apellidos} (${usuario.usuario})`,
        detalle: 'Cuenta desactivada y acceso bloqueado',
      });
    }
    return usuario;
  }

  @Patch(':id/reactivar')
  async reactivar(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    const usuario = await this.usuarios.cambiarActivo(sesion.empresaId!, sesion.id, id, true);
    if (this.bitacora) {
      await this.bitacora.registrar({
        ambito: 'EMPRESA',
        empresaId: sesion.empresaId!,
        actor: sesion,
        accion: 'USUARIO_REACTIVADO',
        recursoTipo: 'USUARIO',
        recursoId: usuario.id,
        recursoEtiqueta: `${usuario.nombres} ${usuario.apellidos} (${usuario.usuario})`,
        detalle: 'Cuenta reactivada',
      });
    }
    return usuario;
  }

  @Post(':id/restablecer-password')
  @HttpCode(200)
  async restablecerPassword(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    const resultado = await this.usuarios.restablecerPassword(sesion.empresaId!, sesion.id, id);
    if (this.bitacora) {
      const etiqueta = await this.bitacora.etiquetaUsuarioPorId(sesion.empresaId!, id);
      await this.bitacora.registrar({
        ambito: 'EMPRESA',
        empresaId: sesion.empresaId!,
        actor: sesion,
        accion: 'PASSWORD_USUARIO_RESTABLECIDO',
        recursoTipo: 'USUARIO',
        recursoId: id,
        recursoEtiqueta: etiqueta,
        detalle: 'Emisión de nueva contraseña temporal y cierre de sesiones activas',
      });
    }
    return resultado;
  }

  // HU-16: cambio de sede, área y puesto (solo el administrador de empresa).
  @Post('puesto/impacto')
  @HttpCode(200)
  impactoPuesto(@UsuarioActual() sesion: UsuarioSesion, @Body() dto: ImpactoPuestoDto) {
    return this.cambioPuesto.vistaPrevia(sesion.empresaId!, dto.usuarioIds, dto.puestoId);
  }

  @Patch('puesto')
  cambiarPuestoVarios(
    @UsuarioActual() sesion: UsuarioSesion,
    @Body() { usuarioIds, ...destino }: CambiarPuestoMasivoDto,
  ) {
    return this.cambioPuesto.cambiarVarios(sesion.empresaId!, sesion.id, usuarioIds, destino);
  }

  @Patch(':id/puesto')
  cambiarPuesto(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: CambiarPuestoDto,
  ) {
    return this.cambioPuesto.cambiar(sesion.empresaId!, sesion.id, id, dto);
  }

  @Get(':id/historial-puesto')
  historialPuesto(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.cambioPuesto.historial(sesion.empresaId!, id);
  }
}
