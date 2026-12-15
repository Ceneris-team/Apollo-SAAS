import { ArgumentsHost, Catch, ExceptionFilter, PayloadTooLargeException } from '@nestjs/common';
import type { Response } from 'express';
import { MSJ_FOTO_IDENTIDAD_GRANDE } from './fotos-identidad';

/** También traduce el 413 que genera Multer antes de llegar al servicio. */
@Catch(PayloadTooLargeException)
export class FotoIdentidadTamanoFilter implements ExceptionFilter {
  catch(_: PayloadTooLargeException, host: ArgumentsHost) {
    host.switchToHttp().getResponse<Response>().status(413).json({
      statusCode: 413,
      message: MSJ_FOTO_IDENTIDAD_GRANDE,
      error: 'Archivo demasiado grande',
    });
  }
}
