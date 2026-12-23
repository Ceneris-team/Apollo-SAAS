import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  ExceptionFilter,
  PayloadTooLargeException,
} from '@nestjs/common';
import type { Response } from 'express';
import { MSJ_FIRMA_MUY_GRANDE } from './imagenes';

const ERRORES_SUBIDA_FIRMA: readonly [RegExp, string][] = [
  [/^Too many fields$/i, 'Se enviaron demasiados campos en la solicitud.'],
  [/^Too many files$/i, 'Solo puedes subir una imagen de firma.'],
  [/^Too many parts$/i, 'La solicitud contiene demasiadas partes.'],
  [
    /^Unexpected (?:file )?field(?:\s*-\s*.+)?$/i,
    'El archivo enviado no corresponde al campo esperado.',
  ],
  [/^Field name too long$/i, 'El nombre de uno de los campos es demasiado largo.'],
  [/^Field value too long$/i, 'El contenido de uno de los campos es demasiado largo.'],
  [/^Field name missing$/i, 'Falta el nombre de uno de los campos enviados.'],
  [
    /^Field name (?:nesting too deep|array index too large)$/i,
    'La estructura de los campos enviados no es válida.',
  ],
  [/^Invalid field name$/i, 'El nombre de uno de los campos no es válido.'],
  [/^Multipart:/i, 'El formulario enviado está incompleto o tiene un formato inválido.'],
];

export function traducirErrorSubidaFirma(mensaje: string): string | null {
  // Nest añade « - campo» a los errores de Multer si incluyen el nombre del campo.
  const [motivo] = mensaje.split(' - ', 1);
  for (const [patron, traduccion] of ERRORES_SUBIDA_FIRMA) {
    if (patron.test(motivo)) return traduccion;
  }
  return null;
}

/** Multer corta por encima de sus límites; se responde 413 o 400 en español. */
@Catch(PayloadTooLargeException, BadRequestException)
export class FirmaTamanoFilter implements ExceptionFilter {
  constructor(private readonly mensaje = MSJ_FIRMA_MUY_GRANDE) {}

  catch(error: PayloadTooLargeException | BadRequestException, host: ArgumentsHost) {
    const respuesta = host.switchToHttp().getResponse<Response>();
    if (error instanceof PayloadTooLargeException) {
      respuesta.status(413).json({
        statusCode: 413,
        message: this.mensaje,
        error: 'Payload Too Large',
      });
      return;
    }

    const cuerpo = error.getResponse();
    if (typeof cuerpo === 'string') {
      const traducido = traducirErrorSubidaFirma(cuerpo);
      respuesta.status(400).json({
        statusCode: 400,
        message: traducido ?? cuerpo,
        error: 'Bad Request',
      });
      return;
    }

    if (
      typeof cuerpo === 'object' &&
      cuerpo !== null &&
      'message' in cuerpo &&
      typeof cuerpo.message === 'string'
    ) {
      const traducido = traducirErrorSubidaFirma(cuerpo.message);
      if (traducido) {
        respuesta.status(400).json({ ...cuerpo, statusCode: 400, message: traducido });
        return;
      }
    }

    respuesta.status(400).json(cuerpo);
  }
}
