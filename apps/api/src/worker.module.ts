import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { JobsModule } from './jobs/jobs.module';
import { MaterialesModule } from './materiales/materiales.module';
import { PrismaModule } from './prisma/prisma.module';
import { opcionesLogger } from './observabilidad/logger';

@Module({
  imports: [
    LoggerModule.forRoot(opcionesLogger('worker')),
    JobsModule,
    MaterialesModule,
    PrismaModule,
  ],
})
export class WorkerProcessModule {}
