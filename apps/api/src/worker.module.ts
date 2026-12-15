import { Module } from '@nestjs/common';
import { CapacitacionesModule } from './capacitaciones/capacitaciones.module';
import { LoggerModule } from 'nestjs-pino';
import { JobsModule } from './jobs/jobs.module';
import { MaterialesModule } from './materiales/materiales.module';
import { PrismaModule } from './prisma/prisma.module';
import { opcionesLogger } from './observabilidad/logger';

@Module({
  imports: [
    LoggerModule.forRoot(opcionesLogger('worker')),
    CapacitacionesModule,
    JobsModule,
    MaterialesModule,
    PrismaModule,
  ],
})
export class WorkerProcessModule {}
