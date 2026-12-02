import { Module } from '@nestjs/common';
import { CreditosIaService } from './creditos-ia.service';
import { LimitesController, NotificacionesController } from './limites.controller';
import { LimitesEmpresaService } from './limites-empresa.service';
import { LimitesService } from './limites.service';
import { NotificacionesService } from './notificaciones.service';

/** HU-03: límites de uso por empresa, billetera de créditos de IA y notificaciones. */
@Module({
  controllers: [LimitesController, NotificacionesController],
  providers: [LimitesService, CreditosIaService, LimitesEmpresaService, NotificacionesService],
  exports: [LimitesService, CreditosIaService],
})
export class LimitesModule {}
