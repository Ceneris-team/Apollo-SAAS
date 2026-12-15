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
const DLQ_URL = 'https://sqs.us-east-1.amazonaws.com/123456789012/jobs-dlq';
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
  const createMany = jest
    .fn<Promise<{ count: number }>, [DbArgs]>()
    .mockResolvedValue({ count: 1 });
  const updateMany = jest
    .fn<Promise<{ count: number }>, [DbArgs]>()
    .mockResolvedValue({ count: 1 });
  const update = jest.fn<Promise<unknown>, [DbArgs]>().mockResolvedValue({});
  const prisma = {
    trabajoAsync: { findUnique, updateMany, update, createMany },
  } as unknown as PrismaService;
  const process = processorResult
    ? jest.fn<Promise<void>, [JobMessage, number]>().mockRejectedValue(processorResult)
    : jest.fn<Promise<void>, [JobMessage, number]>().mockResolvedValue(undefined);
  const processors = { process } as unknown as JobProcessorRegistry;
  const send = jest.fn<Promise<unknown>, [unknown]>().mockResolvedValue({});
  const sqs = { send, destroy: jest.fn() } as unknown as SQSClient;
  const worker = new JobsWorker(prisma, processors, sqs, QUEUE_URL, DLQ_URL);
  const message = {
    Body: messageBody,
    ReceiptHandle: 'receipt-123',
    Attributes: {
      [MessageSystemAttributeName.ApproximateReceiveCount]: attempt,
    },
  } as Message;

  return { worker, findUnique, updateMany, update, createMany, process, send, message };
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

  it('DEF-58: only reclaims a PROCESANDO job whose lease expired', async () => {
    const { worker, updateMany, message } = crearWorker('2');

    await worker.processMessage(message);

    const claim = updateMany.mock.calls[0]?.[0] as {
      where: { OR: Record<string, unknown>[] };
      data: { bloqueoHasta: Date };
    };
    const procesando = claim.where.OR.find((c) => c.estado === EstadoTrabajoAsync.PROCESANDO);
    expect(procesando).toEqual({
      estado: EstadoTrabajoAsync.PROCESANDO,
      OR: [{ bloqueoHasta: null }, { bloqueoHasta: { lt: expect.any(Date) } }],
    });
    expect(procesando).not.toHaveProperty('intentos');
    expect(claim.data.bloqueoHasta.getTime()).toBeGreaterThan(Date.now());
  });

  it('DEF-58: a duplicate delivery of a live job neither runs nor deletes the message', async () => {
    const { worker, updateMany, process, send, message } = crearWorker('2');
    updateMany.mockResolvedValueOnce({ count: 0 });

    await worker.processMessage(message);

    expect(process).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('DEF-57: a job left PROCESANDO in the dead-letter queue becomes COLA_ERRORES', async () => {
    const { worker, findUnique, updateMany, send, message } = crearWorker('5');
    findUnique.mockResolvedValue({
      id: JOB_ID,
      tipo: 'GENERAR_REPORTE',
      estado: EstadoTrabajoAsync.PROCESANDO,
      intentos: 4,
      ultimoError: null,
      sqsMessageId: 'm-1',
    });

    await worker.reconcileDeadLetter(message);

    expect(updateMany.mock.calls[0]?.[0]).toMatchObject({
      where: { id: JOB_ID, estado: EstadoTrabajoAsync.PROCESANDO },
      data: {
        estado: EstadoTrabajoAsync.COLA_ERRORES,
        ultimoError: expect.stringContaining('intento 4/4'),
      },
    });
    expect(send).not.toHaveBeenCalled();
  });

  it('DEF-57: an invalid dead-letter message is recorded once for support', async () => {
    const { worker, createMany } = crearWorker('5');
    const invalido = { Body: '{"hola":1}', MessageId: 'msg-1', ReceiptHandle: 'r' } as Message;

    await worker.reconcileDeadLetter(invalido);
    await worker.reconcileDeadLetter(invalido);

    const filas = createMany.mock.calls.map(
      (c) => (c[0] as { data: { id: string; tipo: string; estado: string }[] }).data[0],
    );
    expect(filas[0]).toMatchObject({
      tipo: 'MENSAJE_INVALIDO',
      estado: EstadoTrabajoAsync.COLA_ERRORES,
      sqsMessageId: 'msg-1',
    });
    expect(filas[0]?.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(filas[1]?.id).toBe(filas[0]?.id);
    expect(createMany.mock.calls[0]?.[0]).toMatchObject({ skipDuplicates: true });
  });

  it('DEF-57: an unknown job in the dead-letter queue is recorded too', async () => {
    const { worker, findUnique, createMany, message } = crearWorker('5');
    findUnique.mockResolvedValue(null);

    await worker.reconcileDeadLetter({ ...message, MessageId: 'msg-2' });

    expect(createMany.mock.calls[0]?.[0]).toMatchObject({
      data: [{ tipo: 'MENSAJE_INVALIDO', ultimoError: expect.stringContaining(JOB_ID) }],
    });
  });

  it('DEF-57: a completed duplicate is removed from the dead-letter queue', async () => {
    const { worker, findUnique, updateMany, send, message } = crearWorker('5');
    findUnique.mockResolvedValue({
      id: JOB_ID,
      tipo: 'GENERAR_REPORTE',
      estado: EstadoTrabajoAsync.COMPLETADO,
      intentos: 1,
    });

    await worker.reconcileDeadLetter(message);

    expect(updateMany).not.toHaveBeenCalled();
    const borrar = send.mock.calls[0]?.[0] as DeleteMessageCommand;
    expect(borrar).toBeInstanceOf(DeleteMessageCommand);
    expect(borrar.input.QueueUrl).toBe(DLQ_URL);
  });

  it('DEF-57: closes jobs whose worker died on the final attempt', async () => {
    const { worker, updateMany } = crearWorker('1');
    const ahora = new Date('2026-12-14T12:00:00Z');

    await worker.cerrarTrabajosCaidos(ahora);

    expect(updateMany.mock.calls[0]?.[0]).toMatchObject({
      where: {
        estado: EstadoTrabajoAsync.PROCESANDO,
        intentos: { gte: 4 },
        bloqueoHasta: { lt: new Date('2026-12-14T11:59:00Z') },
      },
      data: { estado: EstadoTrabajoAsync.COLA_ERRORES },
    });
  });
});
