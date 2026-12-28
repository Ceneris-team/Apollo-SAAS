import { Module } from '@nestjs/common';
import { CreditosIaService } from './creditos-ia.service';
import { LimitesController, NotificacionesController } from './limites.controller';
import { ConsumoController } from './consumo.controller';
import { ConsumoPlataformaService } from './consumo-plataforma.service';
import { LimitesEmpresaService } from './limites-empresa.service';
import { LimitesService } from './limites.service';
import { NotificacionesService } from './notificaciones.service';

/** HU-03: límites de uso por empresa, billetera de créditos de IA y notificaciones. */
@Module({
  controllers: [LimitesController, NotificacionesController, ConsumoController],
  providers: [
    LimitesService,
    CreditosIaService,
    LimitesEmpresaService,
    NotificacionesService,
    ConsumoPlataformaService,
  ],
  exports: [LimitesService, CreditosIaService],
})
export class LimitesModule {}
