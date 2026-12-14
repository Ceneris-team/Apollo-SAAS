import { Module } from '@nestjs/common';
import { SQSClient } from '@aws-sdk/client-sqs';
import { PrismaModule } from '../prisma/prisma.module';
import { JobsController } from './jobs.controller';
import { SQS_CLIENT, SQS_DLQ_URL, SQS_QUEUE_URL } from './jobs.constants';
import { JobProcessorRegistry } from './job-processor.registry';
import { JobsService } from './jobs.service';
import { JobsWorker } from './jobs.worker';

@Module({
  imports: [PrismaModule],
  controllers: [JobsController],
  providers: [
    JobsService,
    JobsWorker,
    JobProcessorRegistry,
    {
      provide: SQS_CLIENT,
      useFactory: () => {
        const region = process.env.AWS_REGION || process.env.SQS_REGION;
        return new SQSClient({ region: region || undefined });
      },
    },
    {
      provide: SQS_QUEUE_URL,
      useFactory: () => process.env.SQS_QUEUE_URL?.trim() || '',
    },
    {
      provide: SQS_DLQ_URL,
      useFactory: () => process.env.SQS_DLQ_URL?.trim() || '',
    },
  ],
  exports: [JobsService, JobProcessorRegistry],
})
export class JobsModule {}
