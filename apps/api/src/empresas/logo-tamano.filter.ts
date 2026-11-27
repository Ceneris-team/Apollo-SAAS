import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  PayloadTooLargeException,
} from '@nestjs/common';
import type { Response } from 'express';
import { MSJ_LOGO_MUY_GRANDE } from './logo.validator';

/**
 * Multer corta la subida por encima de su límite y Nest responde 413
 * «File too large». Aquí se responde igual (413), pero en español.
 */
@Catch(PayloadTooLargeException)
export class LogoTamanoFilter implements ExceptionFilter {
  catch(_: PayloadTooLargeException, host: ArgumentsHost) {
    host.switchToHttp().getResponse<Response>().status(413).json({
      statusCode: 413,
      message: MSJ_LOGO_MUY_GRANDE,
      error: 'Payload Too Large',
    });
  }
}
