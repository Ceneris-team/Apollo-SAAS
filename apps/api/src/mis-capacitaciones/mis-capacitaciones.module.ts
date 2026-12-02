import { Module } from '@nestjs/common';
import { MisCapacitacionesController } from './mis-capacitaciones.controller';
import { MisCapacitacionesService } from './mis-capacitaciones.service';

@Module({
  controllers: [MisCapacitacionesController],
  providers: [MisCapacitacionesService],
})
export class MisCapacitacionesModule {}
