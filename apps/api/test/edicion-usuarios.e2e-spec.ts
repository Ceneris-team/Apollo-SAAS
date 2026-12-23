import { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AuthService } from '../src/auth/auth.service';
import { PerfilController } from '../src/auth/perfil.controller';
import { PerfilService } from '../src/auth/perfil.service';
import { AlmacenFotosIdentidad } from '../src/auth/almacen-fotos-identidad';
import { CicloFotosIdentidad } from '../src/auth/ciclo-fotos-identidad';
import { SesionGuard } from '../src/auth/sesion.guard';
import { LimitesService } from '../src/limites/limites.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { CambioPuestoService } from '../src/usuarios/cambio-puesto/cambio-puesto.service';
import { PanelEmpresaController } from '../src/usuarios/panel-empresa.controller';
import { UsuariosController } from '../src/usuarios/usuarios.controller';
import { UsuariosService } from '../src/usuarios/usuarios.service';
import { crearValidationPipe } from '../src/validacion';

const EMPRESA = '11111111-1111-4111-8111-111111111111';
const OTRA_EMPRESA = '22222222-2222-4222-8222-222222222222';
const USUARIO = '33333333-3333-4333-8333-333333333333';
const RUTA_ADMIN = `/api/usuarios/${USUARIO}/datos`;
const RUTA_PANEL = `/api/empresas/${EMPRESA}`;
const cookie = (rol: string) => `apollo_access=${rol}`;

describe('DEF-27: edición del DNI y panel por empresa (HTTP)', () => {
  let app: INestApplication<App>;
  const usuario = {
    id: USUARIO,
    empresaId: EMPRESA,
    numeroDocumento: '12345678',
    tipoDocumento: 'DNI',
    activo: true,
  };
  const coincide = (where: { id?: string; empresaId?: string }) =>
    (!where.id || where.id === usuario.id) &&
    (!where.empresaId || where.empresaId === usuario.empresaId);
  const prisma = {
    usuario: {
      findFirst: jest.fn(({ where }) => Promise.resolve(coincide(where) ? usuario : null)),
      findUniqueOrThrow: jest.fn(() => Promise.resolve(usuario)),
      count: jest.fn(({ where }) => Promise.resolve(coincide(where) ? 1 : 0)),
      findMany: jest.fn(({ where }) => Promise.resolve(coincide(where) ? [usuario] : [])),
      update: jest.fn(({ data }) => {
        usuario.numeroDocumento = data.numeroDocumento as string;
        return Promise.resolve(usuario);
      }),
      updateMany: jest.fn(({ where, data }) => {
        if (!coincide(where) || where.activo !== usuario.activo)
          return Promise.resolve({ count: 0 });
        usuario.activo = data.activo as boolean;
        return Promise.resolve({ count: 1 });
      }),
    },
    capacitacion: {
      count: jest.fn(({ where }) => Promise.resolve(where.empresaId === EMPRESA ? 1 : 0)),
      findMany: jest.fn(({ where }) =>
        Promise.resolve(where.empresaId === EMPRESA ? [{ titulo: 'Inducción' }] : []),
      ),
    },
    $transaction: (ejecutar: (tx: unknown) => unknown) => ejecutar(prisma),
  };

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      controllers: [UsuariosController, PerfilController, PanelEmpresaController],
      providers: [
        UsuariosService,
        PerfilService,
        { provide: APP_GUARD, useClass: SesionGuard },
        { provide: PrismaService, useValue: prisma },
        { provide: CambioPuestoService, useValue: {} },
        // OBS-137 (HU-12): PerfilService inyecta el almacén de fotos y su ciclo (HT-24);
        // aquí no se tocan fotos, así que basta declararlos.
        { provide: AlmacenFotosIdentidad, useValue: {} },
        { provide: CicloFotosIdentidad, useValue: {} },
        {
          provide: LimitesService,
          useValue: {
            conLimite: (
              _empresa: string,
              _recurso: string,
              _cantidad: number,
              ejecutar: (tx: unknown) => unknown,
            ) => ejecutar(prisma),
          },
        },
        {
          provide: AuthService,
          useValue: {
            resolverSesion: (credencial: string) => {
              const role = credencial === 'ADMIN_PROPIO' ? 'ADMINISTRADOR_EMPRESA' : credencial;
              return Promise.resolve({
                usuario: {
                  id: credencial === 'ADMIN_PROPIO' || role === 'TRABAJADOR' ? USUARIO : role,
                  username: role,
                  role,
                  tenantId: role === 'SUPERADMIN' ? null : EMPRESA,
                  sedeId: EMPRESA,
                  areaId: EMPRESA,
                },
              });
            },
          },
        },
      ],
    }).compile();
    app = modulo.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(crearValidationPipe());
    await app.init();
  });

  afterAll(async () => app?.close());

  beforeEach(() => {
    usuario.numeroDocumento = '12345678';
    usuario.activo = true;
  });

  it('CP-293: el administrador guarda el DNI y el trabajador lo ve en su perfil', async () => {
    await request(app.getHttpServer())
      .patch(RUTA_ADMIN)
      .set('Cookie', cookie('ADMINISTRADOR_EMPRESA'))
      .send({ dni: '01234567', numeroDocumentoAnterior: '12345678' })
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/perfil')
      .set('Cookie', cookie('TRABAJADOR'))
      .expect(200)
      .expect(({ body }) => expect(body.numeroDocumento).toBe('01234567'));
  });

  it('rechaza un DNI inválido y la edición por un supervisor', async () => {
    const datos = { dni: '1234567A', numeroDocumentoAnterior: '12345678' };
    await request(app.getHttpServer())
      .patch(RUTA_ADMIN)
      .set('Cookie', cookie('ADMINISTRADOR_EMPRESA'))
      .send(datos)
      .expect(400);
    await request(app.getHttpServer())
      .patch(RUTA_ADMIN)
      .set('Cookie', cookie('SUPERVISOR'))
      .send({ ...datos, dni: '01234567' })
      .expect(403);
    expect(usuario.numeroDocumento).toBe('12345678');
  });

  it('mantiene la edición de la cuenta propia en el perfil', async () => {
    await request(app.getHttpServer())
      .patch(RUTA_ADMIN)
      .set('Cookie', cookie('ADMIN_PROPIO'))
      .send({ email: 'otro@ejemplo.com' })
      .expect(400);
  });

  it('el superadmin lista datos de una empresa, edita el DNI y cambia el estado de sus usuarios', async () => {
    const sesion = cookie('SUPERADMIN');
    const rutaUsuario = `${RUTA_PANEL}/usuarios/${USUARIO}`;
    await request(app.getHttpServer())
      .get(`${RUTA_PANEL}/usuarios`)
      .set('Cookie', sesion)
      .expect(200)
      .expect(({ body }) => expect(body.items).toEqual([usuario]));
    await request(app.getHttpServer())
      .get(`${RUTA_PANEL}/capacitaciones`)
      .set('Cookie', sesion)
      .expect(200)
      .expect(({ body }) => expect(body.items).toEqual([{ titulo: 'Inducción' }]));
    await request(app.getHttpServer())
      .get(`${RUTA_PANEL}/usuarios`)
      .set('Cookie', cookie('ADMINISTRADOR_EMPRESA'))
      .expect(403);
    await request(app.getHttpServer())
      .get(`/api/empresas/${OTRA_EMPRESA}/capacitaciones`)
      .set('Cookie', sesion)
      .expect(200)
      .expect(({ body }) => expect(body.items).toEqual([]));
    await request(app.getHttpServer())
      .patch(`${rutaUsuario}/datos`)
      .set('Cookie', sesion)
      .send({ dni: '01234567', numeroDocumentoAnterior: '12345678' })
      .expect(200)
      .expect(({ body }) => expect(body.numeroDocumento).toBe('01234567'));
    await request(app.getHttpServer())
      .patch(`/api/empresas/${OTRA_EMPRESA}/usuarios/${USUARIO}/desactivar`)
      .set('Cookie', sesion)
      .expect(404);
    await request(app.getHttpServer())
      .patch(`${rutaUsuario}/desactivar`)
      .set('Cookie', sesion)
      .expect(200);
    expect(usuario.activo).toBe(false);
    await request(app.getHttpServer())
      .patch(`${rutaUsuario}/reactivar`)
      .set('Cookie', sesion)
      .expect(200);
    expect(usuario.activo).toBe(true);
  });
});
