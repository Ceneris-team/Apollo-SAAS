import type { INestApplication } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { createHash, randomUUID } from 'node:crypto';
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
  const supervisorCreadorA = randomUUID();
  const supervisorAjenoA = randomUUID();
  const trabajadorA = randomUUID();
  const adminB = randomUUID();
  const cursoId = randomUUID();
  const cursoSupervisorId = randomUUID();
  const capsulaId = randomUUID();
  const capsulaSupervisorId = randomUUID();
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
    'sup-creador-a': {
      id: supervisorCreadorA,
      username: 'sup.creador',
      email: null,
      role: 'SUPERVISOR',
      tenantId: empresaA,
    },
    'sup-ajeno-a': {
      id: supervisorAjenoA,
      username: 'sup.ajeno',
      email: null,
      role: 'SUPERVISOR',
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
            id: supervisorCreadorA,
            empresaId: empresaA,
            nombres: 'Supervisor',
            apellidos: 'Creador',
            usuario: 'sup.creador',
            passwordHash: 'x',
            rol: 'SUPERVISOR',
          },
          {
            id: supervisorAjenoA,
            empresaId: empresaA,
            nombres: 'Supervisor',
            apellidos: 'Ajeno',
            usuario: 'sup.ajeno',
            passwordHash: 'x',
            rol: 'SUPERVISOR',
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
      await db!.capacitacion.create({
        data: {
          id: cursoSupervisorId,
          empresaId: empresaA,
          creadoPorId: supervisorCreadorA,
          titulo: 'Inspección de EPP',
          descripcion: 'Revisión de equipos de protección',
          categoria: 'SST',
          duracionMinutos: 20,
          intentos: 3,
          estado: 'DRAFT',
        },
      });
      await db!.capsula.create({
        data: {
          id: capsulaSupervisorId,
          empresaId: empresaA,
          capacitacionId: cursoSupervisorId,
          creadoPorId: supervisorCreadorA,
          tipo: 'JUEGO',
          titulo: 'Verifica el casco',
          orden: 1,
          contenido: {},
        },
      });
      await db!.juegoRevision.create({
        data: {
          empresaId: empresaA,
          capsulaId: capsulaSupervisorId,
          estado: 'DRAFT',
          contenido: {
            templateId: 'drag_drop_blocks',
            version: '1.0',
            config: { pointsPerHit: 2, passingScore: 4, requireCompletion: true },
            espaciosImagen: [{ id: espacioId, descripcion: 'Casco de seguridad dieléctrico' }],
            data: {
              steps: [
                { id: 'a', texto: 'Revisar', explanation: 'Verifica grietas.' },
                { id: 'b', texto: 'Ajustar', explanation: 'Asegura el barbiquejo.' },
                { id: 'c', texto: 'Usar', explanation: 'Protege contra impactos.' },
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
    await db.withTenantContext(empresaB, false, async () => {
      await db!.imagenBanco.deleteMany({ where: { empresaId: empresaB } });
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

    const gif = await sharp({
      create: { width: 80, height: 80, channels: 3, background: { r: 20, g: 20, b: 20 } },
    })
      .gif()
      .toBuffer();
    const resGif = await api
      .post(rutaSubida)
      .set('Cookie', 'apollo_access=admin-a')
      .attach('imagen', gif, { filename: 'anim.gif', contentType: 'image/gif' })
      .expect(400);
    expect(resGif.body.message).toBe('Selecciona una imagen JPG, PNG o WebP.');
  });

  it('CA-02 y permisos: aplica ajuste manual de recorte en JPG/WebP y restringe al supervisor creador', async () => {
    const api = request(app!.getHttpServer());
    const rutaSup = `/api/capacitaciones/${cursoSupervisorId}/imagenes-juegos/${capsulaSupervisorId}/${espacioId}`;

    // Imagen 200x100: mitad izquierda roja, mitad derecha azul en formato JPEG.
    const roja = await sharp({
      create: { width: 100, height: 100, channels: 3, background: { r: 240, g: 15, b: 15 } },
    })
      .png()
      .toBuffer();
    const azul = await sharp({
      create: { width: 100, height: 100, channels: 3, background: { r: 15, g: 15, b: 240 } },
    })
      .png()
      .toBuffer();
    const jpgBicolor = await sharp({
      create: { width: 200, height: 100, channels: 3, background: { r: 0, g: 0, b: 0 } },
    })
      .composite([
        { input: roja, left: 0, top: 0 },
        { input: azul, left: 100, top: 0 },
      ])
      .jpeg({ quality: 95 })
      .toBuffer();

    // Un supervisor que no creó el curso recibe 404.
    await api
      .post(rutaSup)
      .set('Cookie', 'apollo_access=sup-ajeno-a')
      .attach('imagen', jpgBicolor, { filename: 'casco.jpg', contentType: 'image/jpeg' })
      .expect(404);

    // Un trabajador recibe 403.
    await api
      .post(rutaSup)
      .set('Cookie', 'apollo_access=trabajador-a')
      .attach('imagen', jpgBicolor, { filename: 'casco.jpg', contentType: 'image/jpeg' })
      .expect(403);

    // Coordenadas de recorte fuera de rango responden 400 en español.
    const resRecorteInvalido = await api
      .post(rutaSup)
      .set('Cookie', 'apollo_access=sup-creador-a')
      .field('x', '0.8')
      .field('y', '0')
      .field('ancho', '0.5')
      .field('alto', '1')
      .attach('imagen', jpgBicolor, { filename: 'casco.jpg', contentType: 'image/jpeg' })
      .expect(400);
    expect(resRecorteInvalido.body.message).toBe('El área de recorte no es válida.');

    // El supervisor creador sube el JPG con recorte manual de la mitad derecha (azul).
    const subida = await api
      .post(rutaSup)
      .set('Cookie', 'apollo_access=sup-creador-a')
      .field('x', '0.5')
      .field('y', '0')
      .field('ancho', '0.5')
      .field('alto', '1')
      .attach('imagen', jpgBicolor, { filename: 'casco.jpg', contentType: 'image/jpeg' })
      .expect(201);

    const descarga = await api
      .get(subida.body.imagen.url as string)
      .set('Cookie', 'apollo_access=sup-creador-a')
      .expect(200);
    const { channels } = await sharp(descarga.body as Buffer).stats();
    expect(channels[2].mean).toBeGreaterThan(200);
    expect(channels[0].mean).toBeLessThan(40);
  });

  it('HU-34: marca un espacio como solo texto (deja de estar pendiente) y lo revierte al subir una imagen', async () => {
    const api = request(app!.getHttpServer());
    const rutaSoloTexto = `/api/capacitaciones/${cursoSupervisorId}/imagenes-juegos/${capsulaSupervisorId}/${espacioId}/solo-texto`;
    const rutaListaSup = `/api/capacitaciones/${cursoSupervisorId}/imagenes-juegos`;
    const rutaSubidaSup = `/api/capacitaciones/${cursoSupervisorId}/imagenes-juegos/${capsulaSupervisorId}/${espacioId}`;

    // Supervisor ajeno recibe 404 y trabajador recibe 403.
    await api.post(rutaSoloTexto).set('Cookie', 'apollo_access=sup-ajeno-a').expect(404);
    await api.post(rutaSoloTexto).set('Cookie', 'apollo_access=trabajador-a').expect(403);

    // Supervisor creador marca el espacio como "Solo texto".
    const marcado = await api
      .post(rutaSoloTexto)
      .set('Cookie', 'apollo_access=sup-creador-a')
      .expect(201);
    expect(marcado.body).toEqual({
      espacioId,
      juegoId: capsulaSupervisorId,
      completada: true,
      soloTexto: true,
    });

    // El listado refleja completada: true y soloTexto: true (sin imagenUrl).
    const listaSoloTexto = await api
      .get(rutaListaSup)
      .set('Cookie', 'apollo_access=sup-creador-a')
      .expect(200);
    expect(listaSoloTexto.body.imagenes).toEqual([
      {
        id: espacioId,
        descripcion: 'Casco de seguridad dieléctrico',
        juegoId: capsulaSupervisorId,
        juegoTitulo: 'Verifica el casco',
        completada: true,
        soloTexto: true,
      },
    ]);

    // Subir una imagen después revierte "Solo texto" y asigna la nueva imagen WebP.
    const webp = await sharp({
      create: { width: 400, height: 300, channels: 3, background: { r: 20, g: 160, b: 90 } },
    })
      .webp()
      .toBuffer();
    const subida = await api
      .post(rutaSubidaSup)
      .set('Cookie', 'apollo_access=sup-creador-a')
      .attach('imagen', webp, { filename: 'casco.webp', contentType: 'image/webp' })
      .expect(201);

    const listaConFoto = await api
      .get(rutaListaSup)
      .set('Cookie', 'apollo_access=sup-creador-a')
      .expect(200);
    expect(listaConFoto.body.imagenes).toEqual([
      {
        id: espacioId,
        descripcion: 'Casco de seguridad dieléctrico',
        juegoId: capsulaSupervisorId,
        juegoTitulo: 'Verifica el casco',
        completada: true,
        imagenUrl: subida.body.imagen.url,
      },
    ]);
  });

  it('DEF-203, DEF-205, DEF-207 y DEF-208: expone la foto en vista previa, conserva al guardar borrador, deduplica por sha256 y preserva tildes/eñe', async () => {
    const api = request(app!.getHttpServer());
    const rutaSubida = `/api/capacitaciones/${cursoId}/imagenes-juegos/${capsulaId}/${espacioId}`;
    const rutaPrevia = `/api/capacitaciones/${cursoId}/capsulas/${capsulaId}/juego/vista-previa`;
    const rutaGuardar = `/api/capacitaciones/${cursoId}/capsulas/${capsulaId}/juego/borrador`;

    const pngUnico = await sharp({
      create: { width: 320, height: 240, channels: 3, background: { r: 77, g: 133, b: 199 } },
    })
      .png()
      .toBuffer();

    // DEF-208: nombre con tildes y eñe.
    const primera = await api
      .post(rutaSubida)
      .set('Cookie', 'apollo_access=admin-a')
      .attach('imagen', pngUnico, {
        filename: 'señalización eléctrica.png',
        contentType: 'image/png',
      })
      .expect(201);
    expect(primera.body.imagen.nombreOriginal).toBe('señalización eléctrica.png');

    // DEF-207: subir exactamente la misma imagen reutiliza el mismo registro en el banco.
    const segunda = await api
      .post(rutaSubida)
      .set('Cookie', 'apollo_access=admin-a')
      .attach('imagen', pngUnico, { filename: 'duplicada.png', contentType: 'image/png' })
      .expect(201);
    expect(segunda.body.imagen.id).toBe(primera.body.imagen.id);

    // DEF-203: la vista previa incluye assets y espaciosImagen en el payload público.
    const previa = await api.get(rutaPrevia).set('Cookie', 'apollo_access=admin-a').expect(200);
    expect(previa.body.payload.assets).toEqual({ [espacioId]: primera.body.imagen.url });
    expect(previa.body.payload.espaciosImagen).toEqual([
      { id: espacioId, descripcion: 'Tablero eléctrico principal con candado rojo' },
    ]);

    // DEF-205: guardar el borrador desde el editor sin assets conserva la foto asignada.
    await api
      .put(rutaGuardar)
      .set('Cookie', 'apollo_access=admin-a')
      .send({
        templateId: 'drag_drop_blocks',
        version: '1.0',
        config: { pointsPerHit: 2, passingScore: 4, requireCompletion: true },
        data: {
          steps: [
            { id: 'a', texto: 'Cortar', explanation: 'Evita descargas.' },
            { id: 'b', texto: 'Bloquear', explanation: 'Evita reconexiones.' },
            { id: 'c', texto: 'Verificar', explanation: 'Confirma energía cero.' },
          ],
        },
      })
      .expect(200);

    const despuesGuardar = await api
      .get(`/api/capacitaciones/${cursoId}/imagenes-juegos`)
      .set('Cookie', 'apollo_access=admin-a')
      .expect(200);
    expect(despuesGuardar.body.imagenes).toEqual([
      expect.objectContaining({
        id: espacioId,
        completada: true,
        imagenUrl: primera.body.imagen.url,
      }),
    ]);
  });

  it('HU-32: sugiere las 6 imágenes más parecidas por etiquetas exclusivas de la empresa y permite asignar del banco', async () => {
    const api = request(app!.getHttpServer());
    const crearWebp = (r: number, g: number, b: number) =>
      sharp({ create: { width: 120, height: 90, channels: 3, background: { r, g, b } } })
        .webp()
        .toBuffer();

    const imagenEmpresaB = randomUUID();
    const imagenTopA = randomUUID();
    const imagenMediaA = randomUUID();
    const imagenNivelA = randomUUID();

    // Poblar 7 imágenes adicionales en Empresa A + 1 imagen exacta en Empresa B (no debe filtrarse).
    const registrosA = [
      {
        id: imagenTopA,
        nombreOriginal: 'candado-tablero.webp',
        descripcion: 'Candado de bloqueo en tablero eléctrico',
        etiquetas: ['candado', 'bloqueo', 'tablero', 'electrico'],
        color: [11, 22, 33] as const,
      },
      {
        id: imagenMediaA,
        nombreOriginal: 'tablero-general.webp',
        descripcion: 'Tablero industrial cerrado',
        etiquetas: ['tablero', 'industrial', 'cerrado'],
        color: [44, 55, 66] as const,
      },
      {
        id: imagenNivelA,
        nombreOriginal: 'nivel-burbuja.webp',
        descripcion: 'Nivel de burbuja sobre una viga',
        etiquetas: ['nivel', 'láser', 'pantalla'],
        color: [70, 80, 90] as const,
      },
      ...Array.from({ length: 5 }, (_, i) => ({
        id: randomUUID(),
        nombreOriginal: `otra-${i}.webp`,
        descripcion: `Elemento genérico ${i}`,
        etiquetas: [`generico${i}`, 'almacen'],
        color: [100 + i * 10, 50, 20] as const,
      })),
    ];

    await db!.withTenantContext(empresaA, false, async () => {
      for (const reg of registrosA) {
        const buf = await crearWebp(reg.color[0], reg.color[1], reg.color[2]);
        await db!.imagenBanco.create({
          data: {
            id: reg.id,
            empresaId: empresaA,
            subidoPorId: adminA,
            nombreOriginal: reg.nombreOriginal,
            descripcion: reg.descripcion,
            etiquetas: reg.etiquetas,
            formato: 'webp',
            ancho: 120,
            alto: 90,
            bytes: buf.length,
            sha256: `${reg.id.replace(/-/g, '')}${reg.id.replace(/-/g, '')}`,
            contenido: Uint8Array.from(buf),
          },
        });
      }
    });

    await db!.withTenantContext(empresaB, false, async () => {
      const bufB = await crearWebp(250, 200, 10);
      await db!.imagenBanco.create({
        data: {
          id: imagenEmpresaB,
          empresaId: empresaB,
          subidoPorId: adminB,
          nombreOriginal: 'candado-tablero-b.webp',
          descripcion: 'Candado de bloqueo en tablero eléctrico empresa B',
          etiquetas: ['candado', 'bloqueo', 'tablero', 'electrico'],
          formato: 'webp',
          ancho: 120,
          alto: 90,
          bytes: bufB.length,
          sha256: `${imagenEmpresaB.replace(/-/g, '')}${imagenEmpresaB.replace(/-/g, '')}`,
          contenido: Uint8Array.from(bufB),
        },
      });
    });

    // 1. Buscar sugerencias por etiquetas devuelve exactamente 6 y excluye Empresa B.
    const sugerencias = await api
      .get('/api/imagenes-banco?q=candado%20bloqueo%20tablero%20electrico')
      .set('Cookie', 'apollo_access=admin-a')
      .expect(200);
    expect(sugerencias.body).toHaveLength(6);
    expect(sugerencias.body[0].id).toBe(imagenTopA);
    expect(sugerencias.body.some((img: { id: string }) => img.id === imagenEmpresaB)).toBe(false);

    const sugerenciasNivel = await api
      .get('/api/imagenes-banco?q=nivel')
      .set('Cookie', 'apollo_access=admin-a')
      .expect(200);
    expect(sugerenciasNivel.body[0].id).toBe(imagenNivelA);
    expect(sugerenciasNivel.body[0].coincidencia).toBe(true);

    for (const consulta of ['nivel láser', 'la pantalla']) {
      const porFrase = await api
        .get(`/api/imagenes-banco?q=${encodeURIComponent(consulta)}`)
        .set('Cookie', 'apollo_access=admin-a')
        .expect(200);
      expect(porFrase.body[0].id).toBe(imagenNivelA);
      expect(porFrase.body[0].coincidencia).toBe(true);
    }

    // 2. Asignar imagen de Empresa A al espacio funciona sin duplicar en el banco.
    const rutaAsignarBanco = `/api/capacitaciones/${cursoId}/imagenes-juegos/${capsulaId}/${espacioId}/banco`;
    const asignada = await api
      .post(rutaAsignarBanco)
      .set('Cookie', 'apollo_access=admin-a')
      .send({ imagenId: imagenTopA })
      .expect(201);
    expect(asignada.body).toMatchObject({
      espacioId,
      juegoId: capsulaId,
      completada: true,
      imagen: {
        id: imagenTopA,
        url: `/api/imagenes-banco/${imagenTopA}`,
        etiquetas: ['candado', 'bloqueo', 'tablero', 'electrico'],
      },
    });

    // 3. Intentar asignar una imagen del banco de Empresa B responde 404 (aislamiento).
    await api
      .post(rutaAsignarBanco)
      .set('Cookie', 'apollo_access=admin-a')
      .send({ imagenId: imagenEmpresaB })
      .expect(404);
  });

  it('DEF-217 y DEF-218: conserva la foto nueva al guardar editor viejo y deduplica subidas simultáneas en dos cursos', async () => {
    const api = request(app!.getHttpServer());
    const rutaSubidaCurso1 = `/api/capacitaciones/${cursoId}/imagenes-juegos/${capsulaId}/${espacioId}`;
    const rutaSubidaCurso2 = `/api/capacitaciones/${cursoSupervisorId}/imagenes-juegos/${capsulaSupervisorId}/${espacioId}`;
    const rutaGuardarCurso1 = `/api/capacitaciones/${cursoId}/capsulas/${capsulaId}/juego/borrador`;

    // DEF-218: subir exactamente la misma foto en paralelo a dos cursos distintos.
    const pngSimultaneo = await sharp({
      create: { width: 240, height: 180, channels: 3, background: { r: 123, g: 45, b: 210 } },
    })
      .png()
      .toBuffer();

    const [res1, res2] = await Promise.all([
      api
        .post(rutaSubidaCurso1)
        .set('Cookie', 'apollo_access=admin-a')
        .attach('imagen', pngSimultaneo, { filename: 'concurrente.png', contentType: 'image/png' }),
      api
        .post(rutaSubidaCurso2)
        .set('Cookie', 'apollo_access=admin-a')
        .attach('imagen', pngSimultaneo, { filename: 'concurrente.png', contentType: 'image/png' }),
    ]);

    expect(res1.status).toBe(201);
    expect(res2.status).toBe(201);
    expect(res1.body.imagen.id).toBe(res2.body.imagen.id);

    // DEF-217: guardar desde un editor viejo que todavía tiene la URL anterior conserva la foto nueva.
    await api
      .put(rutaGuardarCurso1)
      .set('Cookie', 'apollo_access=admin-a')
      .send({
        templateId: 'drag_drop_blocks',
        version: '1.0',
        config: { pointsPerHit: 2, passingScore: 4, requireCompletion: true },
        espaciosImagen: [
          { id: espacioId, descripcion: 'Tablero eléctrico principal con candado rojo' },
        ],
        assets: { [espacioId]: '/api/imagenes-banco/00000000-0000-4000-8000-000000000000' },
        data: {
          steps: [
            { id: 'a', texto: 'Cortar', explanation: 'Evita descargas.' },
            { id: 'b', texto: 'Bloquear', explanation: 'Evita reconexiones.' },
            { id: 'c', texto: 'Verificar', explanation: 'Confirma energía cero.' },
          ],
        },
      })
      .expect(200);

    const lista = await api
      .get(`/api/capacitaciones/${cursoId}/imagenes-juegos`)
      .set('Cookie', 'apollo_access=admin-a')
      .expect(200);
    expect(lista.body.imagenes).toEqual([
      expect.objectContaining({
        id: espacioId,
        completada: true,
        imagenUrl: res1.body.imagen.url,
      }),
    ]);
  });

  it('DEF-222, DEF-223, DEF-224 y DEF-226: prioriza palabras específicas (IDF), marca coincidencia=false sin resultados, acepta consultas largas y limpia etiquetas conservando tildes', async () => {
    const api = request(app!.getHttpServer());
    const rutaSubida = `/api/capacitaciones/${cursoId}/imagenes-juegos/${capsulaId}/${espacioId}`;

    // DEF-226: subir una foto con nombre de cámara genera etiquetas con tildes y sin códigos de cámara.
    const pngCamara = await sharp({
      create: { width: 200, height: 150, channels: 3, background: { r: 19, g: 140, b: 175 } },
    })
      .png()
      .toBuffer();

    const subidaCamara = await api
      .post(rutaSubida)
      .set('Cookie', 'apollo_access=admin-a')
      .attach('imagen', pngCamara, {
        filename: 'PXL_20261224_DSC0099_Screenshot_IMG20261224.png',
        contentType: 'image/png',
      })
      .expect(201);

    const etiquetasSubida: string[] = subidaCamara.body.imagen.etiquetas;
    expect(etiquetasSubida).toContain('eléctrico');
    expect(etiquetasSubida).not.toContain('pxl');
    expect(etiquetasSubida).not.toContain('dsc');
    expect(etiquetasSubida).not.toContain('screenshot');
    expect(etiquetasSubida).not.toContain('img20261224');

    // DEF-222 y DEF-224: poblar 1 extintor antiguo y 7 fotos más nuevas de "Trabajador usando ..."
    const crearWebp = (r: number, g: number, b: number) =>
      sharp({ create: { width: 100, height: 75, channels: 3, background: { r, g, b } } })
        .webp()
        .toBuffer();

    const extintorId = randomUUID();
    const baseMs = Date.now() + 60_000;
    await db!.withTenantContext(empresaA, false, async () => {
      const bufExt = await crearWebp(205, 30, 30);
      await db!.imagenBanco.create({
        data: {
          id: extintorId,
          empresaId: empresaA,
          subidoPorId: adminA,
          nombreOriginal: 'extintor.webp',
          descripcion: 'Extintor de polvo químico seco',
          etiquetas: ['extintor', 'polvo', 'químico', 'seco'],
          formato: 'webp',
          ancho: 100,
          alto: 75,
          bytes: bufExt.length,
          sha256: `${extintorId.replace(/-/g, '')}${extintorId.replace(/-/g, '')}`,
          contenido: Uint8Array.from(bufExt),
          creadoEn: new Date(baseMs),
        },
      });
      for (let i = 0; i < 7; i += 1) {
        const idTrab = randomUUID();
        const buf = await crearWebp(30 + i * 15, 80, 140);
        await db!.imagenBanco.create({
          data: {
            id: idTrab,
            empresaId: empresaA,
            subidoPorId: adminA,
            nombreOriginal: `trabajador-${i}.webp`,
            descripcion: `Trabajador usando herramienta ${i} en taller`,
            etiquetas: ['trabajador', `herramienta${i}`, 'taller'],
            formato: 'webp',
            ancho: 100,
            alto: 75,
            bytes: buf.length,
            sha256: `${idTrab.replace(/-/g, '')}${idTrab.replace(/-/g, '')}`,
            contenido: Uint8Array.from(buf),
            creadoEn: new Date(baseMs + (i + 1) * 1000),
          },
        });
      }
    });

    // DEF-222: "Trabajador usando un extintor" debe devolver el extintor en 1er lugar con coincidencia=true.
    const resExtintor = await api
      .get('/api/imagenes-banco?q=Trabajador%20usando%20un%20extintor')
      .set('Cookie', 'apollo_access=admin-a')
      .expect(200);
    expect(resExtintor.body).toHaveLength(6);
    expect(resExtintor.body[0]).toMatchObject({ id: extintorId, coincidencia: true });

    // DEF-224: descripción larga (> 20 palabras) con "extintor" al final también devuelve el extintor 1°.
    const consultaLarga =
      'Área ventilada con barandas metálicas, piso antideslizante, pasillo libre, iluminación uniforme, cabina amplia, puerta abierta, panel limpio, zona despejada, depósito ordenado, ruta marcada, techo alto, estantería nueva, muro gris, control visual, acceso directo y extintor';
    const resLarga = await api
      .get(`/api/imagenes-banco?q=${encodeURIComponent(consultaLarga)}`)
      .set('Cookie', 'apollo_access=admin-a')
      .expect(200);
    expect(resLarga.body[0]).toMatchObject({ id: extintorId, coincidencia: true });

    // DEF-223: búsqueda sin resultados devuelve coincidencia=false en todos los elementos.
    const resVolcan = await api
      .get('/api/imagenes-banco?q=volc%C3%A1n')
      .set('Cookie', 'apollo_access=admin-a')
      .expect(200);
    expect(resVolcan.body).toHaveLength(6);
    expect(
      resVolcan.body.every((img: { coincidencia?: boolean }) => img.coincidencia === false),
    ).toBe(true);
  });

  it('DEF-243: volver a subir una foto guardada antes de HT-21 no la duplica en el banco y completa su variante móvil', async () => {
    const api = request(app!.getHttpServer());
    const rutaSubidaCurso1 = `/api/capacitaciones/${cursoId}/imagenes-juegos/${capsulaId}/${espacioId}`;
    const rutaSubidaCurso2 = `/api/capacitaciones/${cursoSupervisorId}/imagenes-juegos/${capsulaSupervisorId}/${espacioId}`;

    // Crear un JPEG con textura compleja cuya huella pre-HT-21 (quality: 82) difiere de HT-21 (effort: 6, smartSubsample: true).
    const w = 1200;
    const h = 800;
    const raw = Buffer.alloc(w * h * 3);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const i = (y * w + x) * 3;
        raw[i] = (x * 11 + y * 5) % 256;
        raw[i + 1] = (x * 3 + y * 13) % 256;
        raw[i + 2] = ((x ^ y) * 7) % 256;
      }
    }
    const jpgOriginal = await sharp(raw, { raw: { width: w, height: h, channels: 3 } })
      .jpeg({ quality: 90 })
      .toBuffer();

    const webpPreHt21 = await sharp(jpgOriginal)
      .rotate()
      .resize(IMAGEN_JUEGO_ANCHO, IMAGEN_JUEGO_ALTO, { fit: 'cover', position: 'centre' })
      .webp({ quality: 82 })
      .toBuffer();
    const sha256PreHt21 = createHash('sha256').update(webpPreHt21).digest('hex');

    const idPreHt21 = randomUUID();
    await db!.withTenantContext(empresaA, false, async () => {
      await db!.imagenBanco.create({
        data: {
          id: idPreHt21,
          empresaId: empresaA,
          subidoPorId: adminA,
          nombreOriginal: 'legacy-pre-ht21.jpg',
          descripcion: 'Foto guardada antes de HT-21',
          etiquetas: ['guardada'],
          formato: 'webp',
          ancho: IMAGEN_JUEGO_ANCHO,
          alto: IMAGEN_JUEGO_ALTO,
          bytes: webpPreHt21.length,
          sha256: sha256PreHt21,
          contenido: Uint8Array.from(webpPreHt21),
        },
      });
    });

    const bancoAntes = await api
      .get('/api/imagenes-banco')
      .set('Cookie', 'apollo_access=admin-a')
      .expect(200);
    const totalAntes = (bancoAntes.body as unknown[]).length;

    // Subir la misma foto 2 veces (en dos cursos) debe reutilizar el registro pre-HT-21 sin duplicar.
    const resubida1 = await api
      .post(rutaSubidaCurso1)
      .set('Cookie', 'apollo_access=admin-a')
      .attach('imagen', jpgOriginal, {
        filename: 'legacy-pre-ht21.jpg',
        contentType: 'image/jpeg',
      })
      .expect(201);
    const resubida2 = await api
      .post(rutaSubidaCurso2)
      .set('Cookie', 'apollo_access=admin-a')
      .attach('imagen', jpgOriginal, {
        filename: 'legacy-pre-ht21.jpg',
        contentType: 'image/jpeg',
      })
      .expect(201);

    expect(resubida1.body.imagen.id).toBe(idPreHt21);
    expect(resubida2.body.imagen.id).toBe(idPreHt21);

    const bancoDespues = await api
      .get('/api/imagenes-banco')
      .set('Cookie', 'apollo_access=admin-a')
      .expect(200);
    expect((bancoDespues.body as unknown[]).length).toBe(totalAntes);

    // Además, la variante móvil queda disponible en 480×360.
    const descargaMovil = await api
      .get(`/api/imagenes-banco/${idPreHt21}?tamano=movil`)
      .set('Cookie', 'apollo_access=trabajador-a')
      .expect(200);
    const metaMovil = await sharp(descargaMovil.body as Buffer).metadata();
    expect(metaMovil.format).toBe('webp');
    expect(metaMovil.width).toBe(480);
    expect(metaMovil.height).toBe(360);
  });
});
