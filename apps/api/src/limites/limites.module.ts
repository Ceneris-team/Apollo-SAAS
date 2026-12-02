import { Module } from '@nestjs/common';
import { CreditosIaService } from './creditos-ia.service';
import { LimitesService } from './limites.service';

/** HU-03: límites de uso por empresa y billetera de créditos de IA. */
@Module({
  providers: [LimitesService, CreditosIaService],
  exports: [LimitesService, CreditosIaService],
})
export class LimitesModule {}
