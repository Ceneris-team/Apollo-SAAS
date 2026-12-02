import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { WorkerProcessModule } from './worker.module';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerProcessModule);
  app.enableShutdownHooks();
}

void bootstrap().catch((error: unknown) => {
  console.error('SQS worker failed to start.', error);
  process.exitCode = 1;
});
