import 'dotenv/config';
import './bigint-json';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'node:path';
import { AppModule } from './app.module';
import { crearValidationPipe } from './validacion';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.setGlobalPrefix('api');
  // OBS-24: mismas opciones de siempre, con los mensajes por defecto traducidos al español.
  app.useGlobalPipes(crearValidationPipe());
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
