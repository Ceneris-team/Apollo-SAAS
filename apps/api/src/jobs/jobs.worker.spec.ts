import {
  DeleteMessageCommand,
  Message,
  MessageSystemAttributeName,
  SQSClient,
} from '@aws-sdk/client-sqs';
import type { JobMessage } from '@apollo/schemas';
import { EstadoTrabajoAsync } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { JobProcessorRegistry } from './job-processor.registry';
import { JobsWorker } from './jobs.worker';

const JOB_ID = '69af8e4b-ed35-4f44-8711-7723767a0e95';
const QUEUE_URL = 'https://sqs.us-east-1.amazonaws.com/123456789012/jobs';
const messageBody = JSON.stringify({
  schemaVersion: 1,
  jobId: JOB_ID,
  type: 'GENERAR_REPORTE',
  payload: { reporteId: 'reporte-01' },
  createdAt: new Date().toISOString(),
});

function crearWorker(attempt: string, processorResult?: Error) {
  type DbArgs = Record<string, unknown>;
  const findUnique = jest.fn<Promise<unknown>, [DbArgs]>().mockResolvedValue({
    id: JOB_ID,
    tipo: 'GENERAR_REPORTE',
    estado: EstadoTrabajoAsync.PENDIENTE,
    intentos: 0,
  });
  const updateMany = jest
    .fn<Promise<{ count: number }>, [DbArgs]>()
    .mockResolvedValue({ count: 1 });
  const prisma = {
    trabajoAsync: { findUnique, updateMany },
  } as unknown as PrismaService;
  const process = processorResult
    ? jest.fn<Promise<void>, [JobMessage, number]>().mockRejectedValue(processorResult)
    : jest.fn<Promise<void>, [JobMessage, number]>().mockResolvedValue(undefined);
  const processors = { process } as unknown as JobProcessorRegistry;
  const send = jest.fn<Promise<unknown>, [unknown]>().mockResolvedValue({});
  const sqs = { send, destroy: jest.fn() } as unknown as SQSClient;
  const worker = new JobsWorker(prisma, processors, sqs, QUEUE_URL);
  const message = {
    Body: messageBody,
    ReceiptHandle: 'receipt-123',
    Attributes: {
      [MessageSystemAttributeName.ApproximateReceiveCount]: attempt,
    },
  } as Message;

  return { worker, findUnique, updateMany, process, send, message };
}

describe('JobsWorker', () => {
  it('updates completed status and deletes the message after processing', async () => {
    const { worker, updateMany, process, send, message } = crearWorker('1');

    await worker.processMessage(message);

    expect(process).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: JOB_ID, type: 'GENERAR_REPORTE' }),
      1,
    );
    expect(updateMany.mock.calls[1]?.[0]).toMatchObject({
      where: { id: JOB_ID, estado: EstadoTrabajoAsync.PROCESANDO, intentos: 1 },
      data: { estado: EstadoTrabajoAsync.COMPLETADO },
    });
    expect(send.mock.calls[0]?.[0]).toBeInstanceOf(DeleteMessageCommand);
  });

  it('does not acknowledge a delivery if a newer attempt still owns the job', async () => {
    const { worker, updateMany, findUnique, send, message } = crearWorker('1');
    updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    findUnique.mockResolvedValue({
      id: JOB_ID,
      tipo: 'GENERAR_REPORTE',
      estado: EstadoTrabajoAsync.PENDIENTE,
    });
    await worker.processMessage(message);
    expect(send).not.toHaveBeenCalledWith(expect.any(DeleteMessageCommand));
  });

  it('marks the final attempt for the dead-letter queue without deleting it', async () => {
    const { worker, updateMany, process, send, message } = crearWorker(
      '4',
      new Error('Processor failed'),
    );

    await worker.processMessage(message);

    expect(updateMany.mock.calls[1]?.[0]).toMatchObject({
      where: { id: JOB_ID, estado: EstadoTrabajoAsync.PROCESANDO },
      data: {
        estado: EstadoTrabajoAsync.COLA_ERRORES,
        intentos: 4,
        ultimoError: 'Processor failed',
      },
    });
    expect(process).toHaveBeenCalledTimes(1);
    expect(send).not.toHaveBeenCalledWith(expect.any(DeleteMessageCommand));
  });

  it('leaves earlier failures retryable and does not delete the message', async () => {
    const { worker, updateMany, send, message } = crearWorker(
      '1',
      new Error('Temporary processor failure'),
    );

    await worker.processMessage(message);

    expect(updateMany.mock.calls[1]?.[0]).toMatchObject({
      data: {
        estado: EstadoTrabajoAsync.REINTENTANDO,
        intentos: 1,
      },
    });
    expect(send).not.toHaveBeenCalledWith(expect.any(DeleteMessageCommand));
  });
});
