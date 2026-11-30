import { Body, Controller, Get, Module, Post } from '@nestjs/common';
import { Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { CapacitacionesService } from './capacitaciones.service';
import { CrearCapacitacionDto } from './crear-capacitacion.dto';
@Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR')
@Controller('capacitaciones')
export class CapacitacionesController {
  constructor(private readonly capacitaciones: CapacitacionesService) {}
  @Get()
  listar(@UsuarioActual() sesion: UsuarioSesion) {
    return this.capacitaciones.listar(sesion);
  }
  @Post()
  crear(
    @UsuarioActual() sesion: UsuarioSesion,
    @Body() dto: CrearCapacitacionDto,
  ) {
    return this.capacitaciones.crear(sesion, dto);
  }
}
@Module({
  controllers: [CapacitacionesController],
  providers: [CapacitacionesService],
})
export class CapacitacionesModule {}
