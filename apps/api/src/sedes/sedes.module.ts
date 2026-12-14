import { Module } from '@nestjs/common';
import { LimitesModule } from '../limites/limites.module';
import { SedesController } from './sedes.controller';
import { SedesService } from './sedes.service';

@Module({
  imports: [LimitesModule],
  controllers: [SedesController],
  providers: [SedesService],
})
export class SedesModule {}
