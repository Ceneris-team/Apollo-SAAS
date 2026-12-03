import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { randomBytes } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AuthModule } from '../src/auth/auth.module';
import { hashPassword, verifyPassword } from '../src/auth/password';
import type { Rol } from '../src/generated/prisma/client';
import { PrismaModule } from '../src/prisma/prisma.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { SedesModule } from '../src/sedes/sedes.module';

const access = 'apollo_access';
const refresh = 'apollo_refresh';
const password = randomBytes(24).toString('base64url');
const run = randomBytes(4).toString('hex');
let count = 0;

type Claims = {
  sub: string;
  sid: string;
  tenantId: string;
  role: string;
  siteId: string;
  positionId: string;
  tokenUse: string;
  iat: number;
  exp: number;
};

function cookie(response: request.Response, name: string) {
  const values = (response.get('Set-Cookie') ?? []) as string[];
  const header = values.find((value) => value.startsWith(name + '='));
  if (!header) throw new Error('Falta la cookie de prueba ' + name);
  return header.split(';')[0];
}

function value(pair: string) {
  return pair.slice(pair.indexOf('=') + 1);
}

describe('APO-342 · HTTP real y PostgreSQL 17', () => {
  let app: INestApplication<App>;
  let db: PrismaService;
  let jwt: JwtService;
  let argonHash: string;

  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL ?? '');
    expect(url.hostname).toBe('127.0.0.1');
    expect(url.pathname).toBe('/apo342_qa');
    const module = await Test.createTestingModule({
      imports: [PrismaModule, AuthModule, SedesModule],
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
    db = module.get(PrismaService);
    jwt = module.get(JwtService);
    const rows = await db.$queryRaw<
      Array<{ major: number }>
    >`SELECT current_setting('server_version_num')::int / 10000 AS major`;
    expect(rows[0].major).toBe(17);
    argonHash = await hashPassword(password);
  }, 20000);

  afterAll(async () => {
    await app?.close();
  });

  async function fixture(role: Rol = 'ADMINISTRADOR_EMPRESA', passwordHash = argonHash) {
    const suffix = run + '-' + ++count;
    const company = await db.empresa.create({
      data: {
        razonSocial: 'QA ' + suffix,
        ruc:
          String(parseInt(run, 16) % 1_000_000_000).padStart(9, '0') +
          String(count).padStart(2, '0'),
        subdominio: 'qa-' + suffix,
      },
    });
    const site = await db.sede.create({
      data: { nombre: 'Sede QA ' + suffix, empresaId: company.id },
    });
    const area = await db.area.create({
      data: { nombre: 'Área QA ' + suffix, empresaId: company.id },
    });
    const position = await db.puesto.create({
      data: { nombre: 'Puesto QA ' + suffix, empresaId: company.id, areaId: area.id },
    });
    const user = await db.usuario.create({
      data: {
        nombres: 'QA',
        apellidos: 'Ficticio',
        usuario: 'qa.probe',
        rol: role,
        passwordHash,
        debeCambiarPassword: false,
        empresaId: company.id,
        sedeId: site.id,
        areaId: area.id,
        puestoId: position.id,
      },
    });
    return { company, site, position, user };
  }

  const http = () => request(app.getHttpServer());
  function login(data: Awaited<ReturnType<typeof fixture>>, key = password) {
    return http().post('/api/auth/login').send({
      usuario: data.user.usuario,
      subdominio: data.company.subdominio,
      password: key,
    });
  }

  it('CP-130 · emite dos cookies y abre sesión con credenciales válidas', async () => {
    const data = await fixture();
    const result = await login(data).expect(200);
    expect(value(cookie(result, access)).length > 0).toBe(true);
    expect(value(cookie(result, refresh)).length > 0).toBe(true);
    await http().get('/api/auth/me').set('Cookie', cookie(result, access)).expect(200);
    expect(await db.sesion.count({ where: { usuarioId: data.user.id } })).toBe(1);
  });

  it('CP-130 · rechaza credenciales incorrectas sin crear sesión', async () => {
    const data = await fixture();
    const result = await login(data, 'clave-de-prueba-incorrecta').expect(401);
    expect(result.get('Set-Cookie') ?? []).toHaveLength(0);
    expect(await db.sesion.count({ where: { usuarioId: data.user.id } })).toBe(0);
  });

  it('CP-131 · aplica el rechazo de credenciales ya consumidas a toda la familia', async () => {
    const data = await fixture();
    const initial = await login(data).expect(200);
    const independent = await login(data).expect(200);
    const current = await http()
      .post('/api/auth/refresh')
      .set('Cookie', cookie(initial, refresh))
      .expect(200);
    const claims = jwt.verify<Claims>(value(cookie(current, access)));
    await http().post('/api/auth/refresh').set('Cookie', cookie(initial, refresh)).expect(401);
    const family = await db.sesion.findMany({
      where: { familiaId: claims.sid },
      select: { revocadaEn: true },
    });
    expect(family).toHaveLength(2);
    expect(family.every((session) => session.revocadaEn !== null)).toBe(true);
    await http().get('/api/auth/me').set('Cookie', cookie(current, access)).expect(401);
    await http().post('/api/auth/refresh').set('Cookie', cookie(current, refresh)).expect(401);
    await http().get('/api/auth/me').set('Cookie', cookie(independent, access)).expect(200);
  });

  it('CP-132 · firma un JWT de 300 s y lo rechaza al alcanzar exp', async () => {
    const data = await fixture();
    const result = await login(data).expect(200);
    const accessCookie = cookie(result, access);
    const claims = jwt.verify<Claims>(value(accessCookie));
    expect(claims.exp - claims.iat).toBe(300);
    const clock = jest.spyOn(Date, 'now').mockReturnValue((claims.exp - 1) * 1000);
    try {
      await http().get('/api/auth/me').set('Cookie', accessCookie).expect(200);
      clock.mockReturnValue(claims.exp * 1000);
      await http().get('/api/auth/me').set('Cookie', accessCookie).expect(401);
    } finally {
      clock.mockRestore();
    }
  });

  it('CP-133 · firma empresa, rol, sede y puesto de las asignaciones vigentes', async () => {
    const data = await fixture('SUPERVISOR');
    const session = await login(data).expect(200);
    const claims = jwt.verify<Claims>(value(cookie(session, access)));
    expect(claims).toMatchObject({
      sub: data.user.id,
      tenantId: data.company.id,
      role: 'SUPERVISOR',
      siteId: data.site.id,
      positionId: data.position.id,
      tokenUse: 'access',
    });
  });

  it('CP-134 · rota el refresh y persiste sucesores con hashes en la misma familia', async () => {
    const data = await fixture();
    const initial = await login(data).expect(200);
    const next = await http()
      .post('/api/auth/refresh')
      .set('Cookie', cookie(initial, refresh))
      .expect(200);
    expect(cookie(next, refresh) !== cookie(initial, refresh)).toBe(true);
    const rows = await db.sesion.findMany({
      where: { usuarioId: data.user.id },
      select: { id: true, familiaId: true, reemplazadaPorId: true, tokenHash: true },
    });
    expect(rows).toHaveLength(2);
    const previous = rows.find((row) => row.reemplazadaPorId !== null);
    const current = rows.find((row) => row.reemplazadaPorId === null);
    if (!previous || !current) throw new Error('No se encontró la pareja de rotación');
    expect(previous.reemplazadaPorId).toBe(current.id);
    expect(previous.familiaId).toBe(current.familiaId);
    expect(rows.every((row) => /^[a-f0-9]{64}$/.test(row.tokenHash))).toBe(true);
    await http().get('/api/auth/me').set('Cookie', cookie(next, access)).expect(200);
  });

  it('CP-135 · conserva Argon2id en BD con sal aleatoria y verifica la clave', async () => {
    const data = await fixture();
    const stored = await db.usuario.findUniqueOrThrow({ where: { id: data.user.id } });
    expect(stored.passwordHash.startsWith('$argon2id$')).toBe(true);
    const second = await hashPassword(password);
    expect(second !== stored.passwordHash).toBe(true);
    expect(await verifyPassword(password, stored.passwordHash)).toBe(true);
    expect(await verifyPassword('clave-de-prueba-incorrecta', stored.passwordHash)).toBe(false);
    await login(data).expect(200);
  });

  it('CP-136 · migra bcrypt solo tras autenticación válida', async () => {
    const oldHash = await bcrypt.hash(password, 6);
    const data = await fixture('TRABAJADOR', oldHash);
    await login(data, 'clave-de-prueba-incorrecta').expect(401);
    const before = await db.usuario.findUniqueOrThrow({ where: { id: data.user.id } });
    expect(before.passwordHash === oldHash).toBe(true);
    await login(data).expect(200);
    const after = await db.usuario.findUniqueOrThrow({ where: { id: data.user.id } });
    expect(after.passwordHash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(password, after.passwordHash)).toBe(true);
  });

  it('RG-014 · dos administradores solo ven sedes propias y supervisor recibe 403', async () => {
    const a = await fixture();
    const b = await fixture();
    const supervisor = await fixture('SUPERVISOR');
    for (const data of [a, b]) {
      const result = await login(data).expect(200);
      const seats = await http()
        .get('/api/sedes')
        .set('Cookie', cookie(result, access))
        .expect(200);
      expect(seats.body.map((site: { id: string }) => site.id)).toEqual([data.site.id]);
    }
    const result = await login(supervisor).expect(200);
    await http().get('/api/sedes').set('Cookie', cookie(result, access)).expect(403);
  });
});
