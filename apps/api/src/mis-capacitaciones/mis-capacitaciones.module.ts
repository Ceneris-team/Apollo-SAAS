import { Module } from '@nestjs/common';
import { AvanceVideoService } from './avance-video.service';
import { MisCapacitacionesController } from './mis-capacitaciones.controller';
import { MisCapacitacionesService } from './mis-capacitaciones.service';
import { AvanceCursoService } from './avance-curso.service';
import { CertificadosController, CierreCursoService } from './cierre-curso.service';
import { IntentosCursoController } from './intentos-curso.controller';
import { PreguntasVideoService } from './preguntas-video.service';
import { ResultadoCursoService } from './resultado-curso.service';
import { ExamenVencimientosWorker } from './examen-vencimientos.worker';
import { RecertificacionWorker } from './recertificacion.worker';

@Module({
  controllers: [MisCapacitacionesController, CertificadosController, IntentosCursoController],
  providers: [
    MisCapacitacionesService,
    CierreCursoService,
    AvanceCursoService,
    AvanceVideoService,
    PreguntasVideoService,
    ResultadoCursoService,
    ExamenVencimientosWorker,
    RecertificacionWorker,
  ],
})
export class MisCapacitacionesModule {}
