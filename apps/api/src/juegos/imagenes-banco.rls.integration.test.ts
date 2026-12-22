import type { INestApplication } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AuthService } from '../auth/auth.service';
import { SesionGuard } from '../auth/sesion.guard';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';
import { TenantRlsInterceptor } from '../prisma/tenant-rls.interceptor';
import { JuegosModule } from './juegos.module';
import { IMAGEN_JUEGO_ALTO, IMAGEN_JUEGO_ANCHO, MAX_IMAGEN_JUEGO_BYTES } from './imagenes-banco';

describe('HU-31: subir imagen a un espacio de juego y guardarla en el banco (RLS)', () => {
  jest.setTimeout(30_000);
  const empresaA = randomUUID();
  const empresaB = randomUUID();
  const adminA = randomUUID();
  const trabajadorA = randomUUID();
  const adminB = randomUUID();
  const cursoId = randomUUID();
  const capsulaId = randomUUID();
  const espacioId = 'foto-tablero-bloqueado';

  const sesiones: Record<
    string,
    { id: string; username: string; email: null; role: string; tenantId: string }
  > = {
    'admin-a': {
      id: adminA,
      username: 'admin.a',
      email: null,
      role: 'ADMINISTRADOR_EMPRESA',
      tenantId: empresaA,
    },
    'trabajador-a': {
      id: trabajadorA,
      username: 'trab.a',
      email: null,
      role: 'TRABAJADOR',
      tenantId: empresaA,
    },
    'admin-b': {
      id: adminB,
      username: 'admin.b',
      email: null,
      role: 'ADMINISTRADOR_EMPRESA',
      tenantId: empresaB,
    },
  };

  let app: INestApplication<App> | undefined;
  let db: PrismaService | undefined;

  beforeAll(async () => {
    const databaseUrl = process.env.RLS_TEST_DATABASE_URL;
    if (!databaseUrl) throw new Error('Configura RLS_TEST_DATABASE_URL con la base de pruebas.');
    jest.replaceProperty(process, 'env', {
      ...process.env,
      DATABASE_URL: databaseUrl,
    });

    const modulo = await Test.createTestingModule({
      imports: [PrismaModule, JuegosModule],
      providers: [
        {
          provide: AuthService,
          useValue: {
            resolverSesion: (token?: string) =>
              token && sesiones[token] ? { usuario: sesiones[token] } : null,
          },
        },
        { provide: APP_GUARD, useClass: SesionGuard },
        { provide: APP_INTERCEPTOR, useClass: TenantRlsInterceptor },
      ],
    }).compile();

    db = modulo.get<PrismaService>(PrismaService);
    const rucA = `20${Math.floor(100_000_000 + Math.random() * 899_999_999)}`;
    const rucB = `20${Math.floor(100_000_000 + Math.random() * 899_999_999)}`;

    await db.withTenantContext(null, true, async () => {
      await db!.empresa.createMany({
        data: [
          {
            id: empresaA,
            razonSocial: 'Empresa HU31 A',
            ruc: rucA,
            subdominio: `hu31a-${empresaA.slice(0, 8)}`,
          },
          {
            id: empresaB,
            razonSocial: 'Empresa HU31 B',
            ruc: rucB,
            subdominio: `hu31b-${empresaB.slice(0, 8)}`,
          },
        ],
      });
      await db!.usuario.createMany({
        data: [
          {
            id: adminA,
            empresaId: empresaA,
            nombres: 'Admin',
            apellidos: 'A',
            usuario: 'admin.a',
            passwordHash: 'x',
            rol: 'ADMINISTRADOR_EMPRESA',
          },
          {
            id: trabajadorA,
            empresaId: empresaA,
            nombres: 'Trabajador',
            apellidos: 'A',
            usuario: 'trab.a',
            passwordHash: 'x',
            rol: 'TRABAJADOR',
          },
          {
            id: adminB,
            empresaId: empresaB,
            nombres: 'Admin',
            apellidos: 'B',
            usuario: 'admin.b',
            passwordHash: 'x',
            rol: 'ADMINISTRADOR_EMPRESA',
          },
        ],
      });
    });

    await db.withTenantContext(empresaA, false, async () => {
      await db!.capacitacion.create({
        data: {
          id: cursoId,
          empresaId: empresaA,
          creadoPorId: adminA,
          titulo: 'Bloqueo y etiquetado',
          descripcion: 'Control de energías peligrosas',
          categoria: 'SST',
          duracionMinutos: 30,
          intentos: 3,
          estado: 'DRAFT',
        },
      });
      await db!.capsula.create({
        data: {
          id: capsulaId,
          empresaId: empresaA,
          capacitacionId: cursoId,
          creadoPorId: adminA,
          tipo: 'JUEGO',
          titulo: 'Ordena el bloqueo',
          orden: 1,
          contenido: {},
        },
      });
      await db!.juegoRevision.create({
        data: {
          empresaId: empresaA,
          capsulaId,
          estado: 'DRAFT',
          contenido: {
            templateId: 'drag_drop_blocks',
            version: '1.0',
            config: { pointsPerHit: 2, passingScore: 4, requireCompletion: true },
            espaciosImagen: [
              { id: espacioId, descripcion: 'Tablero eléctrico principal con candado rojo' },
            ],
            data: {
              steps: [
                { id: 'a', texto: 'Cortar', explanation: 'Evita descargas.' },
                { id: 'b', texto: 'Bloquear', explanation: 'Evita reconexiones.' },
                { id: 'c', texto: 'Verificar', explanation: 'Confirma energía cero.' },
              ],
            },
          },
        },
      });
    });

    app = modulo.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    if (!db) return;
    await db.withTenantContext(empresaA, false, async () => {
      await db!.imagenBanco.deleteMany({ where: { empresaId: empresaA } });
      await db!.juegoRevision.deleteMany({ where: { empresaId: empresaA } });
      await db!.capsula.deleteMany({ where: { empresaId: empresaA } });
      await db!.capacitacion.deleteMany({ where: { empresaId: empresaA } });
    });
    await db.withTenantContext(null, true, async () => {
      await db!.usuario.deleteMany({ where: { empresaId: { in: [empresaA, empresaB] } } });
      await db!.empresa.deleteMany({ where: { id: { in: [empresaA, empresaB] } } });
    });
    await db.$disconnect();
  });

  it('sube una foto PNG, la optimiza a WebP 960×720, la guarda en el banco y la aísla por empresa (RLS)', async () => {
    const api = request(app!.getHttpServer());
    const rutaSubida = `/api/capacitaciones/${cursoId}/imagenes-juegos/${capsulaId}/${espacioId}`;
    const rutaLista = `/api/capacitaciones/${cursoId}/imagenes-juegos`;

    // 1. Antes de subir, el espacio está pendiente.
    const inicial = await api.get(rutaLista).set('Cookie', 'apollo_access=admin-a').expect(200);
    expect(inicial.body.imagenes).toEqual([
      {
        id: espacioId,
        descripcion: 'Tablero eléctrico principal con candado rojo',
        juegoId: capsulaId,
        juegoTitulo: 'Ordena el bloqueo',
        completada: false,
      },
    ]);

    // 2. Subir una imagen PNG panorámica (1600×500) -> recorte automático 960×720 WebP.
    const png = await sharp({
      create: { width: 1600, height: 500, channels: 3, background: { r: 220, g: 80, b: 40 } },
    })
      .png()
      .toBuffer();

    const subida = await api
      .post(rutaSubida)
      .set('Cookie', 'apollo_access=admin-a')
      .attach('imagen', png, { filename: 'tablero.png', contentType: 'image/png' })
      .expect(201);

    expect(subida.body).toMatchObject({
      espacioId,
      juegoId: capsulaId,
      completada: true,
      imagen: {
        nombreOriginal: 'tablero.png',
        descripcion: 'Tablero eléctrico principal con candado rojo',
        formato: 'webp',
        ancho: IMAGEN_JUEGO_ANCHO,
        alto: IMAGEN_JUEGO_ALTO,
      },
    });
    const imagenId: string = subida.body.imagen.id;
    const imagenUrl: string = subida.body.imagen.url;
    expect(imagenUrl).toBe(`/api/imagenes-banco/${imagenId}`);

    // 3. El espacio ahora aparece completado con su imagenUrl.
    const despues = await api.get(rutaLista).set('Cookie', 'apollo_access=admin-a').expect(200);
    expect(despues.body.imagenes).toEqual([
      {
        id: espacioId,
        descripcion: 'Tablero eléctrico principal con candado rojo',
        juegoId: capsulaId,
        juegoTitulo: 'Ordena el bloqueo',
        completada: true,
        imagenUrl,
      },
    ]);

    // 4. La imagen aparece en el banco de la empresa A y NO en el de la empresa B (RLS).
    const bancoA = await api
      .get('/api/imagenes-banco')
      .set('Cookie', 'apollo_access=admin-a')
      .expect(200);
    expect(bancoA.body).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: imagenId, formato: 'webp' })]),
    );

    const bancoB = await api
      .get('/api/imagenes-banco')
      .set('Cookie', 'apollo_access=admin-b')
      .expect(200);
    expect(bancoB.body).toEqual([]);

    // 5. Un trabajador de empresa A puede descargar el WebP; admin de empresa B recibe 404.
    const descargaA = await api
      .get(imagenUrl)
      .set('Cookie', 'apollo_access=trabajador-a')
      .expect(200);
    expect(descargaA.headers['content-type']).toMatch(/image\/webp/);
    const meta = await sharp(descargaA.body as Buffer).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(IMAGEN_JUEGO_ANCHO);
    expect(meta.height).toBe(IMAGEN_JUEGO_ALTO);

    await api.get(imagenUrl).set('Cookie', 'apollo_access=admin-b').expect(404);
  });

  it('responde en español ante archivo > 10 MB (413) y campos extra en multipart (400)', async () => {
    const api = request(app!.getHttpServer());
    const rutaSubida = `/api/capacitaciones/${cursoId}/imagenes-juegos/${capsulaId}/${espacioId}`;

    const grande = Buffer.alloc(MAX_IMAGEN_JUEGO_BYTES + 1, 0x41);
    const res413 = await api
      .post(rutaSubida)
      .set('Cookie', 'apollo_access=admin-a')
      .attach('imagen', grande, { filename: 'enorme.jpg', contentType: 'image/jpeg' })
      .expect(413);
    expect(res413.body.message).toBe('La imagen no puede superar los 10 MB.');

    const png = await sharp({
      create: { width: 100, height: 100, channels: 3, background: { r: 0, g: 0, b: 0 } },
    })
      .png()
      .toBuffer();
    const res400 = await api
      .post(rutaSubida)
      .set('Cookie', 'apollo_access=admin-a')
      .field('x', '0')
      .field('y', '0')
      .field('ancho', '1')
      .field('alto', '1')
      .field('extra', 'sobrante')
      .attach('imagen', png, { filename: 'ok.png', contentType: 'image/png' })
      .expect(400);
    expect(res400.body.message).toBe('Se enviaron demasiados campos en la solicitud.');
  });
});
