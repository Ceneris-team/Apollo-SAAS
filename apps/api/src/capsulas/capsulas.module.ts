import { Module } from '@nestjs/common';
import { MaterialesModule } from '../materiales/materiales.module';
import { CapsulasController } from './capsulas.controller';
import { CapsulasService } from './capsulas.service';
import { DiapositivasService } from './diapositivas.service';
@Module({
  imports: [MaterialesModule],
  controllers: [CapsulasController],
  providers: [CapsulasService, DiapositivasService],
})
export class CapsulasModule {}
