import { randomUUID } from 'node:crypto';
import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { SendEmailCommand, SESv2Client, SESv2ServiceException } from '@aws-sdk/client-sesv2';
import { z } from '@apollo/schemas';

const direccion = z.string().trim().email();
const solicitud = z
  .object({
    destinatario: direccion,
    asunto: z
      .string()
      .trim()
      .min(1)
      .refine((asunto) => !['\r', '\n', '\0'].some((control) => asunto.includes(control))),
    texto: z.string().trim().min(1).optional(),
    html: z.string().trim().min(1).optional(),
  })
  .refine(({ texto, html }) => texto !== undefined || html !== undefined);

export type SolicitudCorreo = z.input<typeof solicitud>;
export interface CorreoAceptado {
  estado: 'aceptado';
  intentoId: string;
  mensajeId?: string;
}

const mensajes = {
  SOLICITUD_INVALIDA: 'Indica un destinatario válido, un asunto y contenido de texto o HTML.',
  CONFIGURACION_INVALIDA:
    'Configura la región de SES, un remitente válido y las credenciales de AWS para enviar correos.',
  SES_RECHAZADO: 'Amazon SES rechazó la solicitud de correo.',
  SES_INDETERMINADO: 'No se pudo confirmar que Amazon SES aceptara la solicitud de correo.',
} as const;

// Solo se registran nombres conocidos. El mensaje y los detalles del proveedor pueden contener datos privados.
const motivosSes = new Set([
  'AccessDenied',
  'AccessDeniedException',
  'AccountSuspendedException',
  'BadRequestException',
  'ForbiddenException',
  'InternalServerErrorException',
  'InvalidSignatureException',
  'LimitExceededException',
  'MailFromDomainNotVerifiedException',
  'MessageRejected',
  'NotFoundException',
  'SendingPausedException',
  'ServiceUnavailableException',
  'SignatureDoesNotMatch',
  'ThrottlingException',
  'TooManyRequestsException',
  'UnrecognizedClientException',
]);

export class ErrorEnvioCorreo extends Error {
  constructor(
    readonly codigo: keyof typeof mensajes,
    readonly intentoId: string,
  ) {
    super(mensajes[codigo]);
    this.name = 'ErrorEnvioCorreo';
  }
}

@Injectable()
export class CorreoService implements OnModuleDestroy {
  private readonly logger = new Logger(CorreoService.name);
  private cliente?: SESv2Client;

  async enviar(entrada: SolicitudCorreo): Promise<CorreoAceptado> {
    const intentoId = randomUUID();
    try {
      const correo = solicitud.safeParse(entrada);
      if (!correo.success) throw new ErrorEnvioCorreo('SOLICITUD_INVALIDA', intentoId);

      const region = process.env.SES_REGION?.trim() || process.env.AWS_REGION?.trim();
      const remitente = direccion.safeParse(process.env.SES_FROM_EMAIL);
      if (!region || !/^[a-z]{2}(?:-[a-z0-9]+)+-\d+$/u.test(region) || !remitente.success) {
        throw new ErrorEnvioCorreo('CONFIGURACION_INVALIDA', intentoId);
      }

      this.cliente ??= new SESv2Client({ region, maxAttempts: 1 });
      const { destinatario, asunto, texto, html } = correo.data;
      const { MessageId } = await this.cliente.send(
        new SendEmailCommand({
          FromEmailAddress: remitente.data,
          Destination: { ToAddresses: [destinatario] },
          Content: {
            Simple: {
              Subject: { Data: asunto, Charset: 'UTF-8' },
              Body: {
                ...(texto ? { Text: { Data: texto, Charset: 'UTF-8' } } : {}),
                ...(html ? { Html: { Data: html, Charset: 'UTF-8' } } : {}),
              },
            },
          },
        }),
        { abortSignal: AbortSignal.timeout(10_000) },
      );

      const resultado: CorreoAceptado = {
        estado: 'aceptado',
        intentoId,
        ...(MessageId ? { mensajeId: MessageId } : {}),
      };
      this.logger.log({ evento: 'correo.ses', ...resultado });
      return resultado;
    } catch (error) {
      const errorSes = error instanceof SESv2ServiceException ? error : undefined;
      // La cadena de credenciales del SDK falla antes de poder firmar y enviar la solicitud.
      const sinCredenciales = error instanceof Error && error.name === 'CredentialsProviderError';
      const status = errorSes?.$metadata.httpStatusCode;
      const rechazo = status !== undefined && status >= 400 && status < 500 && status !== 408;
      const codigo = sinCredenciales
        ? 'CONFIGURACION_INVALIDA'
        : rechazo
          ? 'SES_RECHAZADO'
          : 'SES_INDETERMINADO';
      const fallo =
        error instanceof ErrorEnvioCorreo ? error : new ErrorEnvioCorreo(codigo, intentoId);
      const motivoAws = sinCredenciales
        ? 'CredentialsProviderError'
        : errorSes && motivosSes.has(errorSes.name)
          ? errorSes.name
          : undefined;
      this.logger.warn({
        evento: 'correo.ses',
        estado: 'fallo',
        intentoId,
        codigo: fallo.codigo,
        ...(motivoAws ? { motivoAws } : {}),
      });
      throw fallo;
    }
  }

  onModuleDestroy() {
    this.cliente?.destroy();
  }
}
