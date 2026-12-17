import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    if (exception instanceof HttpException) {
      const estado = exception.getStatus();
      const cuerpo = exception.getResponse();
      const traducido =
        typeof cuerpo === 'string'
          ? this.traducir(cuerpo)
          : this.traducirObjeto(cuerpo);
      response.status(estado).json(
        typeof traducido === 'string'
          ? { statusCode: estado, message: traducido, error: this.nombre(estado) }
          : traducido,
      );
      return;
    }
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Ocurrió un error interno. Intenta nuevamente.',
      error: 'Internal Server Error',
    });
  }

  private traducir(mensaje: string) {
    if (/Validation failed \(.+\)/.test(mensaje) && /uuid is expected/i.test(mensaje))
      return 'El identificador enviado no es válido.';
    if (/Validation failed \(.+\)/.test(mensaje) && /numeric string is expected/i.test(mensaje))
      return 'El número enviado no es válido.';
    return mensaje;
  }

  private traducirObjeto(cuerpo: unknown) {
    if (!cuerpo || typeof cuerpo !== 'object') return cuerpo;
    const dato = cuerpo as { statusCode?: number; message?: unknown; error?: unknown };
    if (typeof dato.message === 'string') {
      return { ...dato, message: this.traducir(dato.message) };
    }
    if (Array.isArray(dato.message)) {
      return {
        ...dato,
        message: dato.message.map((m) => (typeof m === 'string' ? this.traducir(m) : m)),
      };
    }
    return dato;
  }

  private nombre(estado: number) {
    return estado === HttpStatus.BAD_REQUEST
      ? 'Bad Request'
      : estado === HttpStatus.NOT_FOUND
        ? 'Not Found'
        : 'Error';
  }
}
