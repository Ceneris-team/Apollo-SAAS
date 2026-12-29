import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { BitacoraController } from './bitacora.controller';
import { BitacoraService } from './bitacora.service';

@Module({
  imports: [PrismaModule],
  controllers: [BitacoraController],
  providers: [BitacoraService],
  exports: [BitacoraService],
})
export class BitacoraModule {}
