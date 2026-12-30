import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { MessageRejected, SESv2Client, SESv2ServiceException } from '@aws-sdk/client-sesv2';
import { CorreoModule } from './correo.module';
import { CorreoService } from './correo.service';

const entrada = {
  destinatario: 'destino@example.com',
  asunto: 'Resumen semanal',
  texto: 'Contenido de prueba',
  html: '<p>Contenido de prueba</p>',
};

describe('HT-30 · CorreoService', () => {
  let servicio: CorreoService;

  beforeEach(() => {
    jest.replaceProperty(process, 'env', {
      ...process.env,
      AWS_REGION: 'us-east-1',
      SES_REGION: 'us-west-2',
      SES_FROM_EMAIL: 'notificaciones@example.com',
    });
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    jest.spyOn(SESv2Client.prototype, 'send').mockImplementation(async () => {
      throw new Error('El proveedor simulado requiere una respuesta de prueba.');
    });
    servicio = new CorreoService();
  });

  afterEach(() => {
    servicio.onModuleDestroy();
    jest.restoreAllMocks();
  });

  it('expone el servicio para módulos consumidores y delega un mensaje en UTF-8', async () => {
    const enviar = jest
      .spyOn(SESv2Client.prototype, 'send')
      .mockImplementation(async () => ({ MessageId: 'ses-123' }));
    const modulo = await Test.createTestingModule({
      imports: [CorreoModule],
      providers: [
        {
          provide: 'consumidor',
          inject: [CorreoService],
          useFactory: (servicio: CorreoService) => servicio,
        },
      ],
    }).compile();
    try {
      const resultado = await modulo.get<CorreoService>('consumidor').enviar(entrada);
      expect(resultado).toEqual({
        estado: 'aceptado',
        intentoId: expect.any(String),
        mensajeId: 'ses-123',
      });
      expect(enviar).toHaveBeenCalledTimes(1);
      expect(enviar).toHaveBeenCalledWith(
        expect.objectContaining({
          input: {
            FromEmailAddress: 'notificaciones@example.com',
            Destination: { ToAddresses: [entrada.destinatario] },
            Content: {
              Simple: {
                Subject: { Data: entrada.asunto, Charset: 'UTF-8' },
                Body: {
                  Text: { Data: entrada.texto, Charset: 'UTF-8' },
                  Html: { Data: entrada.html, Charset: 'UTF-8' },
                },
              },
            },
          },
        }),
        expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
      );
      const cliente = enviar.mock.contexts[0] as SESv2Client;
      await expect(cliente.config.region()).resolves.toBe('us-west-2');
      await expect(cliente.config.maxAttempts()).resolves.toBe(1);
      expect(Logger.prototype.log).toHaveBeenCalledWith({ evento: 'correo.ses', ...resultado });
    } finally {
      await modulo.close();
    }
  });

  it('usa AWS_REGION como respaldo y admite contenido de texto', async () => {
    delete process.env.SES_REGION;
    const enviar = jest.spyOn(SESv2Client.prototype, 'send').mockImplementation(async () => ({}));
    await expect(servicio.enviar({ ...entrada, html: undefined })).resolves.toEqual({
      estado: 'aceptado',
      intentoId: expect.any(String),
    });
    const cliente = enviar.mock.contexts[0] as SESv2Client;
    await expect(cliente.config.region()).resolves.toBe('us-east-1');
    expect(enviar.mock.calls[0][0]).toHaveProperty('input.Content.Simple.Body', {
      Text: { Data: entrada.texto, Charset: 'UTF-8' },
    });
  });

  it.each([
    { destinatario: '' },
    { destinatario: 'correo-invalido' },
    { asunto: ' ' },
    { asunto: 'Asunto\nInválido' },
    { texto: undefined, html: undefined },
    { texto: ' ', html: undefined },
  ])('rechaza datos inválidos sin consultar SES (%o)', async (cambios) => {
    const enviar = jest.spyOn(SESv2Client.prototype, 'send');
    await expect(servicio.enviar({ ...entrada, ...cambios })).rejects.toMatchObject({
      codigo: 'SOLICITUD_INVALIDA',
      message: expect.stringContaining('destinatario válido'),
    });
    expect(enviar).not.toHaveBeenCalled();
  });

  it.each(['SES_FROM_EMAIL', 'SES_REGION'])(
    'rechaza la configuración ausente de %s',
    async (variable) => {
      const enviar = jest.spyOn(SESv2Client.prototype, 'send');
      delete process.env[variable];
      if (variable === 'SES_REGION') delete process.env.AWS_REGION;
      await expect(servicio.enviar(entrada)).rejects.toMatchObject({
        codigo: 'CONFIGURACION_INVALIDA',
      });
      expect(enviar).not.toHaveBeenCalled();
    },
  );

  it.each([
    [
      new MessageRejected({
        message: 'detalle privado de AWS',
        $metadata: { httpStatusCode: 400 },
      }),
      'SES_RECHAZADO',
      'MessageRejected',
    ],
    ...[
      ['AccessDeniedException', 403],
      ['MailFromDomainNotVerifiedException', 400],
      ['TooManyRequestsException', 429],
      ['LimitExceededException', 400],
      ['SendingPausedException', 400],
      ['InternalServerErrorException', 500],
      ['correo-privado@example.com', 400],
    ].map(
      ([name, httpStatusCode]) =>
        [
          new SESv2ServiceException({
            name: String(name),
            message: 'detalle privado de AWS',
            $fault: httpStatusCode === 500 ? 'server' : 'client',
            $metadata: { httpStatusCode: Number(httpStatusCode) },
          }),
          httpStatusCode === 500 ? 'SES_INDETERMINADO' : 'SES_RECHAZADO',
          name === 'correo-privado@example.com' ? undefined : name,
        ] as const,
    ),
    [
      Object.assign(new Error('perfil y ruta privados'), { name: 'CredentialsProviderError' }),
      'CONFIGURACION_INVALIDA',
      'CredentialsProviderError',
    ],
    [new Error('detalle privado de AWS'), 'SES_INDETERMINADO', undefined],
  ] as const)(
    'comunica el fallo %s con un registro sin datos del correo',
    async (error, codigo, motivoAws) => {
      const enviar = jest.spyOn(SESv2Client.prototype, 'send').mockImplementation(async () => {
        throw error;
      });
      await expect(servicio.enviar(entrada)).rejects.toMatchObject({
        codigo,
        intentoId: expect.any(String),
      });
      expect(enviar).toHaveBeenCalledTimes(1);
      expect(Logger.prototype.log).not.toHaveBeenCalled();
      expect(Logger.prototype.warn).toHaveBeenCalledWith({
        evento: 'correo.ses',
        estado: 'fallo',
        intentoId: expect.any(String),
        codigo,
        ...(motivoAws ? { motivoAws } : {}),
      });
    },
  );
});
