import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { MisCapacitacionesService } from './mis-capacitaciones.service';

/** HU-44: capacitaciones del trabajador según su puesto. */
@Roles('TRABAJADOR')
@Controller('mis-capacitaciones')
export class MisCapacitacionesController {
  constructor(private readonly servicio: MisCapacitacionesService) {}
  @Get()
  listar(@UsuarioActual() s: UsuarioSesion) {
    return this.servicio.listar(s);
  }
  /** DEF-16: cápsulas de una capacitación que le toca, para abrir sus diapositivas. */
  @Get(':id/capsulas')
  capsulas(@UsuarioActual() s: UsuarioSesion, @Param('id', ParseUUIDPipe) id: string) {
    return this.servicio.capsulas(s, id);
  }
}
