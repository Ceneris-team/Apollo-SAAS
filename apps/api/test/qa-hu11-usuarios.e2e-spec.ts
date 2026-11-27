import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { hashPassword, verifyPassword } from '../src/auth/password';
import { PrismaService } from '../src/prisma/prisma.service';

describe('QA APO-54 · HU-11 · PostgreSQL', () => {
  const empresaA = randomUUID();
  const empresaB = randomUUID();
  const subdominioA = `qa-apo54-a-${empresaA.slice(0, 8)}`;
  const subdominioB = `qa-apo54-b-${empresaB.slice(0, 8)}`;
  const rucDe = (id: string) =>
    `20${(parseInt(id.slice(0, 8), 16) % 1_000_000_000).toString().padStart(9, '0')}`;
  const password = randomUUID();
  const admin = randomUUID();
  const otroAdmin = randomUUID();
  const sede = randomUUID();
  const area = randomUUID();
  const puesto = randomUUID();
  let app: INestApplication;
  let prisma: PrismaService;
  let cookieAdmin: string;
  let passwordHash: string;

  const http = () => request(app.getHttpServer());
  const ingresar = (
    usuario: string,
    clave = password,
    subdominio = subdominioA,
  ) =>
    http()
      .post('/api/auth/login')
      .send({ usuario, password: clave, subdominio });
  const consultarSesion = (cookie: string) =>
    http().get('/api/auth/me').set('Cookie', cookie);
  const cambiarEstado = (
    id: string,
    accion = 'desactivar',
    cookie = cookieAdmin,
  ) => http().patch(`/api/usuarios/${id}/${accion}`).set('Cookie', cookie);
  const restablecer = (id: string, cookie = cookieAdmin) =>
    http()
      .post(`/api/usuarios/${id}/restablecer-password`)
      .set('Cookie', cookie);
  const buscar = (estado: 'activo' | 'inactivo', nombre: string) =>
    http()
      .get('/api/usuarios')
      .query({ estado, nombre })
      .set('Cookie', cookieAdmin);

  function sesionDe(respuesta: request.Response) {
    const cabeceras: string[] = ([] as string[]).concat(
      respuesta.headers['set-cookie'] ?? [],
    );
    const cookie = cabeceras.find((valor) =>
      valor.startsWith('apollo_session='),
    );
    if (!cookie) throw new Error('El inicio no emitió una cookie de sesión');
    return cookie.split(';')[0];
  }

  async function trabajador(usuario: string, empresaId = empresaA) {
    return prisma.usuario.create({
      data: {
        empresaId,
        usuario,
        nombres: 'Cuenta',
        apellidos: 'Sintética',
        rol: 'TRABAJADOR',
        passwordHash,
        debeCambiarPassword: false,
      },
      select: { id: true },
    });
  }

  const datosDe = (id: string) =>
    prisma.usuario.findUniqueOrThrow({
      where: { id },
      select: {
        id: true,
        activo: true,
        empresaId: true,
        debeCambiarPassword: true,
        sesionesDesde: true,
      },
    });

  beforeAll(async () => {
    const db = new URL(
      process.env.DATABASE_URL ?? 'postgresql://invalid/invalid',
    );
    if (
      db.hostname !== '127.0.0.1' ||
      db.port !== '55454' ||
      db.pathname !== '/apollo54'
    )
      throw new Error('Se requiere la base local desechable de APO-54');
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    prisma = app.get(PrismaService);
    passwordHash = await hashPassword(password);
    await prisma.empresa.createMany({
      data: [
        {
          id: empresaA,
          subdominio: subdominioA,
          razonSocial: 'QA APO54 A',
          ruc: rucDe(empresaA),
        },
        {
          id: empresaB,
          subdominio: subdominioB,
          razonSocial: 'QA APO54 B',
          ruc: rucDe(empresaB),
        },
      ],
    });
    await prisma.sede.create({
      data: { id: sede, empresaId: empresaA, nombre: 'Sede QA' },
    });
    await prisma.area.create({
      data: { id: area, empresaId: empresaA, nombre: 'Área QA' },
    });
    await prisma.puesto.create({
      data: {
        id: puesto,
        empresaId: empresaA,
        areaId: area,
        nombre: 'Puesto QA',
      },
    });
    await prisma.usuario.createMany({
      data: [
        {
          id: admin,
          usuario: 'qa54adm',
          rol: 'ADMINISTRADOR_EMPRESA' as const,
          empresaId: empresaA,
        },
        {
          id: otroAdmin,
          usuario: 'qa54adm2',
          rol: 'ADMINISTRADOR_EMPRESA' as const,
          empresaId: empresaA,
        },
        { usuario: 'qa54sup', rol: 'SUPERVISOR' as const, empresaId: empresaA },
        {
          usuario: `qa54super${empresaA.slice(0, 8)}`,
          rol: 'SUPERADMIN' as const,
          empresaId: null,
        },
      ].map((cuenta) => ({
        ...cuenta,
        nombres: 'Cuenta',
        apellidos: 'Sintética',
        passwordHash,
        debeCambiarPassword: false,
      })),
    });
    cookieAdmin = sesionDe(await ingresar('qa54adm').expect(200));
  }, 30_000);

  afterAll(async () => {
    // La bitácora es de solo inserción. La limpieza se hace al retirar el
    // contenedor desechable, con el trigger de integridad siempre habilitado.
    await app?.close();
  });

  it('CP-077 · rechaza el inicio de sesión y la sesión previa de un usuario desactivado', async () => {
    const nombre = 'qa54bloqueo';
    const { id } = await trabajador(nombre);
    const previa = sesionDe(await ingresar(nombre).expect(200));
    await consultarSesion(previa).expect(200);
    await cambiarEstado(id).expect(200);
    for (const respuesta of [
      await ingresar(nombre).expect(403),
      await consultarSesion(previa).expect(403),
    ]) {
      expect(respuesta.body.message).toMatch(/usuario está desactivado/i);
    }
  });

  it('CP-078 · conserva la cuenta, sus relaciones y un registro histórico después de desactivarla', async () => {
    const nombre = 'qa54historial';
    const { id } = await trabajador(nombre);
    const antes = await prisma.usuario.update({
      where: { id },
      data: {
        sedeId: sede,
        areaId: area,
        puestoId: puesto,
        tipoDocumento: 'DNI',
        numeroDocumento: '70054001',
      },
      select: {
        id: true,
        creadoEn: true,
        sedeId: true,
        areaId: true,
        puestoId: true,
        numeroDocumento: true,
        activo: true,
      },
    });
    const evento = await prisma.auditoriaEmpresa.create({
      data: {
        empresaId: empresaA,
        realizadoPorId: id,
        accion: 'SUSPENDER',
        estadoAnterior: 'ACTIVA',
        estadoNuevo: 'SUSPENDIDA',
        motivo: 'Historial sintético',
      },
    });
    await cambiarEstado(id).expect(200);
    const usuario = await prisma.usuario.findUniqueOrThrow({
      where: { id },
      select: {
        id: true,
        creadoEn: true,
        sedeId: true,
        areaId: true,
        puestoId: true,
        numeroDocumento: true,
        activo: true,
      },
    });
    expect(usuario).toEqual({ ...antes, activo: false });
    expect(
      await prisma.auditoriaEmpresa.findUnique({ where: { id: evento.id } }),
    ).toEqual(evento);
    const inactivos = await buscar('inactivo', nombre).expect(200);
    expect(inactivos.body.items.map((item: { id: string }) => item.id)).toEqual(
      [id],
    );
    const activos = await buscar('activo', nombre).expect(200);
    expect(activos.body.items).toHaveLength(0);
  });

  it('CP-079 · genera una temporal, invalida el acceso anterior y conserva solo su hash', async () => {
    const nombre = 'qa54temporal';
    const { id } = await trabajador(nombre);
    const previa = sesionDe(await ingresar(nombre).expect(200));
    const respuesta = await restablecer(id).expect(200);
    const temporal: string = respuesta.body.passwordTemporal;
    expect(
      typeof temporal === 'string' &&
        temporal.length === 12 &&
        temporal !== password,
    ).toBe(true);
    const almacenado = await prisma.usuario.findUniqueOrThrow({
      where: { id },
    });
    expect(almacenado.passwordHash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(temporal, almacenado.passwordHash)).toBe(true);
    expect(almacenado.debeCambiarPassword).toBe(true);
    expect(almacenado.sesionesDesde).not.toBeNull();
    await ingresar(nombre).expect(401);
    await consultarSesion(previa).expect(401);
    const nueva = await ingresar(nombre, temporal).expect(200);
    expect(nueva.body.user.debeCambiarPassword).toBe(true);
    const listado = await buscar('activo', nombre).expect(200);
    expect(Object.keys(listado.body.items[0])).not.toContain(
      'passwordTemporal',
    );
    expect(Object.keys(listado.body.items[0])).not.toContain('passwordHash');
  });

  it('CP-083 · solo una desactivación simultánea modifica el estado', async () => {
    const { id } = await trabajador('qa54concurrencia');
    const segunda = sesionDe(await ingresar('qa54adm2').expect(200));
    const respuestas = await Promise.all([
      cambiarEstado(id),
      cambiarEstado(id, 'desactivar', segunda),
    ]);
    expect(respuestas.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect((await datosDe(id)).activo).toBe(false);
  });

  it('CP-084 · exige sesión para las tres acciones', async () => {
    const { id } = await trabajador('qa54sincookie');
    const antes = await datosDe(id);
    await Promise.all([
      http().patch(`/api/usuarios/${id}/desactivar`).expect(401),
      http().patch(`/api/usuarios/${id}/reactivar`).expect(401),
      http().post(`/api/usuarios/${id}/restablecer-password`).expect(401),
    ]);
    expect(await datosDe(id)).toEqual(antes);
  });

  it('CP-085 · limita las tres acciones al administrador de empresa', async () => {
    const { id } = await trabajador('qa54roles');
    await trabajador('qa54operador');
    const antes = await datosDe(id);
    const sesiones = [
      sesionDe(await ingresar('qa54sup').expect(200)),
      sesionDe(await ingresar('qa54operador').expect(200)),
      sesionDe(
        await http()
          .post('/api/auth/login')
          .send({
            usuario: `qa54super${empresaA.slice(0, 8)}`,
            password,
          })
          .expect(200),
      ),
    ];
    for (const cookie of sesiones) {
      await cambiarEstado(id, 'desactivar', cookie).expect(403);
      await cambiarEstado(id, 'reactivar', cookie).expect(403);
      await restablecer(id, cookie).expect(403);
    }
    expect(await datosDe(id)).toEqual(antes);
  });

  it('CP-086 · mantiene intacta una cuenta ajena a la empresa del administrador', async () => {
    const { id } = await trabajador('qa54otraempresa', empresaB);
    const antes = await datosDe(id);
    await cambiarEstado(id).expect(404);
    await restablecer(id).expect(404);
    await prisma.usuario.update({ where: { id }, data: { activo: false } });
    await cambiarEstado(id, 'reactivar').expect(404);
    expect(await datosDe(id)).toEqual({ ...antes, activo: false });
  });

  it('CP-087 · valida ID, autorreferencia y transiciones incompatibles', async () => {
    const { id } = await trabajador('qa54validaciones');
    const adminAntes = await datosDe(admin);
    for (const invalido of ['no-es-uuid', admin]) {
      await cambiarEstado(invalido).expect(400);
      await cambiarEstado(invalido, 'reactivar').expect(400);
      await restablecer(invalido).expect(400);
    }
    expect(await datosDe(admin)).toEqual(adminAntes);
    await cambiarEstado(id, 'reactivar').expect(409);
    await cambiarEstado(id).expect(200);
    const antes = await datosDe(id);
    await cambiarEstado(id).expect(409);
    await restablecer(id).expect(409);
    expect(await datosDe(id)).toEqual(antes);
  });

  it('CP-088 · crea, desactiva y reactiva una cuenta y recupera su acceso', async () => {
    const nombre = 'qa54reactivar';
    const alta = await http()
      .post('/api/usuarios')
      .set('Cookie', cookieAdmin)
      .send({
        nombres: 'Cuenta',
        apellidos: 'Sintética',
        usuario: nombre,
        tipoDocumento: 'DNI',
        numeroDocumento: '70054002',
        rol: 'TRABAJADOR',
        sedeId: sede,
        areaId: area,
        puestoId: puesto,
      })
      .expect(201);
    const { usuario, passwordTemporal } = alta.body;
    const { id } = usuario;
    await ingresar(nombre, passwordTemporal).expect(200);
    await cambiarEstado(id).expect(200);
    await ingresar(nombre, passwordTemporal).expect(403);
    await cambiarEstado(id, 'reactivar').expect(200);
    expect((await datosDe(id)).activo).toBe(true);
    const nueva = sesionDe(
      await ingresar(nombre, passwordTemporal).expect(200),
    );
    await consultarSesion(nueva).expect(200);
  });
});
