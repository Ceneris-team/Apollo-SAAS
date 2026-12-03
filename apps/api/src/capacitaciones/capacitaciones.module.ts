import { Body, Controller, Get, Module, Post } from '@nestjs/common';
import { type CrearCapacitacion } from '@apollo/schemas';
import { Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { CapacitacionesService } from './capacitaciones.service';
import { CrearCapacitacionPipe } from './crear-capacitacion.pipe';
import { AsignacionesController } from './asignaciones/asignaciones.controller';
import { AsignacionesService } from './asignaciones/asignaciones.service';
@Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR')
@Controller('capacitaciones')
export class CapacitacionesController {
  constructor(private readonly capacitaciones: CapacitacionesService) {}
  @Get()
  @Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR', 'TRABAJADOR')
  listar(@UsuarioActual() sesion: UsuarioSesion) {
    return this.capacitaciones.listar(sesion);
  }
  @Post()
  crear(
    @UsuarioActual() sesion: UsuarioSesion,
    @Body(new CrearCapacitacionPipe()) dto: CrearCapacitacion,
  ) {
    return this.capacitaciones.crear(sesion, dto);
  }
}
@Module({
  controllers: [CapacitacionesController, AsignacionesController],
  providers: [CapacitacionesService, AsignacionesService],
})
export class CapacitacionesModule {}
