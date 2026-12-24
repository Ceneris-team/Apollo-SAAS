import {
  ChangeMessageVisibilityCommand,
  DeleteMessageCommand,
  Message,
  MessageSystemAttributeName,
  ReceiveMessageCommand,
  SQSClient,
} from '@aws-sdk/client-sqs';
import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Inject,
  Optional,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { jobMessageSchema } from '@apollo/schemas';
import { EstadoTrabajoAsync } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { reportarError } from '../observabilidad/reportar';
import {
  DLQ_VISIBILITY_TIMEOUT_SECONDS,
  MAX_CUERPO_INVALIDO,
  MAX_JOB_ATTEMPTS,
  SQS_CLIENT,
  SQS_DLQ_URL,
  SQS_QUEUE_URL,
  SQS_VISIBILITY_TIMEOUT_SECONDS,
  STALE_JOBS_SWEEP_MS,
  TIPO_MENSAJE_INVALIDO,
} from './jobs.constants';
import { JobProcessorRegistry } from './job-processor.registry';

@Injectable()
export class JobsWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JobsWorker.name);
  private running = false;
  private pollTask?: Promise<void>;
  private deadLetterTask?: Promise<void>;
  private sweepTimer?: NodeJS.Timeout;
  private abortController?: AbortController;

  constructor(
    private readonly prisma: PrismaService,
    private readonly processors: JobProcessorRegistry,
    @Inject(SQS_CLIENT) private readonly sqs: SQSClient,
    @Inject(SQS_QUEUE_URL) private readonly queueUrl: string,
    @Optional() @Inject(SQS_DLQ_URL) private readonly deadLetterUrl: string = '',
  ) {}

  onModuleInit() {
    const enabled = process.env.SQS_WORKER_ENABLED ?? 'false';
    if (enabled !== 'true' && enabled !== 'false') {
      throw new Error('SQS_WORKER_ENABLED debe ser "true" o "false".');
    }
    if (enabled === 'false') {
      this.logger.log('SQS polling is disabled for this process.');
      return;
    }
    if (!this.queueUrl) {
      throw new Error('Falta configurar SQS_QUEUE_URL para activar el worker de trabajos.');
    }

    this.running = true;
    this.abortController = new AbortController();
    this.pollTask = this.poll();
    // DEF-57: todo trabajo agotado queda en trabajos_async con estado COLA_ERRORES.
    if (this.deadLetterUrl) {
      this.deadLetterTask = this.pollDeadLetters();
    } else {
      this.logger.warn(
        'SQS_DLQ_URL is not set: dead-letter messages will not be reconciled with trabajos_async.',
      );
    }
    this.sweepTimer = setInterval(() => {
      void this.cerrarTrabajosCaidos().catch((error: unknown) => {
        this.logger.error(`Could not close stale jobs: ${this.errorMessage(error)}`);
      });
    }, STALE_JOBS_SWEEP_MS);
    this.sweepTimer.unref();
  }

  async onModuleDestroy() {
    this.running = false;
    this.abortController?.abort();
    clearInterval(this.sweepTimer);
    await Promise.all([this.pollTask, this.deadLetterTask]);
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
    const ahora = new Date();
    // DEF-58: un solo worker por trabajo. Un PROCESANDO solo se retoma si su plazo
    // venció (el worker anterior se cayó); una entrega duplicada mientras otro lo
    // procesa no lo toca y su mensaje vuelve a la cola hasta que el trabajo termine.
    const claim = await this.prisma.trabajoAsync.updateMany({
      where: {
        id: jobMessage.jobId,
        tipo: jobMessage.type,
        OR: [
          { estado: EstadoTrabajoAsync.PENDIENTE },
          { estado: EstadoTrabajoAsync.REINTENTANDO },
          {
            estado: EstadoTrabajoAsync.PROCESANDO,
            OR: [{ bloqueoHasta: null }, { bloqueoHasta: { lt: ahora } }],
          },
        ],
      },
      data: {
        estado: EstadoTrabajoAsync.PROCESANDO,
        intentos: attempt,
        iniciadoEn: ahora,
        ultimoError: null,
        bloqueoHasta: this.nuevoPlazo(ahora),
      },
    });
    if (claim.count === 0) {
      this.logger.warn(
        `Job ${jobMessage.jobId} is already being processed by another worker; skipping duplicate delivery.`,
      );
      return;
    }

    const heartbeat = this.startVisibilityHeartbeat(receiptHandle, jobMessage.jobId);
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
          bloqueoHasta: null,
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
        bloqueoHasta: null,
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

  /**
   * DEF-57: concilia un mensaje de la cola de errores con trabajos_async, para que
   * soporte vea todo fallo en GET /api/trabajos/errores:
   * - trabajo conocido sin terminar (p. ej. el worker se cayó en el 4.º intento) →
   *   COLA_ERRORES con el motivo;
   * - trabajo ya COMPLETADO (llegó un duplicado) → se borra de la DLQ, no hay fallo;
   * - mensaje inválido o de un trabajo desconocido → fila MENSAJE_INVALIDO con su
   *   cuerpo y el motivo.
   * El mensaje se conserva en la DLQ (14 días) para inspección y redrive.
   */
  async reconcileDeadLetter(message: Message) {
    const cuerpo = message.Body ?? '';
    const motivoInvalido = (motivo: string) => this.registrarMensajeInvalido(message, motivo);

    let decoded: unknown;
    try {
      decoded = JSON.parse(cuerpo);
    } catch {
      return motivoInvalido('El mensaje no es JSON válido.');
    }
    const parsed = jobMessageSchema.safeParse(decoded);
    if (!parsed.success) {
      return motivoInvalido('El mensaje no cumple el JSON Schema de trabajos (job-message).');
    }
    const { jobId, type } = parsed.data;
    const job = await this.prisma.trabajoAsync.findUnique({ where: { id: jobId } });
    if (!job) return motivoInvalido(`El trabajo ${jobId} no existe en trabajos_async.`);
    if (job.tipo !== type) {
      return motivoInvalido(`El tipo ${type} no coincide con el del trabajo ${jobId}.`);
    }

    if (job.estado === EstadoTrabajoAsync.COMPLETADO) {
      if (message.ReceiptHandle) {
        await this.deleteMessage(message.ReceiptHandle, this.deadLetterUrl);
      }
      return;
    }
    if (
      job.estado === EstadoTrabajoAsync.COLA_ERRORES ||
      job.estado === EstadoTrabajoAsync.ERROR_ENVIO
    ) {
      return;
    }
    const motivo =
      job.estado === EstadoTrabajoAsync.PROCESANDO
        ? `El worker se detuvo durante el intento ${job.intentos}/${MAX_JOB_ATTEMPTS} sin terminar; el mensaje pasó a la cola de errores.`
        : `Agotó los reintentos (${MAX_JOB_ATTEMPTS} intentos); el mensaje pasó a la cola de errores.`;
    await this.prisma.trabajoAsync.updateMany({
      where: { id: jobId, estado: job.estado },
      data: {
        estado: EstadoTrabajoAsync.COLA_ERRORES,
        ultimoError: job.ultimoError ?? motivo,
        finalizadoEn: new Date(),
        bloqueoHasta: null,
        ...(message.MessageId && !job.sqsMessageId ? { sqsMessageId: message.MessageId } : {}),
      },
    });
  }

  /**
   * DEF-57: sin la DLQ configurada también queda rastro. Un trabajo en su último
   * intento cuyo plazo venció hace más de un visibility timeout ya no se volverá
   * a entregar (SQS lo movió a la DLQ): se cierra como COLA_ERRORES.
   */
  async cerrarTrabajosCaidos(ahora = new Date()) {
    const limite = new Date(ahora.getTime() - SQS_VISIBILITY_TIMEOUT_SECONDS * 1000);
    const { count } = await this.prisma.trabajoAsync.updateMany({
      where: {
        estado: EstadoTrabajoAsync.PROCESANDO,
        intentos: { gte: MAX_JOB_ATTEMPTS },
        bloqueoHasta: { lt: limite },
      },
      data: {
        estado: EstadoTrabajoAsync.COLA_ERRORES,
        ultimoError: `El worker se detuvo durante el último intento (${MAX_JOB_ATTEMPTS}/${MAX_JOB_ATTEMPTS}); el mensaje pasó a la cola de errores.`,
        finalizadoEn: ahora,
        bloqueoHasta: null,
      },
    });
    if (count > 0) this.logger.error(`${count} job(s) stopped on their final attempt.`);
    return count;
  }

  private async registrarMensajeInvalido(message: Message, motivo: string) {
    const messageId =
      message.MessageId ??
      createHash('sha256')
        .update(message.Body ?? '')
        .digest('hex');
    // Id estable por mensaje: releerlo de la DLQ no crea filas repetidas.
    const id = this.uuidDesde(`dlq:${messageId}`);
    await this.prisma.trabajoAsync.createMany({
      data: [
        {
          id,
          tipo: TIPO_MENSAJE_INVALIDO,
          estado: EstadoTrabajoAsync.COLA_ERRORES,
          payload: { cuerpo: (message.Body ?? '').slice(0, MAX_CUERPO_INVALIDO) },
          sqsMessageId: message.MessageId?.slice(0, 128) ?? null,
          ultimoError: motivo,
          finalizadoEn: new Date(),
        },
      ],
      skipDuplicates: true,
    });
    this.logger.error(`Invalid message in the dead-letter queue (${messageId}): ${motivo}`);
  }

  private uuidDesde(texto: string) {
    const h = createHash('sha1').update(texto).digest('hex');
    // Formato UUID v5 (variante RFC 4122).
    return [
      h.slice(0, 8),
      h.slice(8, 12),
      `5${h.slice(13, 16)}`,
      `${((parseInt(h.slice(16, 18), 16) & 0x3f) | 0x80).toString(16)}${h.slice(18, 20)}`,
      h.slice(20, 32),
    ].join('-');
  }

  private nuevoPlazo(desde = new Date()) {
    return new Date(desde.getTime() + SQS_VISIBILITY_TIMEOUT_SECONDS * 1000);
  }

  private async pollDeadLetters() {
    while (this.running) {
      try {
        const result = await this.sqs.send(
          new ReceiveMessageCommand({
            QueueUrl: this.deadLetterUrl,
            MaxNumberOfMessages: 10,
            WaitTimeSeconds: 20,
            VisibilityTimeout: DLQ_VISIBILITY_TIMEOUT_SECONDS,
          }),
          { abortSignal: this.abortController?.signal },
        );
        for (const message of result.Messages ?? []) {
          if (!this.running) break;
          try {
            await this.reconcileDeadLetter(message);
          } catch (error) {
            this.logger.error(
              `Could not reconcile a dead-letter message: ${this.errorMessage(error)}`,
            );
            reportarError(error, { origen: 'sqs-dlq' });
          }
        }
      } catch (error) {
        if (!this.running && this.abortController?.signal.aborted) return;
        this.logger.error(`SQS dead-letter polling failed; retrying: ${this.errorMessage(error)}`);
        await new Promise((resolve) => setTimeout(resolve, 5000));
      }
    }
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

  private startVisibilityHeartbeat(receiptHandle: string, jobId: string) {
    let renewing = false;
    const timer = setInterval(
      () => {
        if (renewing) return;
        renewing = true;
        void Promise.all([
          this.sqs.send(
            new ChangeMessageVisibilityCommand({
              QueueUrl: this.queueUrl,
              ReceiptHandle: receiptHandle,
              VisibilityTimeout: SQS_VISIBILITY_TIMEOUT_SECONDS,
            }),
          ),
          // DEF-58: el plazo en la BD avanza junto con la visibilidad del mensaje.
          this.prisma.trabajoAsync.updateMany({
            where: { id: jobId, estado: EstadoTrabajoAsync.PROCESANDO },
            data: { bloqueoHasta: this.nuevoPlazo() },
          }),
        ])
          .catch((error: unknown) => {
            this.logger.error(`Could not extend the job lease: ${this.errorMessage(error)}`);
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

  private async deleteMessage(receiptHandle: string, queueUrl = this.queueUrl) {
    await this.sqs.send(
      new DeleteMessageCommand({
        QueueUrl: queueUrl,
        ReceiptHandle: receiptHandle,
      }),
    );
  }

  private errorMessage(error: unknown) {
    return error instanceof Error ? error.message.slice(0, 2000) : String(error);
  }
}
