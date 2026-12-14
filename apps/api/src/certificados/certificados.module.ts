import { Module } from '@nestjs/common';
import { AlmacenCertificados, S3AlmacenCertificados } from './almacen';
import { ConfiguracionCertificadoController } from './configuracion.controller';
import { ConfiguracionCertificadoService } from './configuracion.service';
import { GeneradorCertificados } from './generador';
import { PdfCertificadoController, PdfCertificadoService } from './pdf.controller';

/** HU-57: plantilla, firmantes, generación y descarga del PDF del certificado. */
@Module({
  controllers: [ConfiguracionCertificadoController, PdfCertificadoController],
  providers: [
    ConfiguracionCertificadoService,
    PdfCertificadoService,
    GeneradorCertificados,
    { provide: AlmacenCertificados, useClass: S3AlmacenCertificados },
  ],
  exports: [ConfiguracionCertificadoService],
})
export class CertificadosModule {}
