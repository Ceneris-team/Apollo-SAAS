import {
  ChangeMessageVisibilityCommand,
  DeleteMessageCommand,
  Message,
  MessageSystemAttributeName,
  ReceiveMessageCommand,
  SQSClient,
} from '@aws-sdk/client-sqs';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit, Inject } from '@nestjs/common';
import { jobMessageSchema } from '@apollo/schemas';
import { EstadoTrabajoAsync } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { reportarError } from '../observabilidad/reportar';
import {
  MAX_JOB_ATTEMPTS,
  SQS_CLIENT,
  SQS_QUEUE_URL,
  SQS_VISIBILITY_TIMEOUT_SECONDS,
} from './jobs.constants';
import { JobProcessorRegistry } from './job-processor.registry';

@Injectable()
export class JobsWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JobsWorker.name);
  private running = false;
  private pollTask?: Promise<void>;
  private abortController?: AbortController;

  constructor(
    private readonly prisma: PrismaService,
    private readonly processors: JobProcessorRegistry,
    @Inject(SQS_CLIENT) private readonly sqs: SQSClient,
    @Inject(SQS_QUEUE_URL) private readonly queueUrl: string,
  ) {}

  onModuleInit() {
    const enabled = process.env.SQS_WORKER_ENABLED ?? 'false';
    if (enabled !== 'true' && enabled !== 'false') {
      throw new Error('SQS_WORKER_ENABLED must be either "true" or "false".');
    }
    if (enabled === 'false') {
      this.logger.log('SQS polling is disabled for this process.');
      return;
    }
    if (!this.queueUrl) {
      throw new Error('SQS_QUEUE_URL is required when the SQS worker is enabled.');
    }

    this.running = true;
    this.abortController = new AbortController();
    this.pollTask = this.poll();
  }

  async onModuleDestroy() {
    this.running = false;
    this.abortController?.abort();
    await this.pollTask;
    this.sqs.destroy();
  }

  async processMessage(message: Message) {
    const receiptHandle = message.ReceiptHandle;
    if (!message.Body || !receiptHandle) {
      this.logger.error('Received an SQS message without a body or receipt handle.');
      return;
    }

    let decoded: unknown;
    try {
      decoded = JSON.parse(message.Body);
    } catch (error) {
      this.logger.error(`Received malformed job JSON: ${this.errorMessage(error)}`);
      return;
    }
    const parsedMessage = jobMessageSchema.safeParse(decoded);
    if (!parsedMessage.success) {
      this.logger.error('Received a message that does not match the shared job schema.');
      return;
    }
    const jobMessage = parsedMessage.data;

    const job = await this.prisma.trabajoAsync.findUnique({
      where: { id: jobMessage.jobId },
    });
    if (!job) {
      this.logger.error(`Received unknown job ${jobMessage.jobId}.`);
      return;
    }
    if (job.tipo !== jobMessage.type) {
      this.logger.error(`Job type mismatch for ${jobMessage.jobId}.`);
      return;
    }
    if (job.estado === EstadoTrabajoAsync.COMPLETADO) {
      await this.deleteMessage(receiptHandle);
      return;
    }
    if (
      job.estado === EstadoTrabajoAsync.COLA_ERRORES ||
      job.estado === EstadoTrabajoAsync.ERROR_ENVIO
    ) {
      return;
    }

    const rawAttempt = Number(
      message.Attributes?.[MessageSystemAttributeName.ApproximateReceiveCount] ?? '1',
    );
    if (!Number.isInteger(rawAttempt) || rawAttempt < 1) {
      this.logger.error(`Invalid SQS receive count for job ${jobMessage.jobId}.`);
      return;
    }
    const attempt = Math.min(rawAttempt, MAX_JOB_ATTEMPTS);
    const claim = await this.prisma.trabajoAsync.updateMany({
      where: {
        id: jobMessage.jobId,
        tipo: jobMessage.type,
        OR: [
          { estado: EstadoTrabajoAsync.PENDIENTE },
          { estado: EstadoTrabajoAsync.REINTENTANDO },
          {
            estado: EstadoTrabajoAsync.PROCESANDO,
            intentos: { lt: attempt },
          },
        ],
      },
      data: {
        estado: EstadoTrabajoAsync.PROCESANDO,
        intentos: attempt,
        iniciadoEn: new Date(),
        ultimoError: null,
      },
    });
    if (claim.count === 0) return;

    const heartbeat = this.startVisibilityHeartbeat(receiptHandle);
    try {
      await this.processors.process(jobMessage, attempt);
    } catch (error) {
      const finalAttempt = attempt >= MAX_JOB_ATTEMPTS;
      const errorMessage = this.errorMessage(error);
      await this.prisma.trabajoAsync.updateMany({
        where: {
          id: jobMessage.jobId,
          estado: EstadoTrabajoAsync.PROCESANDO,
          intentos: attempt,
        },
        data: {
          estado: finalAttempt ? EstadoTrabajoAsync.COLA_ERRORES : EstadoTrabajoAsync.REINTENTANDO,
          intentos: attempt,
          ultimoError: errorMessage,
          finalizadoEn: finalAttempt ? new Date() : null,
        },
      });
      this.logger.error(
        `Job ${jobMessage.jobId} failed on attempt ${attempt}/${MAX_JOB_ATTEMPTS}: ${errorMessage}`,
      );
      // HT-25: a Sentry solo el fallo definitivo; los reintentos intermedios quedan en el log.
      if (finalAttempt) {
        reportarError(error, {
          job_id: jobMessage.jobId,
          job_type: jobMessage.type,
          intentos: attempt,
        });
      }
      return;
    } finally {
      clearInterval(heartbeat);
    }

    const completado = await this.prisma.trabajoAsync.updateMany({
      where: { id: jobMessage.jobId, estado: EstadoTrabajoAsync.PROCESANDO, intentos: attempt },
      data: {
        estado: EstadoTrabajoAsync.COMPLETADO,
        intentos: attempt,
        ultimoError: null,
        finalizadoEn: new Date(),
      },
    });
    if (!completado.count) {
      // Algunos procesadores guardan el resultado y completan el trabajo en su transacción.
      const vigente = await this.prisma.trabajoAsync.findUnique({
        where: { id: jobMessage.jobId },
        select: { estado: true },
      });
      if (vigente?.estado !== EstadoTrabajoAsync.COMPLETADO) return;
    }
    await this.deleteMessage(receiptHandle);
  }

  private async poll() {
    while (this.running) {
      try {
        const result = await this.sqs.send(
          new ReceiveMessageCommand({
            QueueUrl: this.queueUrl,
            MaxNumberOfMessages: 1,
            WaitTimeSeconds: 20,
            VisibilityTimeout: SQS_VISIBILITY_TIMEOUT_SECONDS,
            MessageSystemAttributeNames: [MessageSystemAttributeName.ApproximateReceiveCount],
          }),
          { abortSignal: this.abortController?.signal },
        );
        for (const message of result.Messages ?? []) {
          if (!this.running) break;
          try {
            await this.processMessage(message);
          } catch (error) {
            this.logger.error(`Could not process an SQS message: ${this.errorMessage(error)}`);
            reportarError(error, { origen: 'sqs' });
          }
        }
      } catch (error) {
        if (!this.running && this.abortController?.signal.aborted) return;
        this.logger.error(`SQS polling failed; retrying: ${this.errorMessage(error)}`);
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }
  }

  private startVisibilityHeartbeat(receiptHandle: string) {
    let renewing = false;
    const timer = setInterval(
      () => {
        if (renewing) return;
        renewing = true;
        void this.sqs
          .send(
            new ChangeMessageVisibilityCommand({
              QueueUrl: this.queueUrl,
              ReceiptHandle: receiptHandle,
              VisibilityTimeout: SQS_VISIBILITY_TIMEOUT_SECONDS,
            }),
          )
          .catch((error: unknown) => {
            this.logger.error(`Could not extend SQS visibility: ${this.errorMessage(error)}`);
          })
          .finally(() => {
            renewing = false;
          });
      },
      (SQS_VISIBILITY_TIMEOUT_SECONDS * 1000) / 2,
    );
    timer.unref();
    return timer;
  }

  private async deleteMessage(receiptHandle: string) {
    await this.sqs.send(
      new DeleteMessageCommand({
        QueueUrl: this.queueUrl,
        ReceiptHandle: receiptHandle,
      }),
    );
  }

  private errorMessage(error: unknown) {
    return error instanceof Error ? error.message.slice(0, 2000) : String(error);
  }
}
