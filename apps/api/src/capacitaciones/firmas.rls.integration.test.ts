import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import request from 'supertest';
import { AuthModule } from '../auth/auth.module';
import { hashPassword } from '../auth/password';
import { ConfiguracionCertificadoController } from '../certificados/configuracion.controller';
import { ConfiguracionCertificadoService } from '../certificados/configuracion.service';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';
import { TenantRlsInterceptor } from '../prisma/tenant-rls.interceptor';
import { crearValidationPipe } from '../validacion';
import { CertificadosConfiguracionController } from './certificados-configuracion.controller';
import { CertificadosConfiguracionService } from './certificados-configuracion.service';

describe('HU-56 · Catálogo y asignación de firmantes por HTTP', () => {
  const urlAnterior = process.env.DATABASE_URL;
  const password = randomUUID();
  const empresas: { id: string; subdominio: string }[] = [];
  const rutasFirmas = '/api/firmas';
  let app: INestApplication | undefined;
  let db: PrismaService;
  let cursoId: string;
  let imagen: Buffer;

  async function ingresar(indice = 0, usuario = 'admin') {
    const agente = request.agent(app!.getHttpServer());
    await agente
      .post('/api/auth/login')
      .send({ subdominio: empresas[indice].subdominio, usuario, password })
      .expect(200);
    return agente;
  }

  function publicarFirma(agente: Awaited<ReturnType<typeof ingresar>>, nombre: string) {
    return agente
      .post(rutasFirmas)
      .field('nombre', nombre)
      .field('cargo', 'Coordinación')
      .attach('imagen', imagen, 'firma.jpg');
  }

  beforeAll(async () => {
    if (!process.env.RLS_TEST_DATABASE_URL) throw new Error('Se requiere RLS_TEST_DATABASE_URL.');
    process.env.DATABASE_URL = process.env.RLS_TEST_DATABASE_URL;
    const modulo = await Test.createTestingModule({
      imports: [PrismaModule, AuthModule],
      controllers: [CertificadosConfiguracionController, ConfiguracionCertificadoController],
      providers: [CertificadosConfiguracionService, ConfiguracionCertificadoService],
    }).compile();
    app = modulo.createNestApplication();
    db = app.get(PrismaService);
    app.setGlobalPrefix('api');
    app.useGlobalPipes(crearValidationPipe());
    app.useGlobalInterceptors(new TenantRlsInterceptor(db));
    await app.init();
    const passwordHash = await hashPassword(password);
    for (const nombre of ['A', 'B']) {
      const id = randomUUID();
      const empresa = await db.withTenantContext(null, true, () =>
        db.empresa.create({
          data: {
            id,
            razonSocial: 'Firmantes demo ' + nombre,
            subdominio: 'firmas-' + id.slice(0, 8),
            ruc: '20' + id.replace(/\D/g, '').padEnd(9, '0').slice(0, 9),
          },
          select: { id: true, subdominio: true },
        }),
      );
      empresas.push(empresa);
      await db.withTenantContext(id, false, async () => {
        const datos = {
          empresaId: id,
          nombres: 'Cuenta',
          apellidos: 'Pruebas',
          passwordHash,
          debeCambiarPassword: false,
        };
        const admin = await db.usuario.create({
          data: { ...datos, usuario: 'admin', rol: 'ADMINISTRADOR_EMPRESA' },
        });
        await db.usuario.create({
          data: { ...datos, usuario: 'trabajador', rol: 'TRABAJADOR' },
        });
        if (nombre === 'A') {
          const curso = await db.capacitacion.create({
            data: {
              empresaId: id,
              creadoPorId: admin.id,
              titulo: 'Curso de prueba HU-56',
              descripcion: 'Prueba de configuración del certificado',
              categoria: 'Pruebas',
              duracionMinutos: 5,
              intentos: 1,
            },
          });
          cursoId = curso.id;
        }
      });
    }
    imagen = await sharp({
      create: { width: 1000, height: 500, background: 'white', channels: 3 },
    })
      .composite([
        {
          input: { create: { width: 400, height: 25, background: 'navy', channels: 3 } },
        },
      ])
      .jpeg()
      .toBuffer();
  });

  afterAll(async () => {
    try {
      for (const { id: empresaId } of empresas) {
        await db.withTenantContext(empresaId, false, async () => {
          await db.firmaCapacitacion.deleteMany({ where: { empresaId } });
          await db.firmanteCertificado.deleteMany({ where: { empresaId } });
          await db.firmaCertificado.deleteMany({ where: { empresaId } });
          await db.capacitacion.deleteMany({ where: { empresaId } });
          await db.sesion.deleteMany({ where: { empresaId } });
          await db.usuario.deleteMany({ where: { empresaId } });
        });
        await db.withTenantContext(null, true, () =>
          db.empresa.delete({ where: { id: empresaId } }),
        );
      }
    } finally {
      await app?.close();
      if (urlAnterior === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = urlAnterior;
    }
  });

  it('valida la imagen, normaliza JPEG a PNG y permite editar texto o imagen por separado', async () => {
    const admin = await ingresar();
    await admin.post(rutasFirmas).field('nombre', 'Ana').field('cargo', 'Gerencia').expect(400);
    await admin
      .post(rutasFirmas)
      .field('nombre', 'Ana')
      .field('cargo', '  ')
      .attach('imagen', imagen, 'firma.jpg')
      .expect(400);
    await admin
      .post(rutasFirmas)
      .field('nombre', 'Ana')
      .field('cargo', 'Gerencia')
      .attach('imagen', Buffer.from('<svg/>'), 'firma.svg')
      .expect(400);
    const demasiadoGrande = await admin
      .post(rutasFirmas)
      .field('nombre', 'Ana')
      .field('cargo', 'Gerencia')
      .attach('imagen', Buffer.alloc(2 * 1024 * 1024 + 1), 'firma.jpg')
      .expect(413);
    expect(demasiadoGrande.body.message).toContain('2 MB');
    const campoExtra = await admin
      .post(rutasFirmas)
      .field('nombre', 'Ana')
      .field('cargo', 'Gerencia')
      .field('rol', 'extra')
      .attach('imagen', imagen, 'firma.jpg')
      .expect(400);
    expect(campoExtra.body.message).toBe('Se enviaron demasiados campos en la solicitud.');
    expect((await admin.get(rutasFirmas).expect(200)).body).toHaveLength(0);

    const { body: firma } = await publicarFirma(admin, '  Ana Pérez  ').expect(201);
    const ruta = rutasFirmas + '/' + firma.id;
    const original = await admin
      .get(ruta + '/imagen')
      .expect('Content-Type', 'image/png')
      .expect('Cache-Control', 'private, no-store')
      .expect(200);
    expect(await sharp(original.body).metadata()).toMatchObject({
      format: 'png',
      width: 360,
      height: 180,
    });
    await admin.patch(ruta).field('cargo', 'Gerencia').expect(200);
    await admin.patch(ruta).field('cargo', '  ').expect(400);
    expect((await admin.get(ruta + '/imagen').expect(200)).body).toEqual(original.body);

    const nueva = await sharp({
      create: { width: 70, height: 35, channels: 4, background: '#00000000' },
    })
      .composite([
        {
          input: { create: { width: 40, height: 4, channels: 4, background: 'red' } },
        },
      ])
      .png()
      .toBuffer();
    await admin.patch(ruta).attach('imagen', nueva, 'nueva.png').expect(200);
    expect(
      await sharp((await admin.get(ruta + '/imagen').expect(200)).body).metadata(),
    ).toMatchObject({ width: 70, height: 35 });
    const { body: catalogo } = await admin.get(rutasFirmas).expect(200);
    expect(catalogo).toContainEqual({
      id: firma.id,
      nombre: 'Ana Pérez',
      cargo: 'Gerencia',
      cursos: 0,
    });
    await admin.patch(ruta).send({}).expect(400);
    await admin.delete(ruta).expect(204);
    await admin.get(ruta + '/imagen').expect(404);
  });

  it('rechaza imágenes sin un trazo visible al crear y al reemplazar una firma', async () => {
    const admin = await ingresar();
    const { body: firma } = await publicarFirma(admin, 'Ana Pérez').expect(201);
    const ruta = rutasFirmas + '/' + firma.id;
    const original = await admin.get(ruta + '/imagen').expect(200);

    for (const background of ['white', '#10203000', '#10203004', 'navy']) {
      const vacia = await sharp({ create: { width: 80, height: 40, channels: 4, background } })
        .png()
        .toBuffer();
      const alta = await admin
        .post(rutasFirmas)
        .field('nombre', 'Firma vacía')
        .field('cargo', 'Gerencia')
        .attach('imagen', vacia, 'vacia.png')
        .expect(400);
      expect(alta.body.message).toBe('La imagen debe tener un trazo de firma visible.');
      const reemplazo = await admin.patch(ruta).attach('imagen', vacia, 'vacia.png').expect(400);
      expect(reemplazo.body.message).toBe(alta.body.message);
    }

    const { body: catalogo } = await admin.get(rutasFirmas).expect(200);
    expect(catalogo.map(({ id }: { id: string }) => id)).toEqual([firma.id]);
    expect((await admin.get(ruta + '/imagen').expect(200)).body).toEqual(original.body);
    await admin.delete(ruta).expect(204);
  });

  it('rechaza un carácter nulo en el nombre o el cargo sin modificar el catálogo', async () => {
    const admin = await ingresar();
    const alta = await publicarFirma(admin, 'Ana\u0000 Pérez').expect(400);
    expect(alta.body.message).toBe('El nombre del firmante contiene caracteres de control.');
    expect((await admin.get(rutasFirmas).expect(200)).body).toHaveLength(0);

    const { body: firma } = await publicarFirma(admin, 'Ana Pérez').expect(201);
    const ruta = rutasFirmas + '/' + firma.id;
    for (const campo of ['nombre', 'cargo'] as const) {
      const edicion = await admin.patch(ruta).field(campo, 'Texto\u0000 inválido').expect(400);
      expect(edicion.body.message).toBe(`El ${campo} del firmante contiene caracteres de control.`);
    }
    expect((await admin.get(rutasFirmas).expect(200)).body).toContainEqual({
      id: firma.id,
      nombre: 'Ana Pérez',
      cargo: 'Coordinación',
      cursos: 0,
    });
    await admin.delete(ruta).expect(204);
  });

  it('aísla los catálogos y limita la asignación a dos firmas sin limitar el catálogo', async () => {
    const admin = await ingresar();
    const otro = await ingresar(1);
    const trabajador = await ingresar(0, 'trabajador');
    await request(app!.getHttpServer()).get(rutasFirmas).expect(401);
    await trabajador.get(rutasFirmas).expect(403);
    await otro.get(rutasFirmas).query({ empresaId: empresas[0].id }).expect(403);
    const ids: string[] = [];
    for (const nombre of ['Primer firmante', 'Segunda firmante', 'Tercer firmante']) {
      ids.push((await publicarFirma(admin, nombre).expect(201)).body.id);
    }
    expect((await admin.get(rutasFirmas).expect(200)).body).toHaveLength(3);
    const rutaAjena = rutasFirmas + '/' + ids[0];
    await otro.get(rutaAjena + '/imagen').expect(404);
    await otro.patch(rutaAjena).field('cargo', 'Otro cargo').expect(404);
    await otro.delete(rutaAjena).expect(404);
    const externa = (await publicarFirma(otro, 'Firma de otra empresa').expect(201)).body.id;

    const rutaCurso = '/api/capacitaciones/' + cursoId + '/configuracion-certificado';
    const guardar = (firmaIds: string[]) =>
      admin.put(rutaCurso).send({ firmaIds, fechaLimite: null });
    const orden = [ids[1], ids[0]];
    await guardar(orden).expect(200, { firmaIds: orden, fechaLimite: null });
    await guardar(ids).expect(400);
    await guardar([ids[0], ids[0]]).expect(400);
    await guardar([externa]).expect(400);
    await admin.get(rutaCurso).expect(200, { firmaIds: orden, fechaLimite: null });
    await admin.delete(rutaAjena).expect(409);
    const rutaEmpresa = '/api/configuracion-certificado/firmantes';
    const guardarEmpresa = (firmaIds: string[]) => admin.put(rutaEmpresa).send({ firmaIds });
    await admin.get(rutaEmpresa).expect(200, { maximo: 2, firmaIds: [] });
    await guardarEmpresa(ids).expect(400);
    await guardarEmpresa([externa]).expect(400);
    await guardarEmpresa([ids[0], ids[0]]).expect(400);
    await guardarEmpresa(orden).expect(200, { maximo: 2, firmaIds: orden });
    expect((await admin.get(rutasFirmas).expect(200)).body).toHaveLength(3);
    await guardar([]).expect(200);
    await admin.delete(rutaAjena).expect(409);
    await guardarEmpresa([]).expect(200);
    await admin.delete(rutaAjena).expect(204);
  });

  it('DEF-141: serializa doce guardados simultáneos y mantiene una selección completa', async () => {
    const admin = await ingresar();
    const ids: string[] = [];
    for (const nombre of ['Firmante concurrencia uno', 'Firmante concurrencia dos']) {
      ids.push((await publicarFirma(admin, nombre).expect(201)).body.id as string);
    }
    const ruta = '/api/configuracion-certificado/firmantes';
    const selecciones = [ids, [...ids].reverse()];
    await Promise.all(
      Array.from({ length: 12 }, (_, indice) => {
        const firmaIds = selecciones[indice % 2];
        return admin.put(ruta).send({ firmaIds }).expect(200, { firmaIds, maximo: 2 });
      }),
    );
    const final = await admin.get(ruta).expect(200);
    expect(selecciones).toContainEqual(final.body.firmaIds);
  });

  it('DEF-139: permite completar un firmante histórico antes de asignarlo', async () => {
    const admin = await ingresar();
    const empresaId = empresas[0].id;
    const antigua = await db.withTenantContext(empresaId, false, () =>
      db.firmaCertificado.create({
        data: { empresaId, nombre: 'Firma antigua', cargo: ' ', imagen: null },
      }),
    );
    const ruta = '/api/configuracion-certificado/firmantes';
    await admin
      .put(ruta)
      .send({ firmaIds: [antigua.id] })
      .expect(400);
    await admin
      .patch(rutasFirmas + '/' + antigua.id)
      .field('cargo', 'Dirección')
      .expect(400);
    await admin
      .patch(rutasFirmas + '/' + antigua.id)
      .field('cargo', 'Dirección')
      .attach('imagen', imagen, 'firma.jpg')
      .expect(200);
    await admin
      .put(ruta)
      .send({ firmaIds: [antigua.id] })
      .expect(200);
  });

  it('DEF-198: bloquea una imagen histórica sin trazo en la empresa y el curso hasta reemplazarla', async () => {
    const admin = await ingresar();
    const empresaId = empresas[0].id;
    const blanca = await sharp({
      create: { width: 80, height: 40, channels: 3, background: 'white' },
    })
      .png()
      .toBuffer();
    const { id } = await db.withTenantContext(empresaId, false, () =>
      db.firmaCertificado.create({
        data: {
          empresaId,
          nombre: 'Firma histórica',
          cargo: 'Gerencia',
          imagen: Uint8Array.from(blanca),
        },
      }),
    );
    const empresa = '/api/configuracion-certificado/firmantes';
    const curso = '/api/capacitaciones/' + cursoId + '/configuracion-certificado';
    for (const [ruta, datos] of [
      [empresa, { firmaIds: [id] }],
      [curso, { firmaIds: [id], fechaLimite: null }],
    ] as const) {
      const anterior = await admin.get(ruta).expect(200);
      const { body } = await admin.put(ruta).send(datos).expect(400);
      expect(body.message).toContain('Reemplaza su imagen en Firmas');
      await admin.get(ruta).expect(200, anterior.body);
    }
    await admin
      .patch(rutasFirmas + '/' + id)
      .attach('imagen', imagen, 'firma.jpg')
      .expect(200);
    await admin
      .put(empresa)
      .send({ firmaIds: [id] })
      .expect(200);
    await admin
      .put(curso)
      .send({ firmaIds: [id], fechaLimite: null })
      .expect(200);
  });

  it('DEF-201: traduce los errores de nombre y cargo que exceden el límite multipart', async () => {
    const admin = await ingresar();
    const { body: firma } = await publicarFirma(admin, 'Firma válida DEF-201').expect(201);
    const ruta = rutasFirmas + '/' + firma.id;
    const { body: catalogo } = await admin.get(rutasFirmas).expect(200);
    const { body: imagenOriginal } = await admin.get(ruta + '/imagen').expect(200);
    const demasiadoLargo = 'a'.repeat(1024 * 1024 + 1);

    for (const peticion of [() => admin.post(rutasFirmas), () => admin.patch(ruta)]) {
      for (const campo of ['nombre', 'cargo']) {
        const { body } = await peticion()
          .field('nombre', campo === 'nombre' ? demasiadoLargo : 'Otro firmante')
          .field('cargo', campo === 'cargo' ? demasiadoLargo : 'Dirección')
          .attach('imagen', imagen, 'firma.jpg')
          .expect(400);
        expect(body.message).toBe('El contenido de uno de los campos es demasiado largo.');
      }
    }
    expect((await admin.get(rutasFirmas).expect(200)).body).toEqual(catalogo);
    expect((await admin.get(ruta + '/imagen').expect(200)).body).toEqual(imagenOriginal);
  });

  it('DEF-199: rechaza texto invisible al crear o editar y conserva texto legible con tildes', async () => {
    const admin = await ingresar();
    for (const texto of ['\u200b', ' \u2060\u3164 ', '\u2800']) {
      const alta = await publicarFirma(admin, texto).expect(400);
      expect(alta.body.message).toContain('nombre con al menos un carácter visible');
      const cargo = await admin
        .post(rutasFirmas)
        .field('nombre', 'Lucía Ñáñez')
        .field('cargo', texto)
        .attach('imagen', imagen, 'firma.jpg')
        .expect(400);
      expect(cargo.body.message).toContain('cargo con al menos un carácter visible');
    }
    const { body: firma } = await publicarFirma(admin, 'Lucía Ñáñez').expect(201);
    const ruta = rutasFirmas + '/' + firma.id;
    for (const campo of ['nombre', 'cargo']) {
      await admin.patch(ruta).field(campo, '\u200b').expect(400);
    }
    expect((await admin.get(rutasFirmas).expect(200)).body).toContainEqual({
      id: firma.id,
      nombre: 'Lucía Ñáñez',
      cargo: 'Coordinación',
      cursos: 0,
    });
  });
});
