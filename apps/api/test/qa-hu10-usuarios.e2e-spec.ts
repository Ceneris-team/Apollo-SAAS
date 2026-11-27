import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { hashPassword } from '../src/auth/password';
import { Prisma } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';

const uuid = (n: number) =>
  `49000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const A = uuid(1);
const B = uuid(2);
const SEDE = uuid(3);
const OTRA_SEDE = uuid(4);
const PUESTO = uuid(5);
const OTRO_PUESTO = uuid(6);
const AREA = uuid(7);
const ADMIN = uuid(8);
const OBJETIVO = uuid(11);
const DNIS = [
  '77004901',
  '77004902',
  '77114903',
  '77004904',
  '77004905',
  '77004906',
];
const AND_FILTERS = {
  nombre: 'NUNEZ lucia',
  documento: '770049',
  sedeId: SEDE,
  puestoId: PUESTO,
  estado: 'activo',
};

describe('QA APO-49 · HU-10 · PostgreSQL', () => {
  let app: INestApplication | undefined;
  let prisma: PrismaService;
  let cookieA: string;
  let cookieB: string;
  let password: string;

  const http = () => request(app!.getHttpServer());

  async function login(usuario: string, subdominio?: string) {
    const response = await http()
      .post('/api/auth/login')
      .send({ usuario, password, subdominio })
      .expect(200);
    const cookies: string[] = [].concat(response.headers['set-cookie'] ?? []);
    const cookie = cookies.find((item) => item.startsWith('apollo_session='));
    if (!cookie)
      throw new Error('No se emitió la cookie de la sesión sintética');
    return cookie.split(';')[0];
  }

  const buscar = (
    query: Record<string, string | number | undefined>,
    cookie = cookieA,
  ) => http().get('/api/usuarios').query(query).set('Cookie', cookie);

  beforeAll(async () => {
    const url = new URL(
      process.env.DATABASE_URL ?? 'postgresql://invalid/invalid',
    );
    if (
      url.hostname !== '127.0.0.1' ||
      url.port !== '55449' ||
      url.pathname !== '/apollo49'
    ) {
      throw new Error('La suite requiere la base desechable local de APO-49');
    }
    password = process.env.APO49_FIXTURE_PASSWORD ?? '';
    if (!password)
      throw new Error('Falta la contraseña efímera de los datos sintéticos');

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

    const passwordHash = await hashPassword(password);
    await prisma.empresa.createMany({
      data: [
        {
          id: A,
          razonSocial: 'QA APO49 Alba',
          subdominio: 'qa-apo49-alba',
          ruc: '20990049001',
        },
        {
          id: B,
          razonSocial: 'QA APO49 Brisa',
          subdominio: 'qa-apo49-brisa',
          ruc: '20990049002',
        },
      ],
      skipDuplicates: true,
    });
    await prisma.sede.createMany({
      data: [
        { id: SEDE, empresaId: A, nombre: 'Sede Costa' },
        { id: OTRA_SEDE, empresaId: A, nombre: 'Sede Sierra', activa: false },
        { id: uuid(30), empresaId: B, nombre: 'Sede Costa' },
      ],
      skipDuplicates: true,
    });
    await prisma.puesto.createMany({
      data: [
        { id: PUESTO, empresaId: A, nombre: 'Operaciones' },
        { id: OTRO_PUESTO, empresaId: A, nombre: 'Logística' },
        { id: uuid(31), empresaId: B, nombre: 'Operaciones' },
      ],
      skipDuplicates: true,
    });
    await prisma.area.createMany({
      data: [{ id: AREA, empresaId: A, nombre: 'Área QA' }],
      skipDuplicates: true,
    });
    await prisma.usuario.createMany({
      data: [
        {
          id: ADMIN,
          empresaId: A,
          usuario: 'qa49admin',
          rol: 'ADMINISTRADOR_EMPRESA',
        },
        {
          id: uuid(9),
          empresaId: A,
          usuario: 'qa49supervisor',
          rol: 'SUPERVISOR',
        },
        {
          id: uuid(10),
          empresaId: B,
          usuario: 'qa49admin',
          rol: 'ADMINISTRADOR_EMPRESA',
        },
        { id: uuid(29), usuario: 'qa49plataforma', rol: 'SUPERADMIN' },
      ].map((account): Prisma.UsuarioCreateManyInput => ({
        ...account,
        rol: account.rol as Prisma.UsuarioCreateManyInput['rol'],
        nombres: 'Cuenta QA',
        apellidos: 'Sintética',
        debeCambiarPassword: false,
        passwordHash,
      })),
      skipDuplicates: true,
    });
    const trabajadores: Prisma.UsuarioCreateManyInput[] = DNIS.map(
      (numeroDocumento, index) => ({
        id: uuid(11 + index),
        empresaId: A,
        nombres: index === 1 ? 'Diana' : 'Lucía',
        apellidos: 'Núñez',
        usuario: `qa49objetivo${index}`,
        tipoDocumento: 'DNI',
        numeroDocumento,
        sedeId: index === 3 ? OTRA_SEDE : SEDE,
        puestoId: index === 4 ? OTRO_PUESTO : PUESTO,
        areaId: AREA,
        activo: index !== 5,
        rol: 'TRABAJADOR',
        passwordHash,
      }),
    );
    const paginables: Prisma.UsuarioCreateManyInput[] = Array.from(
      { length: 21 },
      (_, index) => ({
        id: uuid(100 + index),
        empresaId: A,
        nombres: 'Caso Paginable',
        apellidos: 'Homónimo',
        usuario: `qa49pagina${index}`,
        sedeId: index < 20 ? SEDE : OTRA_SEDE,
        puestoId: index < 19 ? PUESTO : OTRO_PUESTO,
        rol: 'TRABAJADOR',
        passwordHash,
      }),
    );
    await prisma.usuario.createMany({
      data: [
        ...trabajadores,
        ...paginables,
        {
          ...trabajadores[0],
          id: uuid(32),
          empresaId: B,
          sedeId: uuid(30),
          puestoId: uuid(31),
          areaId: null,
        },
      ],
      skipDuplicates: true,
    });
    const cuentasAlba = 2;
    const cantidadRelleno =
      10_000 - cuentasAlba - trabajadores.length - paginables.length;
    for (let start = 0; start < cantidadRelleno; start += 500) {
      const length = Math.min(500, cantidadRelleno - start);
      await prisma.usuario.createMany({
        data: Array.from({ length }, (_, offset) => {
          const i = start + offset;
          return {
            empresaId: A,
            nombres: ['María', 'José', 'Julián', 'Sara'][i % 4],
            apellidos: ['Torres', 'Quispe', 'Pérez', 'Rojas'][
              Math.floor(i / 4) % 4
            ],
            usuario: `qa49volumen${i}`,
            tipoDocumento: 'DNI',
            numeroDocumento: String(88000000 + i),
            sedeId: i % 4 === 0 ? OTRA_SEDE : SEDE,
            puestoId: i % 3 === 0 ? OTRO_PUESTO : PUESTO,
            areaId: AREA,
            activo: i % 5 !== 0,
            rol: 'TRABAJADOR',
            passwordHash,
          };
        }),
        skipDuplicates: true,
      });
    }
    expect(await prisma.usuario.count({ where: { empresaId: A } })).toBe(
      10_000,
    );
    cookieA = await login('qa49admin', 'qa-apo49-alba');
    cookieB = await login('qa49admin', 'qa-apo49-brisa');
  }, 120_000);

  afterAll(async () => {
    await app?.close();
    // Se conserva la base desechable para las mediciones de navegador de esta ronda.
  });

  describe('CP-063 · CA-01 · Filtros independientes', () => {
    it('busca por nombre, DNI, sede, puesto y cada estado', async () => {
      const escenarios = [
        { query: { nombre: 'Lucia NUNEZ' }, ids: [11, 13, 14, 15, 16] },
        { query: { documento: DNIS[0] }, ids: [11] },
        { query: { sedeId: OTRA_SEDE, nombre: 'Paginable' }, ids: [120] },
        {
          query: { puestoId: OTRO_PUESTO, nombre: 'Paginable' },
          ids: [119, 120],
        },
        { query: { estado: 'inactivo', nombre: 'Lucía' }, ids: [16] },
        { query: { estado: 'activo', nombre: 'Lucía' }, ids: [11, 13, 14, 15] },
      ];
      for (const { query, ids } of escenarios) {
        const { body } = await buscar(query).expect(200);
        expect(body.total).toBe(ids.length);
        expect(body.items.map((row: { id: string }) => row.id).sort()).toEqual(
          ids.map(uuid),
        );
      }

      const sede = (await buscar({ sedeId: OTRA_SEDE }).expect(200)).body;
      expect(sede.total).toBe(2495);
      expect(
        sede.items.every(
          (row: { sede: { id: string } }) => row.sede.id === OTRA_SEDE,
        ),
      ).toBe(true);
      const puesto = (await buscar({ puestoId: OTRO_PUESTO }).expect(200)).body;
      expect(puesto.total).toBe(3327);
      expect(
        puesto.items.every(
          (row: { puesto: { id: string } }) => row.puesto.id === OTRO_PUESTO,
        ),
      ).toBe(true);
      const estado = (await buscar({ estado: 'inactivo' }).expect(200)).body;
      expect(estado.total).toBe(1996);
      expect(
        estado.items.every((row: { activo: boolean }) => !row.activo),
      ).toBe(true);
    });
  });

  describe('CP-064 · CA-01 · Intersección y cero coincidencias', () => {
    it('incluye solo el usuario que cumple los cinco filtros', async () => {
      const { body } = await buscar(AND_FILTERS).expect(200);
      expect(body.total).toBe(1);
      expect(body.items.map((row: { id: string }) => row.id)).toEqual([
        OBJETIVO,
      ]);
      const vacio = await buscar({
        ...AND_FILTERS,
        documento: '773333',
      }).expect(200);
      expect(vacio.body).toEqual({
        items: [],
        total: 0,
        pagina: 1,
        tamano: 20,
        paginas: 0,
      });
    });
  });

  describe('CP-065 · CA-01 · Paginación', () => {
    it('ordena homónimos, mantiene filtros y cubre 19, 20, 21 y página posterior', async () => {
      const nombre = 'Paginable';
      const casos = [
        { filters: { nombre, puestoId: PUESTO }, expected: 19 },
        { filters: { nombre, sedeId: SEDE }, expected: 20 },
        { filters: { nombre }, expected: 21 },
      ];
      for (const { filters, expected } of casos) {
        const visibles: string[] = [];
        for (let pagina = 1; pagina <= 3; pagina++) {
          const { body } = await buscar({
            ...filters,
            pagina,
            tamano: 20,
          }).expect(200);
          expect(body).toMatchObject({
            total: expected,
            paginas: Math.ceil(expected / 20),
            pagina,
            tamano: 20,
          });
          expect(body.items).toHaveLength(
            Math.max(0, Math.min(20, expected - 20 * (pagina - 1))),
          );
          visibles.push(...body.items.map((row: { id: string }) => row.id));
        }
        expect(visibles).toEqual(
          Array.from({ length: expected }, (_, i) => uuid(100 + i)),
        );
      }
    });
  });

  describe('CP-066 · Filtro obligatorio · Validación del DTO', () => {
    it('rechaza búsquedas sin filtro y formatos inválidos', async () => {
      const invalidos = [
        {},
        { nombre: '   ' },
        { pagina: 1, tamano: 20 },
        { estado: 'otro' },
        { nombre: 'a' },
        { documento: '12-34' },
        { sedeId: 'invalida' },
        { estado: 'activo', tamano: 101 },
        { estado: 'activo', pagina: 0 },
      ];
      for (const filtros of invalidos) await buscar(filtros).expect(400);
    });
  });

  describe('CP-067 · Filtro obligatorio · Normalización', () => {
    it('rechaza un nombre que queda vacío al normalizar, en cuatro intentos', async () => {
      const intentos = [];
      for (let i = 0; i < 4; i++) {
        const { status, body } = await buscar({ nombre: '!!' });
        intentos.push({
          status,
          total: body.total ?? null,
          filas: body.items?.length ?? 0,
        });
      }
      expect(intentos).toEqual(
        Array.from({ length: 4 }, () => ({
          status: 400,
          total: null,
          filas: 0,
        })),
      );
    });
  });

  describe('CP-068 · Autorización y aislamiento', () => {
    it('exige sesión, restringe el rol y separa filas y conteos por empresa', async () => {
      const filtros = { documento: DNIS[0] };
      await http().get('/api/usuarios').query(filtros).expect(401);
      for (const rol of ['qa49supervisor', 'qa49objetivo0']) {
        await buscar(filtros, await login(rol, 'qa-apo49-alba')).expect(403);
      }
      const { body: alba } = await buscar(filtros).expect(200);
      const { body: brisa } = await buscar(filtros, cookieB).expect(200);
      expect(alba.total).toBe(1);
      expect(brisa.total).toBe(1);
      expect(alba.items[0].id).toBe(OBJETIVO);
      expect(brisa.items[0].id).toBe(uuid(32));
      for (const row of [alba.items[0], brisa.items[0]]) {
        expect(row).not.toHaveProperty('passwordHash');
        expect(row).not.toHaveProperty('passwordTemporal');
      }
      const sedeAjena = await buscar({ sedeId: uuid(30) }).expect(200);
      expect(sedeAjena.body.total).toBe(0);
    });
  });
});
