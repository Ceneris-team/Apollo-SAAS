import { Module } from '@nestjs/common';
import { AiGatewayModule } from '../ai-gateway/ai-gateway.module';
import { LimitesModule } from '../limites/limites.module';
import { MaterialesModule } from '../materiales/materiales.module';
import { PreguntasController } from './preguntas.controller';
import { PreguntasService } from './preguntas.service';

@Module({
  imports: [AiGatewayModule, MaterialesModule, LimitesModule],
  controllers: [PreguntasController],
  providers: [PreguntasService],
})
export class PreguntasModule {}
