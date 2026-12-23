import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { SendMessageCommand, SendMessageCommandOutput, SQSClient } from '@aws-sdk/client-sqs';
import { randomUUID } from 'node:crypto';
import { jobMessageSchema, type JobMessage } from '@apollo/schemas';
import { EstadoTrabajoAsync } from '../generated/prisma/enums';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MAX_SQS_MESSAGE_BYTES, SQS_CLIENT, SQS_QUEUE_URL } from './jobs.constants';

@Injectable()
export class JobsService {
  private readonly logger = new Logger(JobsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(SQS_CLIENT) private readonly sqs: SQSClient,
    @Inject(SQS_QUEUE_URL) private readonly queueUrl: string,
  ) {}

  async encolar(tipo: string, payload: Record<string, unknown>, correlationId?: string) {
    if (!this.queueUrl) {
      throw new ServiceUnavailableException(
        'No hay una cola de trabajos configurada. Configura SQS_QUEUE_URL y vuelve a intentarlo.',
      );
    }

    const message: JobMessage = {
      schemaVersion: 1,
      jobId: randomUUID(),
      type: tipo,
      payload,
      createdAt: new Date().toISOString(),
      ...(correlationId ? { correlationId } : {}),
    };
    if (!jobMessageSchema.safeParse(message).success) {
      throw new BadRequestException('El trabajo no cumple el formato requerido.');
    }

    const body = JSON.stringify(message);
    if (Buffer.byteLength(body, 'utf8') > MAX_SQS_MESSAGE_BYTES) {
      throw new BadRequestException(
        `El trabajo supera el límite de ${MAX_SQS_MESSAGE_BYTES} bytes.`,
      );
    }

    const normalizedMessage = jobMessageSchema.parse(JSON.parse(body));
    await this.prisma.trabajoAsync.create({
      data: {
        id: message.jobId,
        tipo: message.type,
        estado: EstadoTrabajoAsync.PENDIENTE,
        payload: normalizedMessage.payload as Prisma.InputJsonValue,
      },
    });

    await this.publicarRegistrado(message, body);
    return {
      id: message.jobId,
      estado: EstadoTrabajoAsync.PENDIENTE,
      creadoEn: message.createdAt,
    };
  }

  async publicarRegistrado(message: JobMessage, body = JSON.stringify(message)) {
    if (!this.queueUrl) throw new ServiceUnavailableException('No hay una cola configurada.');
    let response: SendMessageCommandOutput;
    try {
      response = await this.sqs.send(
        new SendMessageCommand({
          QueueUrl: this.queueUrl,
          MessageBody: body,
        }),
      );
    } catch (error) {
      const errorMessage = this.errorMessage(error);
      await this.prisma.trabajoAsync.update({
        where: { id: message.jobId },
        data: {
          estado: EstadoTrabajoAsync.ERROR_ENVIO,
          ultimoError: errorMessage,
          finalizadoEn: new Date(),
        },
      });
      this.logger.error(`Could not enqueue job ${message.jobId}: ${errorMessage}`);
      throw new ServiceUnavailableException(
        'No se pudo iniciar el trabajo en segundo plano. Reintenta más tarde.',
      );
    }

    if (!response.MessageId) {
      const errorMessage = 'La cola no confirmó el envío del trabajo.';
      await this.prisma.trabajoAsync.update({
        where: { id: message.jobId },
        data: {
          estado: EstadoTrabajoAsync.ERROR_ENVIO,
          ultimoError: errorMessage,
          finalizadoEn: new Date(),
        },
      });
      throw new ServiceUnavailableException(
        'No se pudo iniciar el trabajo en segundo plano. Reintenta más tarde.',
      );
    }

    await this.prisma.trabajoAsync.update({
      where: { id: message.jobId },
      data: { sqsMessageId: response.MessageId },
    });
  }

  async listarErrores(limit: number) {
    return this.prisma.trabajoAsync.findMany({
      where: {
        estado: {
          in: [EstadoTrabajoAsync.COLA_ERRORES, EstadoTrabajoAsync.ERROR_ENVIO],
        },
      },
      orderBy: { actualizadoEn: 'desc' },
      take: limit,
      select: {
        id: true,
        tipo: true,
        estado: true,
        intentos: true,
        sqsMessageId: true,
        ultimoError: true,
        creadoEn: true,
        actualizadoEn: true,
        iniciadoEn: true,
        finalizadoEn: true,
      },
    });
  }

  /**
   * OBS-70: con SQS caído el SDK puede lanzar un error sin mensaje (p. ej. un
   * AggregateError de conexión); se usa su nombre o código para no dejar el motivo vacío.
   */
  private errorMessage(error: unknown) {
    if (!(error instanceof Error)) return 'Unknown SQS send failure.';
    if (error.message) return error.message.slice(0, 2000);
    const codigo = (error as Error & { code?: unknown }).code;
    const internos =
      error instanceof AggregateError
        ? error.errors.map((e: unknown) => (e instanceof Error ? e.message : String(e)))
        : [];
    const partes = [error.name, typeof codigo === 'string' ? codigo : '', ...internos];
    return (partes.filter(Boolean).join(': ') || 'Unknown SQS send failure.').slice(0, 2000);
  }
}
