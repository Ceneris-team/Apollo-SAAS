import 'dotenv/config';
// HT-25: Sentry antes que cualquier otro módulo de la app.
import './observabilidad/instrument';
import './bigint-json';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'node:path';
import { Logger, LoggerErrorInterceptor } from 'nestjs-pino';
import { AppModule } from './app.module';
import { configurarCuerpoHttp } from './cuerpo-http';
import { crearValidationPipe } from './validacion';
import { HttpExceptionFilter } from './http-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
    bodyParser: false,
  });
  configurarCuerpoHttp(app);
  // HT-25: logs en JSON (nestjs-pino) y el error completo en el log de la respuesta.
  app.useLogger(app.get(Logger));
  app.useGlobalInterceptors(new LoggerErrorInterceptor());
  app.setGlobalPrefix('api');
  // OBS-24: mismas opciones de siempre, con los mensajes por defecto traducidos al español.
  app.useGlobalPipes(crearValidationPipe());
  app.useGlobalFilters(new HttpExceptionFilter());
  // Logos subidos. La CSP impide que un SVG ejecute nada si se abre directamente.
  app.useStaticAssets(join(process.cwd(), 'uploads'), {
    prefix: '/api/uploads/',
    setHeaders: (res) => {
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  });
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
