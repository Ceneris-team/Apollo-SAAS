import { Module } from '@nestjs/common';
import { ConfiguracionCertificadoController } from './configuracion.controller';
import { ConfiguracionCertificadoService } from './configuracion.service';

/** HU-57: plantilla, firmantes y (APO-261) generación del PDF del certificado. */
@Module({
  controllers: [ConfiguracionCertificadoController],
  providers: [ConfiguracionCertificadoService],
  exports: [ConfiguracionCertificadoService],
})
export class CertificadosModule {}
