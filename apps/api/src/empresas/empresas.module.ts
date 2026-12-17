import { Module } from '@nestjs/common';
import { EmpresasController } from './empresas.controller';
import { EmpresasService } from './empresas.service';
import { LogosController } from './logos.controller';

@Module({
  controllers: [EmpresasController, LogosController],
  providers: [EmpresasService],
})
export class EmpresasModule {}
