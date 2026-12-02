import { Controller, Get } from '@nestjs/common';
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
}
