import type { INestApplication } from '@nestjs/common';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import request from 'supertest';
import { AuthModule } from '../auth/auth.module';
import { AlmacenFotosIdentidad } from '../auth/almacen-fotos-identidad';
import { CicloFotosIdentidad } from '../auth/ciclo-fotos-identidad';
import { migrarFotosIdentidad } from '../auth/migrar-fotos-identidad';
import { hashPassword } from '../auth/password';
import { configurarCuerpoHttp } from '../cuerpo-http';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';
import { TenantRlsInterceptor } from '../prisma/tenant-rls.interceptor';
import { UsuariosModule } from '../usuarios/usuarios.module';
import { crearValidationPipe } from '../validacion';
import { VerificacionIdentidadModule } from './verificacion-identidad.module';

describe('HU-61 | Bandeja de verificación por HTTP', () => {
  const anterior = process.env.DATABASE_URL;
  const empresaId = randomUUID();
  const subdominio = 'hu61-' + empresaId.slice(0, 8);
  const sedeId = randomUUID();
  const otraSede = randomUUID();
  const trabajadorId = randomUUID();
  const ruta = '/api/verificaciones-identidad';
  const detalle = ruta + '/' + trabajadorId;
  const consentimiento = '/api/perfil/consentimiento-biometrico';
  const password = randomUUID();
  let app: INestApplication;
  let db: PrismaService;
  let referencia: { version: string; enviadoEn: string };

  async function ingresar(usuario: string) {
    const agente = request.agent(app.getHttpServer());
    await agente.post('/api/auth/login').send({ subdominio, usuario, password }).expect(200);
    return agente;
  }

  async function subirFotos(agente: Awaited<ReturnType<typeof ingresar>>, estado = 201) {
    const foto = await sharp({
      create: { width: 16, height: 12, channels: 3, background: 'green' },
    })
      .png()
      .toBuffer();
    return agente
      .post('/api/perfil/identidad')
      .attach('anverso', foto, 'anverso.png')
      .attach('reverso', foto, 'reverso.png')
      .attach('selfie', foto, 'selfie.png')
      .expect(estado);
  }

  async function enviar(usuario: string) {
    const agente = await ingresar(usuario);
    const { body } = await agente.get(consentimiento).expect(200);
    if (!body.aceptadoEn) {
      await agente.put(consentimiento).send({ acepto: true, version: body.version }).expect(200);
    }
    const respuesta = await subirFotos(agente);
    return { version: body.version, enviadoEn: respuesta.body.envio.enviadoEn };
  }

  beforeAll(async () => {
    if (!process.env.RLS_TEST_DATABASE_URL) throw new Error('Se requiere RLS_TEST_DATABASE_URL.');
    process.env.DATABASE_URL = process.env.RLS_TEST_DATABASE_URL;
    const modulo = await Test.createTestingModule({
      imports: [PrismaModule, AuthModule, VerificacionIdentidadModule, UsuariosModule],
    }).compile();
    app = modulo.createNestApplication({ bodyParser: false });
    configurarCuerpoHttp(app);
    db = app.get(PrismaService);
    app.setGlobalPrefix('api');
    app.useGlobalPipes(crearValidationPipe());
    app.useGlobalInterceptors(new TenantRlsInterceptor(db));
    await app.init();
    const comunes = {
      empresaId,
      passwordHash: await hashPassword(password),
      debeCambiarPassword: false,
      apellidos: 'Pérez',
    };
    await db.withTenantContext(null, true, () =>
      db.empresa.create({
        data: {
          id: empresaId,
          subdominio,
          razonSocial: 'Prueba HU61',
          ruc: '20' + randomUUID().replace(/\D/g, '').padEnd(9, '0').slice(0, 9),
        },
      }),
    );
    await db.withTenantContext(empresaId, false, async () => {
      await db.sede.createMany({
        data: [
          { id: sedeId, empresaId, nombre: 'Centro' },
          { id: otraSede, empresaId, nombre: 'Sur' },
        ],
      });
      await db.usuario.createMany({
        data: [
          { ...comunes, usuario: 'admin', nombres: 'Administrador', rol: 'ADMINISTRADOR_EMPRESA' },
          { ...comunes, usuario: 'supervisor', nombres: 'Supervisor', rol: 'SUPERVISOR', sedeId },
          {
            ...comunes,
            id: trabajadorId,
            usuario: 'ana',
            nombres: 'Ana María',
            rol: 'TRABAJADOR',
            sedeId,
            tipoDocumento: 'DNI',
            numeroDocumento: '01234567',
          },
          {
            ...comunes,
            usuario: 'leo',
            nombres: 'Leonardo',
            rol: 'TRABAJADOR',
            sedeId: otraSede,
            tipoDocumento: 'CE',
            numeroDocumento: '998877665',
          },
        ],
      });
    });
    await enviar('leo');
  });

  beforeEach(async () => {
    // Cada caso parte de un intento pendiente propio, incluso si el anterior ya lo aprobó.
    await db.withTenantContext(empresaId, false, () =>
      db.envioIdentidad.deleteMany({ where: { empresaId, usuarioId: trabajadorId } }),
    );
    referencia = await enviar('ana');
  });

  afterAll(async () => {
    try {
      if (db) {
        await db.withTenantContext(empresaId, false, async () => {
          await db.limpiezaFotoIdentidad.deleteMany({ where: { empresaId } });
          await db.sesion.deleteMany({ where: { empresaId } });
          await db.usuario.deleteMany({ where: { empresaId, rol: 'TRABAJADOR' } });
          await db.usuario.deleteMany({ where: { empresaId } });
          await db.sede.deleteMany({ where: { empresaId } });
        });
        await db.withTenantContext(null, true, () =>
          db.empresa.deleteMany({ where: { id: empresaId } }),
        );
      }
    } finally {
      await app?.close();
      if (anterior === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = anterior;
    }
  });

  it('pagina por empresa y encuentra nombres sin tildes y DNI con cero inicial', async () => {
    const admin = await ingresar('admin');
    const pagina = await admin.get(ruta).query({ tamano: 1 }).expect(200);
    expect(pagina.body).toMatchObject({ total: 2, paginas: 2, pagina: 1 });
    expect(pagina.body.items).toHaveLength(1);
    for (const q of ['perez MARIA', '01234567']) {
      const { body } = await admin.get(ruta).query({ q, estado: 'PENDIENTE' }).expect(200);
      expect(body.total).toBe(1);
      expect(body.items[0]).toMatchObject({
        ...referencia,
        usuarioId: trabajadorId,
        tipoDocumento: 'DNI',
        estado: 'PENDIENTE',
      });
      for (const foto of ['anverso', 'reverso', 'selfie'])
        expect(body.items[0]).not.toHaveProperty(foto);
    }
  });

  it('restringe lista, detalle, imágenes y decisión a la sede del supervisor', async () => {
    const admin = await ingresar('admin');
    const supervisor = await ingresar('supervisor');
    const lista = await supervisor.get(ruta).expect(200);
    expect(lista.body.total).toBe(1);
    const otros = await admin.get(ruta).query({ q: 'Leonardo' }).expect(200);
    const { usuarioId, version, enviadoEn } = otros.body.items[0];
    const otro = ruta + '/' + usuarioId;
    await supervisor.get(otro).query({ version, enviadoEn }).expect(404);
    await supervisor
      .get(otro + '/fotos/selfie/enlace')
      .query({ version, enviadoEn })
      .expect(404);
    await supervisor
      .post(otro + '/decision')
      .send({ version, enviadoEn, estado: 'APROBADA' })
      .expect(404);
    for (const foto of ['anverso', 'reverso', 'selfie']) {
      const enlace = await supervisor
        .get(detalle + '/fotos/' + foto + '/enlace')
        .query(referencia)
        .expect('Cache-Control', 'private, no-store')
        .expect(200);
      await admin.get(enlace.body.url).expect(403);
      await supervisor
        .get(enlace.body.url)
        .expect('Cache-Control', 'private, no-store')
        .expect('Content-Type', 'image/jpeg')
        .expect(200);
    }
    const accesos = await db.withTenantContext(empresaId, false, () =>
      db.accesoFotoIdentidad.findMany({
        where: { empresaId, enviadoEn: new Date(referencia.enviadoEn), usuarioId: trabajadorId },
        orderBy: { foto: 'asc' },
      }),
    );
    const actor = await db.withTenantContext(empresaId, false, () =>
      db.usuario.findFirstOrThrow({ where: { empresaId, usuario: 'supervisor' } }),
    );
    expect(accesos.map(({ foto }) => foto)).toEqual(['anverso', 'reverso', 'selfie']);
    expect(
      accesos.every(
        ({ actorId, version, consultadoEn }) =>
          actorId === actor.id && version === referencia.version && consultadoEn instanceof Date,
      ),
    ).toBe(true);
    await db.withTenantContext(empresaId, false, async () => {
      const where = { id: accesos[0].id };
      const cambio = await db.accesoFotoIdentidad.updateMany({ where, data: { foto: 'selfie' } });
      const borrado = await db.accesoFotoIdentidad.deleteMany({ where });
      expect(cambio.count).toBe(0);
      expect(borrado.count).toBe(0);
    });
    expect(
      await db.withTenantContext(randomUUID(), false, () =>
        db.accesoFotoIdentidad.count({ where: { empresaId } }),
      ),
    ).toBe(0);
  });

  it('valida los filtros, la referencia, el tipo de foto y los campos de la decisión', async () => {
    const admin = await ingresar('admin');
    await request(app.getHttpServer()).get(ruta).expect(401);
    await (await ingresar('ana')).get(ruta).expect(403);
    for (const filtros of [
      { estado: 'OTRA' },
      { pagina: 0 },
      { tamano: 101 },
      { empresaId },
      { q: '!!!' },
    ]) {
      await admin.get(ruta).query(filtros).expect(400);
    }
    await admin.get(detalle).expect(400);
    await admin
      .get(detalle)
      .query({ ...referencia, enviadoEn: '2026-01-01' })
      .expect(400);
    await admin
      .get(detalle + '/fotos/otra/enlace')
      .query(referencia)
      .expect(400);
    for (const datos of [
      { estado: 'RECHAZADA' },
      { estado: 'RECHAZADA', motivoRechazo: '   ' },
      { estado: 'APROBADA', motivoRechazo: 'No corresponde' },
      { estado: 'PENDIENTE' },
      { estado: 'APROBADA', verificadoPorId: trabajadorId },
    ])
      await admin
        .post(detalle + '/decision')
        .send({ ...referencia, ...datos })
        .expect(400);
  });

  it('responde 400 en español al desbordar la página de identidad o usuarios', async () => {
    const admin = await ingresar('admin');
    for (const url of [ruta, '/api/usuarios?nombre=Ana']) {
      const { body } = await admin.get(url).query({ pagina: '99999999999999999999' }).expect(400);
      expect(body.message).toEqual([expect.stringMatching(/^La página no puede superar \d+\.$/)]);
    }
  });

  it('valida motivos invisibles, nulos y excesivos sin cambiar el estado', async () => {
    const admin = await ingresar('admin');
    for (const motivoRechazo of ['\u3164', '\u200B', '\u0000', '…']) {
      const { body } = await admin
        .post(detalle + '/decision')
        .send({ ...referencia, estado: 'RECHAZADA', motivoRechazo })
        .expect(400);
      expect(body.message).toContain('al menos una letra o un número');
    }
    const excesivo = await admin
      .post(detalle + '/decision')
      .send({ ...referencia, estado: 'RECHAZADA', motivoRechazo: 'A'.repeat(2001) })
      .expect(400);
    expect(excesivo.body.message).toContain('2000 caracteres');

    const muyGrande = await admin
      .post(detalle + '/decision')
      .send({ ...referencia, estado: 'RECHAZADA', motivoRechazo: 'A'.repeat(2 * 1024 * 1024) })
      .expect(413);
    expect(muyGrande.body.message).toContain('límite de 2 MB');

    const pendiente = await admin.get(detalle).query(referencia).expect(200);
    expect(pendiente.body).toMatchObject({ estado: 'PENDIENTE', verificacion: null });
  });

  it('DEF-195: en producción sin bucket devuelve un aviso al trabajador sin guardar el envío', async () => {
    const agente = await ingresar('ana');
    const clave = { empresaId, usuarioId: trabajadorId };
    await db.withTenantContext(empresaId, false, () =>
      db.envioIdentidad.deleteMany({ where: clave }),
    );
    const entornoAnterior = process.env;
    const s3 = jest.spyOn(S3Client.prototype, 'send').mockImplementation(async () => {
      throw new Error('No se esperaba una solicitud a S3');
    });
    try {
      process.env = { ...entornoAnterior, NODE_ENV: 'production' };
      delete process.env.S3_IDENTIDAD_BUCKET;
      const { body } = await subirFotos(agente, 503);
      expect(body.message).toBe('El almacenamiento de identidad no está disponible.');
      await db.withTenantContext(empresaId, false, async () => {
        expect(await db.envioIdentidad.count({ where: clave })).toBe(0);
        expect(await db.limpiezaFotoIdentidad.count({ where: clave })).toBe(0);
      });
      expect(s3).not.toHaveBeenCalled();
    } finally {
      process.env = entornoAnterior;
      s3.mockRestore();
    }
  });

  it('guarda fotos cifradas por intento en S3 y audita solo la apertura autorizada', async () => {
    const bucketAnterior = process.env.S3_IDENTIDAD_BUCKET;
    process.env.S3_IDENTIDAD_BUCKET = 'identidad-privada-pruebas';
    const objetos = new Map<string, Uint8Array>();
    let fallaCarga = false;
    let fallaBorrado = false;
    let copiaCifrada = true;
    const s3 = jest.spyOn(S3Client.prototype, 'send').mockImplementation((async (
      comando: unknown,
    ) => {
      if (comando instanceof PutObjectCommand) {
        if (fallaCarga && comando.input.Key?.endsWith('/reverso.jpg')) {
          throw new Error('S3 no está disponible');
        }
        expect(comando.input).toMatchObject({
          Bucket: 'identidad-privada-pruebas',
          ServerSideEncryption: 'AES256',
          CacheControl: 'private, no-store',
        });
        objetos.set(comando.input.Key!, comando.input.Body as Uint8Array);
        return {};
      }
      if (comando instanceof GetObjectCommand) {
        const foto = objetos.get(comando.input.Key!);
        if (!foto) throw new Error('No se encontró la clave de prueba');
        return {
          Body: { transformToByteArray: async () => foto },
          ServerSideEncryption: copiaCifrada ? 'AES256' : undefined,
        };
      }
      if (comando instanceof DeleteObjectCommand) {
        if (fallaBorrado) throw new Error('S3 no puede borrar por el momento');
        objetos.delete(comando.input.Key!);
        return {};
      }
      throw new Error('Comando de S3 inesperado');
    }) as S3Client['send']);
    try {
      const admin = await ingresar('admin');
      const rechazar = (envio: typeof referencia) =>
        admin
          .post(detalle + '/decision')
          .send({ ...envio, estado: 'RECHAZADA', motivoRechazo: 'Foto de prueba.' })
          .expect(201);
      const tenant = <T>(accion: () => Promise<T>) =>
        db.withTenantContext(empresaId, false, accion);
      const ciclo = app.get(CicloFotosIdentidad);
      const almacen = app.get(AlmacenFotosIdentidad);
      const original = await tenant(() =>
        db.envioIdentidad.findFirstOrThrow({ where: { usuarioId: trabajadorId } }),
      );
      const fotos = {
        anverso: original.anverso!,
        reverso: original.reverso!,
        selfie: original.selfie!,
      };
      const { objetoId: _objetoId, ...legado } = original;
      expect(_objetoId).toBeNull();
      copiaCifrada = false;
      await expect(migrarFotosIdentidad(db, almacen, empresaId)).rejects.toThrow('copia cifrada');
      expect(
        await tenant(() =>
          db.envioIdentidad.findFirstOrThrow({ where: { usuarioId: trabajadorId } }),
        ),
      ).toEqual(original);
      expect(objetos.size).toBe(0);
      copiaCifrada = true;
      expect(await migrarFotosIdentidad(db, almacen, empresaId)).toBe(2);
      expect(await migrarFotosIdentidad(db, almacen, empresaId)).toBe(0);
      expect(
        await tenant(() =>
          db.envioIdentidad.findFirstOrThrow({ where: { usuarioId: trabajadorId } }),
        ),
      ).toEqual({
        ...legado,
        objetoId: expect.any(String),
        anverso: null,
        reverso: null,
        selfie: null,
      });
      // La otra sede también migró. Aísla las aserciones de objetos al trabajador en prueba.
      for (const clave of objetos.keys())
        if (!clave.includes('/' + trabajadorId + '/')) objetos.delete(clave);
      for (let intento = 0; intento < 2; intento++) {
        await expect(
          tenant(() =>
            ciclo.guardar(
              { empresaId, usuarioId: trabajadorId },
              fotos,
              null,
              async (tx, datos) => {
                await tx.envioIdentidad.updateMany({
                  where: { usuarioId: trabajadorId },
                  data: datos,
                });
                throw new Error('Escritura revertida');
              },
            ),
          ),
        ).rejects.toThrow('Escritura revertida');
        expect(objetos.size).toBe(3);
      }
      await rechazar(referencia);
      const vigente = await enviar('ana');
      const fila = await db.withTenantContext(empresaId, false, () =>
        db.envioIdentidad.findFirstOrThrow({ where: { empresaId, usuarioId: trabajadorId } }),
      );
      expect(fila).toMatchObject({
        objetoId: expect.any(String),
        anverso: null,
        reverso: null,
        selfie: null,
      });
      const prefijo = `empresas/${empresaId}/identidad/${trabajadorId}/${fila.objetoId}/`;
      expect([...objetos.keys()]).toEqual(
        ['anverso', 'reverso', 'selfie'].map((campo) => prefijo + campo + '.jpg'),
      );

      const rutaFoto = detalle + '/fotos/selfie';
      const enlace = await admin
        .get(rutaFoto + '/enlace')
        .query(vigente)
        .expect(200);
      const contar = () =>
        db.withTenantContext(empresaId, false, () =>
          db.accesoFotoIdentidad.count({
            where: { usuarioId: trabajadorId, enviadoEn: fila.enviadoEn },
          }),
        );
      expect(await contar()).toBe(0);
      await admin.get(rutaFoto).query(vigente).expect(400);
      await (await ingresar('supervisor')).get(enlace.body.url).expect(403);
      await admin.get(enlace.body.url).expect('Content-Type', 'image/jpeg').expect(200);
      expect(await contar()).toBe(1);

      await rechazar(vigente);
      fallaCarga = true;
      await expect(enviar('ana')).rejects.toThrow(/503/);
      expect([...objetos.keys()].every((clave) => clave.startsWith(prefijo))).toBe(true);
      expect(objetos.size).toBe(3);
      fallaCarga = false;
      fallaBorrado = true;
      await enviar('ana');
      await admin.get(enlace.body.url).expect(404);
      expect(objetos.size).toBe(6);
      expect(
        await tenant(() => db.limpiezaFotoIdentidad.count({ where: { objetoId: fila.objetoId! } })),
      ).toBe(1);
      fallaBorrado = false;
      await tenant(() =>
        db.limpiezaFotoIdentidad.updateMany({
          where: { objetoId: fila.objetoId! },
          data: { disponibleEn: new Date(0) },
        }),
      );
      await ciclo.reintentar();
      expect(
        await tenant(() => db.limpiezaFotoIdentidad.count({ where: { objetoId: fila.objetoId! } })),
      ).toBe(0);
      expect([...objetos.keys()].every((clave) => !clave.startsWith(prefijo))).toBe(true);
      expect(objetos.size).toBe(3);
      expect(await contar()).toBe(1);
    } finally {
      s3.mockRestore();
      if (bucketAnterior === undefined) delete process.env.S3_IDENTIDAD_BUCKET;
      else process.env.S3_IDENTIDAD_BUCKET = bucketAnterior;
    }
  });

  it('muestra el rechazo en HU-60 y permite aprobar únicamente las fotos del envío vigente', async () => {
    const admin = await ingresar('admin');
    const supervisor = await ingresar('supervisor');
    const motivoRechazo = 'El anverso está borroso.\n' + 'A'.repeat(1975);
    expect(motivoRechazo.length).toBe(2000);
    const enlace = await admin
      .get(detalle + '/fotos/selfie/enlace')
      .query(referencia)
      .expect(200);
    await supervisor
      .post(detalle + '/decision')
      .send({
        ...referencia,
        estado: 'RECHAZADA',
        motivoRechazo: '  \u3164' + motivoRechazo.replace('\n', '\u0000\u200B\r\n') + '  ',
      })
      .expect(201);
    const perfil = await (await ingresar('ana')).get(consentimiento).expect(200);
    expect(perfil.body.envio).toMatchObject({ estado: 'RECHAZADA', motivoRechazo });
    const nuevo = await enviar('ana');
    await admin.get(enlace.body.url).expect(404);
    await admin
      .post(detalle + '/decision')
      .send({ ...referencia, estado: 'APROBADA' })
      .expect(409);
    const pendiente = await admin.get(detalle).query(nuevo).expect(200);
    expect(pendiente.body.verificacion).toBeNull();
    const decision = await admin
      .post(detalle + '/decision')
      .send({ ...nuevo, estado: 'APROBADA' })
      .expect(201);
    const final = await admin.get(detalle).query(nuevo).expect(200);
    expect(final.body).toMatchObject({
      estado: 'APROBADA',
      motivoRechazo: null,
      verificacion: {
        verificadoEn: decision.body.verificadoEn,
        verificadoPor: { id: decision.body.verificadoPorId, nombres: 'Administrador' },
      },
    });
  });

  it('DEF-133: un cambio de nombre o DNI exige fotos nuevas y una nueva decisión', async () => {
    const admin = await ingresar('admin');
    const ana = await ingresar('ana');
    const decidir = (envio: typeof referencia) =>
      admin.post(detalle + '/decision').send({ ...envio, estado: 'APROBADA' });

    await decidir(referencia).expect(201);
    await ana.patch('/api/perfil').send({ telefono: '+51987654321' }).expect(200);
    expect(
      (await ana.get(consentimiento).expect(200)).body.envio.requiereNuevoEnvio,
    ).toBeUndefined();
    await ana.patch('/api/perfil').send({ nombres: 'Ana Verificada' }).expect(200);
    expect((await ana.get(consentimiento).expect(200)).body.envio).toMatchObject({
      requiereNuevoEnvio: true,
    });
    expect((await admin.get(detalle).query(referencia).expect(200)).body.requiereNuevoEnvio).toBe(
      true,
    );

    const pendiente = await enviar('ana');
    await admin
      .patch('/api/usuarios/' + trabajadorId + '/datos')
      .send({ dni: '87654321', numeroDocumentoAnterior: '01234567' })
      .expect(200);
    await decidir(pendiente).expect(409);

    const vigente = await enviar('ana');
    await decidir(vigente).expect(201);
    expect((await ana.get(consentimiento).expect(200)).body.envio).toEqual({
      estado: 'APROBADA',
      enviadoEn: vigente.enviadoEn,
      motivoRechazo: null,
    });
    await db.withTenantContext(empresaId, false, async () => {
      const ultima = await db.verificacionIdentidad.findFirstOrThrow({
        where: { usuarioId: trabajadorId, enviadoEn: new Date(vigente.enviadoEn) },
      });
      expect(ultima).toMatchObject({
        nombreVerificado: 'Ana Verificada Pérez',
        tipoDocumentoVerificado: 'DNI',
        numeroDocumentoVerificado: '87654321',
      });
    });
  });
});
