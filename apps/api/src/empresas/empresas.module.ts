import { Module } from '@nestjs/common';
import { BitacoraModule } from '../bitacora/bitacora.module';
import { EmpresasController } from './empresas.controller';
import { EmpresasService } from './empresas.service';
import { LogosController } from './logos.controller';

@Module({
  imports: [BitacoraModule],
  controllers: [EmpresasController, LogosController],
  providers: [EmpresasService],
})
export class EmpresasModule {}
