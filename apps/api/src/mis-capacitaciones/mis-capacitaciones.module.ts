import { Module } from '@nestjs/common';
import { MisCapacitacionesController } from './mis-capacitaciones.controller';
import { MisCapacitacionesService } from './mis-capacitaciones.service';
import { AvanceCursoService } from './avance-curso.service';
import { CertificadosController, CierreCursoService } from './cierre-curso.service';
import { IntentosCursoController } from './intentos-curso.controller';
import { DocumentosPdfModule } from '../documentos-pdf/documentos-pdf.module';

@Module({
  imports: [DocumentosPdfModule],
  controllers: [MisCapacitacionesController, CertificadosController, IntentosCursoController],
  providers: [MisCapacitacionesService, CierreCursoService, AvanceCursoService],
})
export class MisCapacitacionesModule {}
