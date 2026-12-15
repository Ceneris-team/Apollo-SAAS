import { Module } from '@nestjs/common';
import { DocumentosPdfService } from './documentos-pdf.service';

@Module({
  providers: [DocumentosPdfService],
  exports: [DocumentosPdfService],
})
export class DocumentosPdfModule {}
