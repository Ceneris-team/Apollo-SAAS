import { Module } from '@nestjs/common';
import { JobsModule } from './jobs/jobs.module';
import { MaterialesModule } from './materiales/materiales.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({ imports: [JobsModule, MaterialesModule, PrismaModule] })
export class WorkerProcessModule {}
