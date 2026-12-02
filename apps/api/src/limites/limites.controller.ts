import { Body, Controller, Get, Param, ParseUUIDPipe, Patch } from '@nestjs/common';
import { Alcances, Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { ActualizarLimitesDto } from './limites.dto';
import { LimitesEmpresaService } from './limites-empresa.service';
import { NotificacionesService } from './notificaciones.service';

/** HU-03: plan y límites de cada empresa (solo superadministrador). */
@Roles('SUPERADMIN')
@Alcances({ SUPERADMIN: 'PLATAFORMA' })
@Controller()
export class LimitesController {
  constructor(private readonly servicio: LimitesEmpresaService) {}

  @Get('planes')
  planes() {
    return this.servicio.planes();
  }

  @Get('empresas/uso')
  uso() {
    return this.servicio.usoEmpresas();
  }

  @Get('empresas/:id/limites')
  detalle(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.servicio.detalle(id);
  }

  @Patch('empresas/:id/limites')
  actualizar(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ActualizarLimitesDto,
    @UsuarioActual() usuario: UsuarioSesion,
  ) {
    return this.servicio.actualizar(id, dto, usuario.id);
  }
}

/** HU-03: avisos de límites (administradores y supervisores); HU-16: cambio de puesto (también trabajadores). */
@Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR', 'TRABAJADOR')
@Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA', SUPERVISOR: 'EMPRESA', TRABAJADOR: 'EMPRESA' })
@Controller('notificaciones')
export class NotificacionesController {
  constructor(private readonly servicio: NotificacionesService) {}

  @Get()
  listar(@UsuarioActual() usuario: UsuarioSesion) {
    return this.servicio.listar(usuario.id);
  }

  @Patch('leidas')
  marcarTodas(@UsuarioActual() usuario: UsuarioSesion) {
    return this.servicio.marcarTodas(usuario.id);
  }

  @Patch(':id/leida')
  marcarLeida(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @UsuarioActual() usuario: UsuarioSesion,
  ) {
    return this.servicio.marcarLeida(usuario.id, id);
  }
}
