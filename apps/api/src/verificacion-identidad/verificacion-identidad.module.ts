import { Module } from '@nestjs/common';
import { VerificacionIdentidadService } from './verificacion-identidad.service';

@Module({
  providers: [VerificacionIdentidadService],
  exports: [VerificacionIdentidadService],
})
export class VerificacionIdentidadModule {}
