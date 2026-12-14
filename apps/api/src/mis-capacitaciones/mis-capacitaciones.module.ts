import { Module } from '@nestjs/common';
import { MaterialesModule } from '../materiales/materiales.module';
import { AvanceVideoService } from './avance-video.service';
import { MisCapacitacionesController } from './mis-capacitaciones.controller';
import { MisCapacitacionesService } from './mis-capacitaciones.service';

@Module({
  imports: [MaterialesModule],
  controllers: [MisCapacitacionesController],
  providers: [MisCapacitacionesService, AvanceVideoService],
})
export class MisCapacitacionesModule {}
