import { Module } from '@nestjs/common';
import { CorreoModule } from '../correo/correo.module';
import { ResumenSemanalController } from './resumen-semanal.controller';
import { ResumenSemanalService } from './resumen-semanal.service';
import { ResumenSemanalWorker } from './resumen-semanal.worker';

@Module({
  imports: [CorreoModule],
  controllers: [ResumenSemanalController],
  providers: [ResumenSemanalService, ResumenSemanalWorker],
  exports: [ResumenSemanalService, ResumenSemanalWorker],
})
export class ResumenSemanalModule {}
