import { Module } from '@nestjs/common';
import { AvanceVideoService } from './avance-video.service';
import { MisCapacitacionesController } from './mis-capacitaciones.controller';
import { MisCapacitacionesService } from './mis-capacitaciones.service';
import { AvanceCursoService } from './avance-curso.service';
import { CertificadosController, CierreCursoService } from './cierre-curso.service';
import { IntentosCursoController } from './intentos-curso.controller';
import { PreguntasVideoService } from './preguntas-video.service';

@Module({
  controllers: [MisCapacitacionesController, CertificadosController, IntentosCursoController],
  providers: [
    MisCapacitacionesService,
    CierreCursoService,
    AvanceCursoService,
    AvanceVideoService,
    PreguntasVideoService,
  ],
})
export class MisCapacitacionesModule {}
