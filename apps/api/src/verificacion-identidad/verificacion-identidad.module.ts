import { Module } from '@nestjs/common';
import { AlmacenFotosIdentidad } from '../auth/almacen-fotos-identidad';
import { VerificacionIdentidadController } from './verificacion-identidad.controller';
import { VerificacionIdentidadService } from './verificacion-identidad.service';

@Module({
  controllers: [VerificacionIdentidadController],
  providers: [VerificacionIdentidadService, AlmacenFotosIdentidad],
  exports: [VerificacionIdentidadService],
})
export class VerificacionIdentidadModule {}
