import 'dotenv/config';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { JobsModule } from './jobs/jobs.module';

@Module({ imports: [JobsModule] })
class WorkerProcessModule {}

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerProcessModule);
  app.enableShutdownHooks();
}

void bootstrap().catch((error: unknown) => {
  console.error('SQS worker failed to start.', error);
  process.exitCode = 1;
});
