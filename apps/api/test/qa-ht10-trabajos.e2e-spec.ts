import 'dotenv/config';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { AuthService } from '../src/auth/auth.service';
import { PrismaService } from '../src/prisma/prisma.service';

// QA HT-10 (APO-360) · GET /api/trabajos/errores con la base local real.
// Sesión simulada (AuthService.resolverSesion); guard, roles, alcance y servicio son los reales.
process.env.JWT_ACCESS_SECRET ??= 'qa-ht10-'.padEnd(64, 'x');
process.env.SQS_WORKER_ENABLED = 'false';
process.env.MATERIALES_WORKER = 'false';
process.env.RENDER_WORKER = 'false';

const ID = (n: number) => `36000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const filas = [
  { id: ID(1), estado: 'COLA_ERRORES', intentos: 4, ultimoError: 'QA HT-10: fallo simulado' },
  { id: ID(2), estado: 'ERROR_ENVIO', intentos: 0, ultimoError: 'QA HT-10: SQS no disponible' },
  { id: ID(3), estado: 'COMPLETADO', intentos: 1, ultimoError: null },
  { id: ID(4), estado: 'PROCESANDO', intentos: 4, ultimoError: null },
  { id: ID(5), estado: 'REINTENTANDO', intentos: 2, ultimoError: 'QA HT-10: transitorio' },
  { id: ID(6), estado: 'PENDIENTE', intentos: 0, ultimoError: null },
] as const;

const base = {
  id: '36000000-0000-4000-8000-0000000000aa',
  email: null,
  username: 'qa.ht10',
  tenantId: null as string | null,
  sedeId: null as string | null,
  areaId: null as string | null,
  companySubdomain: null as string | null,
  debeCambiarPassword: false,
};

describe('APO-360 · HT-10 · consulta de trabajos fallidos para soporte', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const resolverSesion = jest.fn();

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AuthService)
      .useValue({ resolverSesion })
      .compile();
    app = modulo.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    prisma = modulo.get(PrismaService);
    await prisma.trabajoAsync.deleteMany({ where: { id: { in: filas.map((f) => f.id) } } });
    for (const f of filas) {
      await prisma.trabajoAsync.create({
        data: { ...f, tipo: 'QA_HT10', payload: { qa: 'HT10', empresaId: 'empresa-ajena-qa' } },
      });
    }
  });

  afterAll(async () => {
    await prisma?.trabajoAsync.deleteMany({ where: { id: { in: filas.map((f) => f.id) } } });
    await app?.close();
  });

  beforeEach(() => resolverSesion.mockReset());

  const como = (rol: string | null, extra: Partial<typeof base> = {}, limit?: string) => {
    if (rol) resolverSesion.mockResolvedValue({ usuario: { ...base, role: rol, ...extra } });
    else resolverSesion.mockResolvedValue(null);
    const r = request(app.getHttpServer()).get('/api/trabajos/errores');
    if (limit !== undefined) r.query({ limit });
    return rol ? r.set('Cookie', 'apollo_access=sesion-qa-ht10') : r;
  };

  describe('CP-392 · SUPERADMIN de plataforma ve los trabajos con error', () => {
    it('lista COLA_ERRORES y ERROR_ENVIO con intentos y último error, sin payload', async () => {
      const res = await como('SUPERADMIN').expect(200);
      const propios = (res.body as Array<Record<string, unknown>>).filter((t) =>
        String(t.id).startsWith('36000000-0000-4000-8000-00000000000'),
      );
      expect(propios.map((t) => t.estado).sort()).toEqual(['COLA_ERRORES', 'ERROR_ENVIO']);
      const cola = propios.find((t) => t.estado === 'COLA_ERRORES')!;
      expect(cola).toMatchObject({
        intentos: 4,
        ultimoError: 'QA HT-10: fallo simulado',
        tipo: 'QA_HT10',
      });
      expect(cola).not.toHaveProperty('payload');
    });

    it('no lista un trabajo PROCESANDO con 4 intentos (atascado tras una caída)', async () => {
      const res = await como('SUPERADMIN').expect(200);
      expect((res.body as Array<{ id: string }>).some((t) => t.id === ID(4))).toBe(false);
    });
  });

  describe('CP-393 · los demás roles y alcances no acceden', () => {
    it.each([
      ['ADMINISTRADOR_EMPRESA', { tenantId: '36000000-0000-4000-8000-0000000000e1' }],
      [
        'SUPERVISOR',
        { tenantId: '36000000-0000-4000-8000-0000000000e1', sedeId: 's', areaId: 'a' },
      ],
      [
        'TRABAJADOR',
        { tenantId: '36000000-0000-4000-8000-0000000000e1', sedeId: 's', areaId: 'a' },
      ],
      ['SUPERADMIN', { tenantId: '36000000-0000-4000-8000-0000000000e1' }],
    ])('%s %o → 403', async (rol, extra) => {
      await como(rol, extra).expect(403);
    });

    it('sin sesión → 401', async () => {
      await como(null).expect(401);
    });
  });

  describe('CP-394 · límites del parámetro limit', () => {
    it.each([['0'], ['101'], ['-1']])('limit=%s → 400', async (limit) => {
      await como('SUPERADMIN', {}, limit).expect(400);
    });
    it('limit=abc → 400', async () => {
      await como('SUPERADMIN', {}, 'abc').expect(400);
    });
    it('limit=1 → 1 fila', async () => {
      const res = await como('SUPERADMIN', {}, '1').expect(200);
      expect(res.body).toHaveLength(1);
    });
    it('limit=100 → 200 y como máximo 100 filas', async () => {
      const res = await como('SUPERADMIN', {}, '100').expect(200);
      expect((res.body as unknown[]).length).toBeLessThanOrEqual(100);
    });
  });
});
