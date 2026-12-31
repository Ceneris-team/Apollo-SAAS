import { INestApplication, ValidationPipe } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { ModulesContainer } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { AuthService } from '../src/auth/auth.service';
import { PrismaService } from '../src/prisma/prisma.service';

const sesion = {
  id: 'usuario-qa',
  email: null,
  username: 'usuario.qa',
  role: 'SUPERVISOR',
  tenantId: 'empresa-qa',
  sedeId: 'sede-qa',
  areaId: 'area-qa',
  companySubdomain: 'empresa-qa',
  debeCambiarPassword: false,
};

describe('APO-347 · Autorización HTTP en NestJS', () => {
  let app: INestApplication<App>;
  let modulos: ModulesContainer;
  const resolverSesion = jest.fn();
  const usuario = {
    count: jest.fn().mockResolvedValue(0),
    findMany: jest.fn().mockResolvedValue([]),
  };

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AuthService)
      .useValue({ resolverSesion })
      .overrideProvider(PrismaService)
      .useValue({
        usuario,
        withTenantContext: (...a: unknown[]) =>
          (a.find((x) => typeof x === 'function') as (tx: unknown) => unknown)({ usuario }),
        $transaction: (c: any) => (typeof c === "function" ? c({ usuario }) : Promise.all(c)),
      })
      .compile();

    modulos = modulo.get(ModulesContainer);
    app = modulo.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  beforeEach(() => jest.clearAllMocks());

  afterAll(async () => {
    await app?.close();
  });

  function consultar(
    usuarioSesion: Partial<Omit<typeof sesion, 'tenantId' | 'sedeId' | 'areaId'>> & {
      tenantId?: string | null;
      sedeId?: string | null;
      areaId?: string | null;
    },
  ) {
    resolverSesion.mockResolvedValueOnce({
      usuario: { ...sesion, ...usuarioSesion },
    });
    return request(app.getHttpServer())
      .get('/api/usuarios')
      .set('Cookie', 'apollo_access=sesion-simulada-qa')
      .query({ estado: 'activo' });
  }

  it('CP-138 · responde 403 a una sesión de trabajador', async () => {
    await consultar({ role: 'TRABAJADOR' }).expect(403);
    expect(resolverSesion).toHaveBeenCalledTimes(1);
    expect(usuario.findMany).not.toHaveBeenCalled();
  });

  it.each(['tenantId', 'sedeId', 'areaId'] as const)(
    'CP-139 · responde 403 a un supervisor sin asignación de %s',
    async (campo) => {
      await consultar({ [campo]: null }).expect(403);
      expect(resolverSesion).toHaveBeenCalledTimes(1);
      expect(usuario.findMany).not.toHaveBeenCalled();
    },
  );

  it('CP-140 · aplica empresa, sede y área en listado y conteo', async () => {
    await consultar({}).expect(200);
    const where = {
      empresaId: sesion.tenantId,
      sedeId: sesion.sedeId,
      areaId: sesion.areaId,
      activo: true,
    };
    const predicado = { where: expect.objectContaining(where) };
    expect(usuario.findMany).toHaveBeenCalledWith(expect.objectContaining(predicado));
    expect(usuario.count).toHaveBeenCalledWith(predicado);
  });

  it('CP-141 · permite consultar al administrador de empresa', async () => {
    await consultar({ role: 'ADMINISTRADOR_EMPRESA' })
      .expect(200)
      .expect({ items: [], total: 0, pagina: 1, tamano: 20, paginas: 0 });
    expect(usuario.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          empresaId: sesion.tenantId,
          activo: true,
        }),
      }),
    );
  });

  it('CP-142 · registra el inventario de endpoints del grafo real de NestJS', () => {
    const rutas = [...modulos.values()]
      .flatMap(({ controllers }) =>
        [...controllers.values()].flatMap(({ metatype }) => {
          if (!metatype) return [];
          const prototipo = metatype.prototype as object;
          return Object.entries(Object.getOwnPropertyDescriptors(prototipo))
            .filter(
              ([, { value }]) =>
                typeof value === 'function' &&
                Reflect.hasMetadata(PATH_METADATA, value) &&
                Reflect.hasMetadata(METHOD_METADATA, value),
            )
            .map(([metodo]) => `${metatype.name}.${metodo}`);
        }),
      )
      .sort();

    expect(new Set(rutas).size).toBe(rutas.length);
    expect(rutas.length).toBeGreaterThan(0);
    console.info('CP-142 Inventario NestJS', JSON.stringify(rutas));
  });
});
