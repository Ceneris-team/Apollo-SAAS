import { Module } from '@nestjs/common';
import { AiGatewayModule } from '../ai-gateway/ai-gateway.module';
import { IaModule } from '../ia/ia.module';
import { LimitesModule } from '../limites/limites.module';
import { MaterialesModule } from '../materiales/materiales.module';
import { CapsulasController } from './capsulas.controller';
import { CapsulasService } from './capsulas.service';
import { DiapositivasService } from './diapositivas.service';
import { EscenariosService } from './escenarios.service';
import { VideoCapsulaService } from './video.service';
import { PantallasController, PracticaCursoController } from './pantallas.controller';
import { PantallasService } from './pantallas.service';
import { CapsulasIaService } from './capsulas-ia.service';
@Module({
  imports: [AiGatewayModule, MaterialesModule, IaModule, LimitesModule],
  controllers: [CapsulasController, PantallasController, PracticaCursoController],
  providers: [
    CapsulasService,
    DiapositivasService,
    VideoCapsulaService,
    PantallasService,
    CapsulasIaService,
    EscenariosService,
  ],
})
export class CapsulasModule {}
