import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Alcances, Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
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
  crear(@UsuarioActual() sesion: UsuarioSesion, @Body() dto: CrearUsuarioDto) {
    return this.usuarios.crear(sesion.empresaId!, dto, sesion);
  }

  @Patch(':id/datos')
  editar(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: EditarUsuarioDto,
  ) {
    if (id === sesion.id) throw new BadRequestException(MSJ_NO_A_SI_MISMO);
    return this.usuarios.editar(sesion.empresaId!, id, dto, sesion);
  }

  // HU-11
  @Patch(':id/desactivar')
  desactivar(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.usuarios.cambiarActivo(sesion.empresaId!, sesion.id, id, false, sesion);
  }

  @Patch(':id/reactivar')
  reactivar(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.usuarios.cambiarActivo(sesion.empresaId!, sesion.id, id, true, sesion);
  }

  @Post(':id/restablecer-password')
  @HttpCode(200)
  restablecerPassword(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.usuarios.restablecerPassword(sesion.empresaId!, sesion.id, id, sesion);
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
