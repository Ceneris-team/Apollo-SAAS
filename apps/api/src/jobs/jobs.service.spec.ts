import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { SendMessageCommand, SQSClient } from '@aws-sdk/client-sqs';
import { jobMessageSchema } from '@apollo/schemas';
import { EstadoTrabajoAsync } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { JobsService } from './jobs.service';

const QUEUE_URL = 'https://sqs.us-east-1.amazonaws.com/123456789012/jobs';

function crearServicio() {
  type DbArgs = Record<string, unknown>;
  const create = jest.fn<Promise<unknown>, [DbArgs]>().mockResolvedValue({});
  const update = jest.fn<Promise<unknown>, [DbArgs]>().mockResolvedValue({});
  const findMany = jest.fn<Promise<unknown>, [DbArgs]>().mockResolvedValue([]);
  const prisma = {
    trabajoAsync: { create, update, findMany },
  } as unknown as PrismaService;
  const send = jest
    .fn<Promise<{ MessageId: string }>, [SendMessageCommand]>()
    .mockResolvedValue({ MessageId: 'message-123' });
  const sqs = { send } as unknown as SQSClient;
  return {
    servicio: new JobsService(prisma, sqs, QUEUE_URL),
    create,
    update,
    findMany,
    send,
  };
}

describe('JobsService', () => {
  it('DEF-95: informa en español cuando falta SQS_QUEUE_URL', async () => {
    const prisma = {
      trabajoAsync: { create: jest.fn(), update: jest.fn(), findMany: jest.fn() },
    } as unknown as PrismaService;
    const send = jest.fn();
    const servicio = new JobsService(prisma, { send } as unknown as SQSClient, '');

    await expect(servicio.encolar('GENERAR_REPORTE', {})).rejects.toThrow(
      'No hay una cola de trabajos configurada',
    );
    expect(send).not.toHaveBeenCalled();
  });
  it('stores the job and publishes a message matching the shared schema', async () => {
    const { servicio, create, update, send } = crearServicio();

    const result = await servicio.encolar('GENERAR_REPORTE', {
      reporteId: 'reporte-01',
    });

    expect(result.estado).toBe(EstadoTrabajoAsync.PENDIENTE);
    expect(create.mock.calls[0]?.[0]).toMatchObject({
      data: {
        id: result.id,
        tipo: 'GENERAR_REPORTE',
        estado: EstadoTrabajoAsync.PENDIENTE,
      },
    });
    const sentCommand = send.mock.calls[0]?.[0];
    expect(sentCommand).toBeInstanceOf(SendMessageCommand);
    const body = sentCommand.input.MessageBody ?? '{}';
    expect(jobMessageSchema.safeParse(JSON.parse(body)).success).toBe(true);
    expect(body).toContain(result.id);
    expect(body).toContain('GENERAR_REPORTE');
    expect(body).toContain('reporte-01');
    expect(update.mock.calls[0]?.[0]).toEqual({
      where: { id: result.id },
      data: { sqsMessageId: 'message-123' },
    });
  });

  it('rejects invalid job types before writing to the database', async () => {
    const { servicio, create, send } = crearServicio();

    await expect(servicio.encolar('generar-reporte', { reporteId: 'reporte-01' })).rejects.toThrow(
      BadRequestException,
    );
    expect(create).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('records an enqueue failure and reports an unavailable queue', async () => {
    const { servicio, update, send } = crearServicio();
    send.mockRejectedValueOnce(new Error('Access denied'));

    await expect(servicio.encolar('GENERAR_REPORTE', { reporteId: 'reporte-01' })).rejects.toThrow(
      ServiceUnavailableException,
    );
    expect(update.mock.calls[0]?.[0]).toMatchObject({
      data: {
        estado: EstadoTrabajoAsync.ERROR_ENVIO,
        ultimoError: 'Access denied',
      },
    });
  });

  it('DEF-95: traduce el fallo de envío devuelto por el servicio', async () => {
    const { servicio, send } = crearServicio();
    send.mockRejectedValueOnce(new AggregateError([new Error('Access denied')]));

    await expect(servicio.encolar('GENERAR_REPORTE', {})).rejects.toMatchObject({
      status: 503,
      message: 'No se pudo iniciar el trabajo en segundo plano. Reintenta más tarde.',
    });
  });

  it('OBS-70: records a reason even when the SDK error has no message', async () => {
    const { servicio, update, send } = crearServicio();
    send.mockRejectedValueOnce(
      new AggregateError([new Error('connect ECONNREFUSED 127.0.0.1:9324')], ''),
    );

    await expect(servicio.encolar('GENERAR_REPORTE', { reporteId: 'reporte-01' })).rejects.toThrow(
      ServiceUnavailableException,
    );
    const data = (update.mock.calls[0]?.[0] as { data: { ultimoError: string } }).data;
    expect(data.ultimoError).toContain('ECONNREFUSED');
  });

  it('lists terminal jobs for support without exposing their payloads', async () => {
    const { servicio, findMany } = crearServicio();

    await servicio.listarErrores(25);

    expect(findMany.mock.calls[0]?.[0]).toMatchObject({
      where: {
        estado: {
          in: [EstadoTrabajoAsync.COLA_ERRORES, EstadoTrabajoAsync.ERROR_ENVIO],
        },
      },
      take: 25,
    });
    const query = findMany.mock.calls[0]?.[0];
    expect(query).toHaveProperty('select');
    expect(query?.select).not.toHaveProperty('payload');
  });
});
