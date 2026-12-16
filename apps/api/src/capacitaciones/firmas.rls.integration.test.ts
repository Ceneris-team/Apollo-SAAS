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
      create: { width: 1000, height: 500, background: 'navy', channels: 3 },
    })
      .jpeg()
      .toBuffer();
  });

  afterAll(async () => {
    try {
      for (const { id: empresaId } of empresas) {
        await db.withTenantContext(empresaId, false, async () => {
          await db.firmaCapacitacion.deleteMany({ where: { empresaId } });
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
    await admin.post(rutasFirmas).field('nombre', 'Ana').field('cargo', '').expect(400);
    await admin
      .post(rutasFirmas)
      .field('nombre', 'Ana')
      .field('cargo', '')
      .attach('imagen', Buffer.from('<svg/>'), 'firma.svg')
      .expect(400);
    const demasiadoGrande = await admin
      .post(rutasFirmas)
      .field('nombre', 'Ana')
      .field('cargo', '')
      .attach('imagen', Buffer.alloc(2 * 1024 * 1024 + 1), 'firma.jpg')
      .expect(413);
    expect(demasiadoGrande.body.message).toContain('2 MB');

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
    expect((await admin.get(ruta + '/imagen').expect(200)).body).toEqual(original.body);

    const nueva = await sharp({ create: { width: 70, height: 35, channels: 3, background: 'red' } })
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
    await guardar([]).expect(200);
    await admin.delete(rutaAjena).expect(204);

    const rutaEmpresa = '/api/configuracion-certificado/firmantes';
    await admin.get(rutaEmpresa).expect(200, { maximo: 2, firmantes: [] });
    await admin
      .put(rutaEmpresa)
      .send({
        firmantes: ['Primera persona', 'Segunda persona', 'Tercera persona'].map((nombre) => ({
          nombre,
        })),
      })
      .expect(400);
    await admin.get(rutaEmpresa).expect(200, { maximo: 2, firmantes: [] });
  });
});
