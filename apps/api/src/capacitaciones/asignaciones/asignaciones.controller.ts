import { Body, Controller, Get, Param, ParseUUIDPipe, Put } from '@nestjs/common';
import { Alcances, Roles, UsuarioActual, type UsuarioSesion } from '../../auth/decoradores';
import { AsignarPuestosDto } from './asignaciones.dto';
import { AsignacionesService } from './asignaciones.service';

/** APO-43: puestos que deben completar una capacitación. */
@Roles('ADMINISTRADOR_EMPRESA')
@Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA' })
@Controller('capacitaciones/:id/asignaciones')
export class AsignacionesController {
  constructor(private readonly servicio: AsignacionesService) {}
  @Get()
  listar(@UsuarioActual() s: UsuarioSesion, @Param('id', ParseUUIDPipe) id: string) {
    return this.servicio.listar(s, id);
  }
  @Put()
  guardar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AsignarPuestosDto,
  ) {
    return this.servicio.guardar(s, id, dto);
  }
}
