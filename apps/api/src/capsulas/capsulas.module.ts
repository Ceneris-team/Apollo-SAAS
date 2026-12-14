import { Module } from '@nestjs/common';
import { MaterialesModule } from '../materiales/materiales.module';
import { CapsulasController } from './capsulas.controller';
import { CapsulasService } from './capsulas.service';
import { DiapositivasService } from './diapositivas.service';
import { VideoCapsulaService } from './video.service';
import { PantallasController, PracticaCursoController } from './pantallas.controller';
import { PantallasService } from './pantallas.service';
@Module({
  imports: [MaterialesModule],
  controllers: [CapsulasController, PantallasController, PracticaCursoController],
  providers: [CapsulasService, DiapositivasService, VideoCapsulaService, PantallasService],
})
export class CapsulasModule {}
