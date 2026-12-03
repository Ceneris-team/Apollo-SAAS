import { MODULE_METADATA } from '@nestjs/common/constants';
import { JobsModule } from './jobs/jobs.module';
import { MaterialesModule } from './materiales/materiales.module';
import { PrismaModule } from './prisma/prisma.module';
import { WorkerProcessModule } from './worker.module';

describe('worker process module', () => {
  it('loads the SQS, material verification, and slide rendering workers', () => {
    expect(Reflect.getMetadata(MODULE_METADATA.IMPORTS, WorkerProcessModule)).toEqual(
      expect.arrayContaining([JobsModule, MaterialesModule, PrismaModule]),
    );
  });
});
