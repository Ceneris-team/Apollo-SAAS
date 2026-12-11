import { Module } from '@nestjs/common';
import { MisCapacitacionesController } from './mis-capacitaciones.controller';
import { MisCapacitacionesService } from './mis-capacitaciones.service';
import { CertificadosController, CierreCursoService } from './cierre-curso.service';
import { IntentosCursoController } from './intentos-curso.controller';

@Module({
  controllers: [MisCapacitacionesController, CertificadosController, IntentosCursoController],
  providers: [MisCapacitacionesService, CierreCursoService],
})
export class MisCapacitacionesModule {}
