import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  ExceptionFilter,
  PayloadTooLargeException,
} from '@nestjs/common';
import type { Response } from 'express';
import { MSJ_IMAGEN_MUY_GRANDE } from './imagenes-banco';

const ERRORES_SUBIDA_IMAGEN: readonly [RegExp, string][] = [
  [/^Too many fields$/i, 'Se enviaron demasiados campos en la solicitud.'],
  [/^Too many files$/i, 'Solo puedes subir una imagen a la vez.'],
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

export function traducirErrorSubidaImagen(mensaje: string): string | null {
  for (const [patron, traduccion] of ERRORES_SUBIDA_IMAGEN) {
    if (patron.test(mensaje)) return traduccion;
  }
  return null;
}

/** Traduce al español los errores 413 y 400 que genera Multer/Busboy al subir una imagen de juego. */
@Catch(PayloadTooLargeException, BadRequestException)
export class ImagenJuegoSubidaFilter implements ExceptionFilter {
  constructor(private readonly mensaje = MSJ_IMAGEN_MUY_GRANDE) {}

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
      const traducido = traducirErrorSubidaImagen(cuerpo);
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
      const traducido = traducirErrorSubidaImagen(cuerpo.message);
      if (traducido) {
        respuesta.status(400).json({ ...cuerpo, statusCode: 400, message: traducido });
        return;
      }
    }

    respuesta.status(400).json(cuerpo);
  }
}
