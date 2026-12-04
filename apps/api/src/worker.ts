import 'dotenv/config';
// HT-25: Sentry antes que cualquier otro módulo de la app.
import './observabilidad/instrument';
import { NestFactory } from '@nestjs/core';
import * as Sentry from '@sentry/nestjs';
import { Logger } from 'nestjs-pino';
import { WorkerProcessModule } from './worker.module';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerProcessModule, {
    bufferLogs: true,
  });
  app.useLogger(app.get(Logger));
  app.enableShutdownHooks();
}

void bootstrap().catch(async (error: unknown) => {
  console.error('SQS worker failed to start.', error);
  Sentry.captureException(error);
  await Sentry.flush(2000);
  process.exitCode = 1;
});
