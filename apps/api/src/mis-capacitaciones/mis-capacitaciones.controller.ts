import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { MisCapacitacionesService } from './mis-capacitaciones.service';
import { CierreCursoService } from './cierre-curso.service';
import { AvanceCursoService } from './avance-curso.service';

/** HU-44: capacitaciones del trabajador según su puesto. */
@Roles('TRABAJADOR')
@Controller('mis-capacitaciones')
export class MisCapacitacionesController {
  constructor(
    private readonly servicio: MisCapacitacionesService,
    private readonly cierre: CierreCursoService,
    private readonly avance: AvanceCursoService,
  ) {}
  @Get()
  listar(@UsuarioActual() s: UsuarioSesion) {
    return this.servicio.listar(s);
  }
  /** DEF-16: cápsulas de una capacitación que le toca, para abrir sus diapositivas. */
  @Get(':id/capsulas')
  capsulas(@UsuarioActual() s: UsuarioSesion, @Param('id', ParseUUIDPipe) id: string) {
    return this.servicio.capsulas(s, id);
  }

  /** HU-47: guarda el último punto del recorrido (cada 10 s y al salir). */
  @Put(':id/avance')
  @HttpCode(200)
  guardarAvance(
    @UsuarioActual() s: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() cuerpo: unknown,
  ) {
    return this.avance.guardar(s, id, cuerpo);
  }

  @Post(':id/finalizar')
  finalizar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() cuerpo: unknown,
  ) {
    return this.cierre.finalizar(s, id, cuerpo);
  }

  @Post(':id/reintentar')
  reintentar(@UsuarioActual() s: UsuarioSesion, @Param('id', ParseUUIDPipe) id: string) {
    return this.cierre.reintentar(s, id);
  }
}
