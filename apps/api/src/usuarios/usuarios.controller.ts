import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { CrearUsuarioDto } from './dto/crear-usuario.dto';
import { UsuariosService } from './usuarios.service';

/** Gestión de usuarios de la propia empresa (HU-08). La empresa sale siempre de la sesión. */
@Roles('ADMINISTRADOR_EMPRESA')
@Controller('usuarios')
export class UsuariosController {
  constructor(private readonly usuarios: UsuariosService) {}

  @Get()
  listar(@UsuarioActual() sesion: UsuarioSesion) {
    return this.usuarios.listar(sesion.empresaId!);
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

  @Post()
  crear(@UsuarioActual() sesion: UsuarioSesion, @Body() dto: CrearUsuarioDto) {
    return this.usuarios.crear(sesion.empresaId!, dto);
  }
}
