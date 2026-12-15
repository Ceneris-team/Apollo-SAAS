import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { JobsModule } from './jobs/jobs.module';
import { MaterialesModule } from './materiales/materiales.module';
import { PrismaModule } from './prisma/prisma.module';
import { opcionesLogger } from './observabilidad/logger';
import { PropuestaIaModule } from './capacitaciones/propuesta-ia.module';

@Module({
  imports: [
    LoggerModule.forRoot(opcionesLogger('worker')),
    JobsModule,
    MaterialesModule,
    PrismaModule,
    PropuestaIaModule,
  ],
})
export class WorkerProcessModule {}
