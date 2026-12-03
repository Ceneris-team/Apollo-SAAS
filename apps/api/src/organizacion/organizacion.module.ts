import { Module } from '@nestjs/common';
import { AreasService } from './areas.service';
import { AreasController, PuestosController } from './organizacion.controller';
import { PuestosService } from './puestos.service';

/** HU-15: áreas y puestos. Los servicios se exportan para el alta rápida desde Usuarios. */
@Module({
  controllers: [AreasController, PuestosController],
  providers: [AreasService, PuestosService],
  exports: [AreasService, PuestosService],
})
export class OrganizacionModule {}
