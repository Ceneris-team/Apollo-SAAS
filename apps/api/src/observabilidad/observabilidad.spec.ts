import {
  CanActivate,
  Controller,
  ExecutionContext,
  ForbiddenException,
  Get,
  INestApplication,
  Injectable,
  Module,
  Post,
} from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, NestFactory } from '@nestjs/core';
import request from 'supertest';
import type { Options } from 'pino-http';
import type { UsuarioSesion } from '../auth/decoradores';

// HT-25: Sentry debe inicializarse antes de cargar Nest, igual que en main.ts.
process.env.SENTRY_DSN = 'https://clave@o0.ingest.sentry.io/0';
process.env.SENTRY_ENVIRONMENT = 'test';
delete process.env.LOG_PRETTY;
/* eslint-disable @typescript-eslint/no-require-imports */
// Jest no permite los hooks de carga de módulos que usa Sentry para trazas (aquí no se usan).
const avisos = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
require('./instrument');
avisos.mockRestore();
const Sentry = require('@sentry/nestjs') as typeof import('@sentry/nestjs');
const { SentryGlobalFilter, SentryModule } =
  require('@sentry/nestjs/setup') as typeof import('@sentry/nestjs/setup');
const { Logger, LoggerErrorInterceptor, LoggerModule } =
  require('nestjs-pino') as typeof import('nestjs-pino');
const { ContextoObservabilidadInterceptor } =
  require('./contexto.interceptor') as typeof import('./contexto.interceptor');
const { opcionesLogger } = require('./logger') as typeof import('./logger');
const { esFalloInesperado } = require('./reportar') as typeof import('./reportar');
/* eslint-enable @typescript-eslint/no-require-imports */

type LineaLog = Record<string, unknown> & { req?: Record<string, unknown>; msg?: string };
type EventoSentry = {
  exception?: { values?: { value?: string }[] };
  tags?: Record<string, string>;
  user?: { id?: string };
  environment?: string;
  request?: { cookies?: unknown; headers?: Record<string, string>; data?: unknown };
};

const lineas: LineaLog[] = [];
const eventos: EventoSentry[] = [];

const USUARIO: UsuarioSesion = {
  id: 'usuario-1',
  email: 'persona@empresa.pe',
  usuario: 'persona',
  rol: 'ADMINISTRADOR_EMPRESA',
  empresaId: 'empresa-1',
};

@Injectable()
class SesionFalsaGuard implements CanActivate {
  canActivate(ctx: ExecutionContext) {
    ctx.switchToHttp().getRequest<{ usuario?: UsuarioSesion }>().usuario = USUARIO;
    return true;
  }
}

@Controller()
class PruebaController {
  @Get('ok')
  ok() {
    return { ok: true };
  }

  @Post('falla')
  falla() {
    throw new Error('fallo inesperado de prueba');
  }

  @Get('prohibido')
  prohibido() {
    throw new ForbiddenException('sin permiso');
  }
}

const base = opcionesLogger('api');
@Module({
  imports: [
    SentryModule.forRoot(),
    LoggerModule.forRoot({
      pinoHttp: [
        base.pinoHttp as Options,
        { write: (linea: string) => lineas.push(JSON.parse(linea) as LineaLog) },
      ],
    }),
  ],
  controllers: [PruebaController],
  providers: [
    { provide: APP_FILTER, useClass: SentryGlobalFilter },
    { provide: APP_GUARD, useClass: SesionFalsaGuard },
    { provide: APP_INTERCEPTOR, useClass: ContextoObservabilidadInterceptor },
  ],
})
class PruebaModule {}

describe('HT-25 observabilidad', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const transporte = Sentry.getClient()!.getTransport()!;
    jest.spyOn(transporte, 'send').mockImplementation((envelope) => {
      const [, items] = envelope as unknown as [unknown, [{ type: string }, EventoSentry][]];
      for (const [cabecera, evento] of items) if (cabecera.type === 'event') eventos.push(evento);
      return Promise.resolve({});
    });
    app = await NestFactory.create(PruebaModule, { bufferLogs: true });
    app.useLogger(app.get(Logger));
    app.useGlobalInterceptors(new LoggerErrorInterceptor());
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    lineas.length = 0;
    eventos.length = 0;
  });

  const logDe = (url: string) =>
    lineas.find((l) => l.req?.url === url && l.msg?.includes('request'));

  it('escribe cada petición como JSON con su id, empresa y usuario, sin cabeceras ni query', async () => {
    const respuesta = await request(app.getHttpServer())
      .get('/api/ok?buscar=Juan%20Perez')
      .set('Cookie', 'apollo_access=secreto')
      .expect(200);

    const id = respuesta.headers['x-request-id'];
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    const linea = logDe('/api/ok');
    expect(linea).toMatchObject({
      level: 'info',
      servicio: 'api',
      entorno: 'test',
      empresaId: 'empresa-1',
      usuarioId: 'usuario-1',
      rol: 'ADMINISTRADOR_EMPRESA',
      req: { id, method: 'GET', url: '/api/ok' },
      res: { statusCode: 200 },
    });
    expect(typeof linea?.time).toBe('string');
    expect(JSON.stringify(lineas)).not.toContain('secreto');
    expect(JSON.stringify(lineas)).not.toContain('Juan');
  });

  it('respeta un X-Request-Id entrante válido', async () => {
    const respuesta = await request(app.getHttpServer())
      .get('/api/ok')
      .set('X-Request-Id', 'trace-desde-cliente-123')
      .expect(200);
    expect(respuesta.headers['x-request-id']).toBe('trace-desde-cliente-123');
  });

  it('registra el error del backend en Sentry con su contexto y sin datos sensibles', async () => {
    const respuesta = await request(app.getHttpServer())
      .post('/api/falla')
      .set('Cookie', 'apollo_access=secreto')
      .send({ password: 'clave-del-usuario' })
      .expect(500);
    await Sentry.flush(2000);

    expect(eventos).toHaveLength(1);
    const [evento] = eventos;
    expect(evento.exception?.values?.[0]?.value).toBe('fallo inesperado de prueba');
    expect(evento.environment).toBe('test');
    expect(evento.user).toEqual({ id: 'usuario-1' });
    expect(evento.tags).toMatchObject({
      request_id: respuesta.headers['x-request-id'],
      empresa_id: 'empresa-1',
      rol: 'ADMINISTRADOR_EMPRESA',
    });
    const serializado = JSON.stringify(evento);
    expect(serializado).not.toContain('secreto');
    expect(serializado).not.toContain('clave-del-usuario');
    expect(serializado).not.toContain('persona@empresa.pe');

    expect(logDe('/api/falla')).toMatchObject({ level: 'error', res: { statusCode: 500 } });
  });

  it('no envía a Sentry los errores esperados (4xx)', async () => {
    await request(app.getHttpServer()).get('/api/prohibido').expect(403);
    await Sentry.flush(2000);
    expect(eventos).toHaveLength(0);
    expect(logDe('/api/prohibido')).toMatchObject({ level: 'warn' });
  });

  it('no registra el health check del balanceador', async () => {
    await request(app.getHttpServer()).get('/api').expect(404);
    expect(lineas.filter((l) => l.req?.url === '/api')).toHaveLength(0);
  });
});

describe('esFalloInesperado', () => {
  it('distingue un archivo rechazado por validación de un fallo real', () => {
    expect(esFalloInesperado(new Error('El PDF está protegido con contraseña.'))).toBe(false);
    expect(esFalloInesperado(new TypeError('x is undefined'))).toBe(true);
    expect(esFalloInesperado(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }))).toBe(
      true,
    );
  });
});
