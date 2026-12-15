import { ArgumentsHost, Catch, ExceptionFilter, PayloadTooLargeException } from '@nestjs/common';
import type { Response } from 'express';
import { MSJ_FIRMA_MUY_GRANDE } from './imagenes';

/** Multer corta por encima de su límite; se responde 413 en español. */
@Catch(PayloadTooLargeException)
export class FirmaTamanoFilter implements ExceptionFilter {
  catch(_: PayloadTooLargeException, host: ArgumentsHost) {
    host.switchToHttp().getResponse<Response>().status(413).json({
      statusCode: 413,
      message: MSJ_FIRMA_MUY_GRANDE,
      error: 'Payload Too Large',
    });
  }
}
