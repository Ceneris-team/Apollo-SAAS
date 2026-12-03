import { Module } from '@nestjs/common';
import { MaterialesModule } from '../materiales/materiales.module';
import { CapsulasController } from './capsulas.controller';
import { CapsulasService } from './capsulas.service';
import { DiapositivasService } from './diapositivas.service';
import { VideoCapsulaService } from './video.service';
@Module({
  imports: [MaterialesModule],
  controllers: [CapsulasController],
  providers: [CapsulasService, DiapositivasService, VideoCapsulaService],
})
export class CapsulasModule {}
