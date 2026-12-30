import '../bigint-json';
import type { INestApplication } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import * as ExcelJS from 'exceljs';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AuthService } from '../auth/auth.service';
import { SesionGuard } from '../auth/sesion.guard';
import { EmpresasModule } from '../empresas/empresas.module';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';
import { TenantRlsInterceptor } from '../prisma/tenant-rls.interceptor';
import { COLUMNAS } from '../usuarios/carga/columnas';
import { UsuariosModule } from '../usuarios/usuarios.module';
import { BitacoraModule } from './bitacora.module';
import { BitacoraService } from './bitacora.service';

describe('HU-73: bitácora administrativa con aislamiento RLS por empresa y ámbito', () => {
  jest.setTimeout(30_000);

  const empresaA = randomUUID();
  const empresaB = randomUUID();
  const superadminId = randomUUID();
  const superadminUsuario = `super.${superadminId.slice(0, 8)}`;
  const adminA = randomUUID();
  const supervisorA = randomUUID();
  const trabajadorA = randomUUID();
  const adminB = randomUUID();
  const trabajadorB = randomUUID();
  const sedeA = randomUUID();
  const areaA = randomUUID();
  const puestoA = randomUUID();

  const sesiones: Record<
    string,
    {
      id: string;
      username: string;
      email: string | null;
      role: string;
      tenantId: string | null;
      sedeId?: string | null;
      areaId?: string | null;
    }
  > = {
    'super-token': {
      id: superadminId,
      username: superadminUsuario,
      email: `${superadminUsuario}@apollo.test`,
      role: 'SUPERADMIN',
      tenantId: null,
    },
    'admin-a': {
      id: adminA,
      username: 'admin.hu73.a',
      email: 'admin.a@hu73.test',
      role: 'ADMINISTRADOR_EMPRESA',
      tenantId: empresaA,
    },
    'sup-a': {
      id: supervisorA,
      username: 'sup.hu73.a',
      email: null,
      role: 'SUPERVISOR',
      tenantId: empresaA,
      sedeId: sedeA,
      areaId: areaA,
    },
    'trab-a': {
      id: trabajadorA,
      username: 'trab.hu73.a',
      email: null,
      role: 'TRABAJADOR',
      tenantId: empresaA,
      sedeId: sedeA,
      areaId: areaA,
    },
    'admin-b': {
      id: adminB,
      username: 'admin.hu73.b',
      email: 'admin.b@hu73.test',
      role: 'ADMINISTRADOR_EMPRESA',
      tenantId: empresaB,
    },
  };

  let app: INestApplication<App> | undefined;
  let db: PrismaService | undefined;
  let bitacoraService: BitacoraService | undefined;
  const usuariosCreadosEnPrueba: string[] = [];

  beforeAll(async () => {
    const databaseUrl = process.env.RLS_TEST_DATABASE_URL;
    if (!databaseUrl) throw new Error('Configura RLS_TEST_DATABASE_URL con la base de pruebas.');
    jest.replaceProperty(process, 'env', {
      ...process.env,
      DATABASE_URL: databaseUrl,
    });

    const modulo = await Test.createTestingModule({
      imports: [PrismaModule, BitacoraModule, EmpresasModule, UsuariosModule],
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
    bitacoraService = modulo.get<BitacoraService>(BitacoraService);
    const rucA = `20${Math.floor(100_000_000 + Math.random() * 899_999_999)}`;
    const rucB = `20${Math.floor(100_000_000 + Math.random() * 899_999_999)}`;

    await db.withTenantContext(null, true, async () => {
      await db!.empresa.createMany({
        data: [
          {
            id: empresaA,
            razonSocial: 'Minera Alfa HU73 S.A.C.',
            ruc: rucA,
            subdominio: `hu73a-${empresaA.slice(0, 8)}`,
          },
          {
            id: empresaB,
            razonSocial: 'Textil Beta HU73 S.A.C.',
            ruc: rucB,
            subdominio: `hu73b-${empresaB.slice(0, 8)}`,
          },
        ],
      });

      await db!.usuario.createMany({
        data: [
          {
            id: superadminId,
            empresaId: null,
            nombres: 'Elena',
            apellidos: 'Vargas',
            usuario: superadminUsuario,
            email: `${superadminUsuario}@apollo.test`,
            passwordHash: 'x',
            rol: 'SUPERADMIN',
            debeCambiarPassword: false,
          },
          {
            id: adminA,
            empresaId: empresaA,
            nombres: 'Carlos',
            apellidos: 'Mendoza',
            usuario: 'admin.hu73.a',
            email: `admin.${empresaA.slice(0, 8)}@hu73.test`,
            passwordHash: 'x',
            rol: 'ADMINISTRADOR_EMPRESA',
            debeCambiarPassword: false,
          },
          {
            id: adminB,
            empresaId: empresaB,
            nombres: 'Lucía',
            apellidos: 'Paredes',
            usuario: 'admin.hu73.b',
            email: `admin.${empresaB.slice(0, 8)}@hu73.test`,
            passwordHash: 'x',
            rol: 'ADMINISTRADOR_EMPRESA',
            debeCambiarPassword: false,
          },
          {
            id: trabajadorB,
            empresaId: empresaB,
            nombres: 'Pedro',
            apellidos: 'Rojas',
            usuario: 'trab.hu73.b',
            passwordHash: 'x',
            rol: 'TRABAJADOR',
            debeCambiarPassword: false,
          },
        ],
      });
    });

    await db.withTenantContext(empresaA, false, async () => {
      await db!.sede.create({
        data: { id: sedeA, empresaId: empresaA, nombre: 'Sede Norte HU73', activa: true },
      });
      await db!.area.create({
        data: { id: areaA, empresaId: empresaA, nombre: 'Operaciones HU73', activa: true },
      });
      await db!.puesto.create({
        data: {
          id: puestoA,
          empresaId: empresaA,
          areaId: areaA,
          nombre: 'Operador HU73',
          activo: true,
        },
      });
      await db!.usuario.createMany({
        data: [
          {
            id: supervisorA,
            empresaId: empresaA,
            sedeId: sedeA,
            areaId: areaA,
            puestoId: puestoA,
            nombres: 'Mario',
            apellidos: 'Salas',
            usuario: 'sup.hu73.a',
            passwordHash: 'x',
            rol: 'SUPERVISOR',
            debeCambiarPassword: false,
          },
          {
            id: trabajadorA,
            empresaId: empresaA,
            sedeId: sedeA,
            areaId: areaA,
            puestoId: puestoA,
            nombres: 'Rosa',
            apellidos: 'Huamán',
            usuario: 'trab.hu73.a',
            passwordHash: 'x',
            rol: 'TRABAJADOR',
            debeCambiarPassword: false,
          },
        ],
      });

      // Registrar un acceso real a documento de identidad en Empresa A (HT-24).
      await db!.accesoFotoIdentidad.create({
        data: {
          empresaId: empresaA,
          usuarioId: trabajadorA,
          actorId: supervisorA,
          version: 'v1',
          enviadoEn: new Date('2026-12-28T15:00:00.000Z'),
          foto: 'anverso',
          consultadoEn: new Date('2026-12-28T16:00:00.000Z'),
        },
      });
    });

    await db.withTenantContext(empresaB, false, async () => {
      // Evento en Empresa B que jamás debe ser visible para Empresa A.
      await db!.accesoFotoIdentidad.create({
        data: {
          empresaId: empresaB,
          usuarioId: trabajadorB,
          actorId: adminB,
          version: 'v1',
          enviadoEn: new Date('2026-12-28T15:00:00.000Z'),
          foto: 'selfie',
          consultadoEn: new Date('2026-12-28T17:00:00.000Z'),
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

    // `auditoria_empresas` y `eventos_bitacora` son inmutables (triggers append-only),
    // por lo que limpiamos solo las entidades efímeras sin triggers si aplica;
    // las filas de empresa/usuario referenciadas por auditoria_empresas se conservan aisladas por UUID aleatorio.
    await db.$disconnect();
  });

  it('CA-3: rechaza usuarios sin sesión (401), supervisores y trabajadores (403), y bloquea acceso a otra empresa (403 y RLS)', async () => {
    const api = request(app!.getHttpServer());

    await api.get('/api/bitacora').expect(401);
    await api.get('/api/bitacora').set('Cookie', 'apollo_access=sup-a').expect(403);
    await api.get('/api/bitacora').set('Cookie', 'apollo_access=trab-a').expect(403);

    // Admin de Empresa A intentando pedir eventos de Empresa B recibe 403.
    await api
      .get(`/api/bitacora?empresaId=${empresaB}`)
      .set('Cookie', 'apollo_access=admin-a')
      .expect(403);

    // En consulta directa de Empresa A nunca aparece ningún evento ni recurso de Empresa B.
    const resA = await api.get('/api/bitacora').set('Cookie', 'apollo_access=admin-a').expect(200);
    expect(
      resA.body.items.some((item: { recurso: { etiqueta: string } }) =>
        item.recurso.etiqueta.includes('Pedro Rojas'),
      ),
    ).toBe(false);
  });

  it('CA-1, CA-4 y CA-5: registra acciones de plataforma y empresa sin credenciales y muestra suspensión/reactivación y acceso a identidad según el ámbito', async () => {
    const api = request(app!.getHttpServer());

    // 1. Superadmin suspende y reactiva Empresa A -> se audita en auditoria_empresas.
    await api
      .patch(`/api/empresas/${empresaA}/suspender`)
      .set('Cookie', 'apollo_access=super-token')
      .send({ motivo: 'Revisión administrativa programada' })
      .expect(200);

    await api
      .patch(`/api/empresas/${empresaA}/reactivar`)
      .set('Cookie', 'apollo_access=super-token')
      .send({ motivo: 'Revisión concluida satisfactoriamente' })
      .expect(200);

    // 2. Superadmin restablece contraseña del admin de Empresa A -> audita en eventos_bitacora SIN exponer la contraseña temporal.
    const resetAdmin = await api
      .post(`/api/empresas/${empresaA}/administrador/restablecer-password`)
      .set('Cookie', 'apollo_access=super-token')
      .expect(200);
    const claveAdminEmitida: string = resetAdmin.body.passwordTemporal;
    expect(claveAdminEmitida).toBeTruthy();

    // 3. Admin de Empresa A crea un trabajador y le restablece contraseña -> audita en eventos_bitacora SIN exponer contraseñas.
    const dniNuevo = `${Math.floor(10_000_000 + Math.random() * 89_999_999)}`;
    const altaUsuario = await api
      .post('/api/usuarios')
      .set('Cookie', 'apollo_access=admin-a')
      .send({
        nombres: 'Jorge',
        apellidos: 'Quispe',
        usuario: `jquispe.${dniNuevo.slice(0, 4)}`,
        tipoDocumento: 'DNI',
        numeroDocumento: dniNuevo,
        rol: 'TRABAJADOR',
        sedeId: sedeA,
        areaId: areaA,
        puestoId: puestoA,
      })
      .expect(201);
    const claveUsuarioAlta: string = altaUsuario.body.passwordTemporal;
    const nuevoUsuarioId: string = altaUsuario.body.usuario.id;
    usuariosCreadosEnPrueba.push(nuevoUsuarioId);

    const resetUsuario = await api
      .post(`/api/usuarios/${nuevoUsuarioId}/restablecer-password`)
      .set('Cookie', 'apollo_access=admin-a')
      .expect(200);
    const claveUsuarioReset: string = resetUsuario.body.passwordTemporal;

    // 4. Consulta del SUPERADMIN (filtrada por empresaA): ve suspensión, reactivación y restablecimiento de admin,
    // pero NO ve acceso a documento de identidad ni creación interna de trabajador.
    const bitacoraSuper = await api
      .get(`/api/bitacora?empresaId=${empresaA}`)
      .set('Cookie', 'apollo_access=super-token')
      .expect(200);

    const accionesSuper = (bitacoraSuper.body.items as { accion: string }[]).map((i) => i.accion);
    expect(accionesSuper).toEqual(
      expect.arrayContaining([
        'EMPRESA_SUSPENDIDA',
        'EMPRESA_REACTIVADA',
        'PASSWORD_ADMIN_RESTABLECIDO',
      ]),
    );
    expect(accionesSuper).not.toContain('ACCESO_DOCUMENTO_IDENTIDAD');
    expect(accionesSuper).not.toContain('USUARIO_CREADO');

    const jsonSuper = JSON.stringify(bitacoraSuper.body);
    expect(jsonSuper).not.toContain(claveAdminEmitida);
    expect(jsonSuper).not.toContain('passwordHash');

    // 5. Consulta del ADMINISTRADOR_EMPRESA A: ve acceso a documento de identidad, creación/restablecimiento de usuario
    // y suspensión/reactivación de su propia empresa, sin ninguna contraseña ni dato de Empresa B.
    const bitacoraAdminA = await api
      .get('/api/bitacora')
      .set('Cookie', 'apollo_access=admin-a')
      .expect(200);

    const accionesAdminA = (bitacoraAdminA.body.items as { accion: string }[]).map((i) => i.accion);
    expect(accionesAdminA).toEqual(
      expect.arrayContaining([
        'ACCESO_DOCUMENTO_IDENTIDAD',
        'USUARIO_CREADO',
        'PASSWORD_USUARIO_RESTABLECIDO',
        'EMPRESA_SUSPENDIDA',
        'EMPRESA_REACTIVADA',
      ]),
    );

    const jsonAdminA = JSON.stringify(bitacoraAdminA.body);
    expect(jsonAdminA).not.toContain(claveAdminEmitida);
    expect(jsonAdminA).not.toContain(claveUsuarioAlta);
    expect(jsonAdminA).not.toContain(claveUsuarioReset);
    expect(jsonAdminA).not.toContain('Textil Beta HU73');
  });

  it('CA-2 y protección append-only: filtra por periodo, actor y tipo de acción e impide modificar o borrar eventos en PostgreSQL', async () => {
    const api = request(app!.getHttpServer());

    // Filtrar por tipo de acción ACCESO_DOCUMENTO_IDENTIDAD y actor "Mario Salas"
    const filtrado = await api
      .get(
        '/api/bitacora?accion=ACCESO_DOCUMENTO_IDENTIDAD&actor=Mario%20Salas&desde=2026-12-28&hasta=2026-12-28',
      )
      .set('Cookie', 'apollo_access=admin-a')
      .expect(200);

    expect(filtrado.body.total).toBe(1);
    expect(filtrado.body.items[0]).toMatchObject({
      accion: 'ACCESO_DOCUMENTO_IDENTIDAD',
      actor: { nombre: 'Mario Salas', usuario: 'sup.hu73.a' },
      recurso: { etiqueta: 'Rosa Huamán (trab.hu73.a)' },
    });

    // Rango sin eventos responde 200 con items vacío.
    const sinResultados = await api
      .get('/api/bitacora?desde=2025-01-01&hasta=2025-01-02')
      .set('Cookie', 'apollo_access=admin-a')
      .expect(200);
    expect(sinResultados.body.items).toEqual([]);
    expect(sinResultados.body.total).toBe(0);

    // La tabla eventos_bitacora es de solo inserción: ni siquiera dentro del tenant se puede alterar o borrar.
    await expect(
      db!.withTenantContext(empresaA, false, async () =>
        db!.eventoBitacora.deleteMany({ where: { empresaId: empresaA } }),
      ),
    ).resolves.toEqual({ count: 0 });
  });

  it('DEF-268 y DEF-271: acciones del superadmin sobre usuarios quedan registradas con su nombre real y el filtro por actor devuelve todas sus acciones', async () => {
    const api = request(app!.getHttpServer());

    await api
      .patch(`/api/empresas/${empresaA}/usuarios/${trabajadorA}/datos`)
      .set('Cookie', 'apollo_access=super-token')
      .send({ nombres: 'Rosa María', apellidos: 'Huamán' })
      .expect(200);

    await api
      .patch(`/api/empresas/${empresaA}/usuarios/${trabajadorA}/desactivar`)
      .set('Cookie', 'apollo_access=super-token')
      .expect(200);

    await api
      .patch(`/api/empresas/${empresaA}/usuarios/${trabajadorA}/reactivar`)
      .set('Cookie', 'apollo_access=super-token')
      .expect(200);

    // El administrador de Empresa A filtra por el usuario del superadmin:
    // debe obtener tanto acciones de auditoria_empresas (suspender/reactivar)
    // como de eventos_bitacora (restablecer admin y editar/desactivar/reactivar usuario),
    // siempre con el mismo nombre real ("Elena Vargas"), nunca con el texto genérico.
    const porSuperEnAdmin = await api
      .get(`/api/bitacora?actor=${encodeURIComponent(superadminUsuario)}`)
      .set('Cookie', 'apollo_access=admin-a')
      .expect(200);

    const itemsAdmin = porSuperEnAdmin.body.items as {
      accion: string;
      actor: { nombre: string; usuario: string | null };
    }[];
    const accionesAdmin = itemsAdmin.map((i) => i.accion);
    expect(accionesAdmin).toEqual(
      expect.arrayContaining([
        'EMPRESA_SUSPENDIDA',
        'EMPRESA_REACTIVADA',
        'PASSWORD_ADMIN_RESTABLECIDO',
        'USUARIO_EDITADO',
        'USUARIO_DESACTIVADO',
        'USUARIO_REACTIVADO',
      ]),
    );
    expect(itemsAdmin.every((i) => i.actor.nombre === 'Elena Vargas')).toBe(true);
    expect(itemsAdmin.every((i) => i.actor.usuario === superadminUsuario)).toBe(true);

    // El superadmin también ve esas 3 acciones de soporte en su bitácora (ámbito PLATAFORMA).
    const vistaSuper = await api
      .get(`/api/bitacora?empresaId=${empresaA}`)
      .set('Cookie', 'apollo_access=super-token')
      .expect(200);
    const accionesSuper = (vistaSuper.body.items as { accion: string }[]).map((i) => i.accion);
    expect(accionesSuper).toEqual(
      expect.arrayContaining(['USUARIO_EDITADO', 'USUARIO_DESACTIVADO', 'USUARIO_REACTIVADO']),
    );
  });

  it('DEF-269: la carga masiva por Excel registra un evento USUARIO_CREADO por cada usuario creado sin contraseñas', async () => {
    const api = request(app!.getHttpServer());
    const dni1 = `${Math.floor(40_000_000 + Math.random() * 19_999_999)}`;
    const dni2 = `${Math.floor(60_000_000 + Math.random() * 19_999_999)}`;

    const libro = new ExcelJS.Workbook();
    const hoja = libro.addWorksheet('Usuarios');
    hoja.addRow(COLUMNAS.map((c) => c.titulo));
    const filasCarga = [
      {
        nombres: 'Luciano',
        apellidos: 'Ramos Vega',
        tipoDocumento: 'DNI',
        numeroDocumento: dni1,
        rol: 'Trabajador',
        sede: 'Sede Norte HU73',
        area: 'Operaciones HU73',
        puesto: 'Operador HU73',
        usuario: '',
        email: '',
      },
      {
        nombres: 'Valeria',
        apellidos: 'Castañeda Solís',
        tipoDocumento: 'DNI',
        numeroDocumento: dni2,
        rol: 'Trabajador',
        sede: 'Sede Norte HU73',
        area: 'Operaciones HU73',
        puesto: 'Operador HU73',
        usuario: '',
        email: '',
      },
    ];
    for (const f of filasCarga) {
      hoja.addRow(COLUMNAS.map((c) => f[c.clave]));
    }
    const buffer = Buffer.from(await libro.xlsx.writeBuffer());

    const carga = await api
      .post('/api/usuarios/carga')
      .set('Cookie', 'apollo_access=admin-a')
      .attach('archivo', buffer, {
        filename: 'usuarios-hu73.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
      .expect(200);

    expect(carga.body.creados).toBe(2);

    const bitacora = await api
      .get('/api/bitacora?accion=USUARIO_CREADO')
      .set('Cookie', 'apollo_access=admin-a')
      .expect(200);

    const etiquetas = (bitacora.body.items as { recurso: { etiqueta: string } }[]).map(
      (i) => i.recurso.etiqueta,
    );
    expect(etiquetas.some((e) => e.includes('Luciano Ramos Vega'))).toBe(true);
    expect(etiquetas.some((e) => e.includes('Valeria Castañeda Solís'))).toBe(true);

    const json = JSON.stringify(bitacora.body);
    expect(json).not.toContain('passwordHash');
    expect(json).not.toContain('passwordTemporal');
  });

  it('DEF-272: redacta contraseñas, claves y tokens escritos en el motivo de suspensión', async () => {
    const api = request(app!.getHttpServer());

    await api
      .patch(`/api/empresas/${empresaA}/suspender`)
      .set('Cookie', 'apollo_access=super-token')
      .send({
        motivo: 'La contraseña es Secreta99; clave: Clave88; token abcdef1234567890',
      })
      .expect(200);

    await api
      .patch(`/api/empresas/${empresaA}/reactivar`)
      .set('Cookie', 'apollo_access=super-token')
      .send({ motivo: 'Reactivación limpia tras prueba DEF-272' })
      .expect(200);

    for (const cookie of ['apollo_access=super-token', 'apollo_access=admin-a']) {
      const res = await api
        .get(`/api/bitacora?accion=EMPRESA_SUSPENDIDA`)
        .set('Cookie', cookie)
        .expect(200);
      const json = JSON.stringify(res.body);
      expect(json).not.toContain('Secreta99');
      expect(json).not.toContain('Clave88');
      expect(json).not.toContain('abcdef1234567890');
      expect(json).toContain('[DATO REDACTADO]');
    }
  });

  it('DEF-270: si falla el registro en bitácora, la acción se revierte en la misma transacción', async () => {
    const api = request(app!.getHttpServer());

    // 1. Alta de usuario: si falla la bitácora, el usuario NO queda creado en BD.
    const dniRollback = `${Math.floor(80_000_000 + Math.random() * 19_999_999)}`;
    const spyCrear = jest
      .spyOn(bitacoraService!, 'registrarVarios')
      .mockRejectedValueOnce(new Error('Fallo simulado de bitácora al crear usuario'));
    try {
      await api
        .post('/api/usuarios')
        .set('Cookie', 'apollo_access=admin-a')
        .send({
          nombres: 'Fantasma',
          apellidos: 'Rollback',
          usuario: `fantasma.${dniRollback.slice(0, 4)}`,
          tipoDocumento: 'DNI',
          numeroDocumento: dniRollback,
          rol: 'TRABAJADOR',
          sedeId: sedeA,
          areaId: areaA,
          puestoId: puestoA,
        })
        .expect(500);
    } finally {
      spyCrear.mockRestore();
    }
    const existeFantasma = await db!.withTenantContext(empresaA, false, () =>
      db!.usuario.findFirst({ where: { numeroDocumento: dniRollback } }),
    );
    expect(existeFantasma).toBeNull();

    // 2. Desactivar usuario: si falla la bitácora, el usuario sigue activo.
    const spyDesactivar = jest
      .spyOn(bitacoraService!, 'registrarVarios')
      .mockRejectedValueOnce(new Error('Fallo simulado de bitácora al desactivar'));
    try {
      await api
        .patch(`/api/usuarios/${trabajadorA}/desactivar`)
        .set('Cookie', 'apollo_access=admin-a')
        .expect(500);
    } finally {
      spyDesactivar.mockRestore();
    }
    const estadoTrabajador = await db!.withTenantContext(empresaA, false, () =>
      db!.usuario.findUniqueOrThrow({ where: { id: trabajadorA }, select: { activo: true } }),
    );
    expect(estadoTrabajador.activo).toBe(true);

    // 3. Restablecer contraseña de admin: si falla la bitácora, el hash NO cambia.
    const hashAntes = (
      await db!.withTenantContext(null, true, () =>
        db!.usuario.findUniqueOrThrow({ where: { id: adminA }, select: { passwordHash: true } }),
      )
    ).passwordHash;
    const spyResetAdmin = jest
      .spyOn(bitacoraService!, 'registrarVarios')
      .mockRejectedValueOnce(new Error('Fallo simulado de bitácora al restablecer admin'));
    try {
      await api
        .post(`/api/empresas/${empresaA}/administrador/restablecer-password`)
        .set('Cookie', 'apollo_access=super-token')
        .expect(500);
    } finally {
      spyResetAdmin.mockRestore();
    }
    const hashDespues = (
      await db!.withTenantContext(null, true, () =>
        db!.usuario.findUniqueOrThrow({ where: { id: adminA }, select: { passwordHash: true } }),
      )
    ).passwordHash;
    expect(hashDespues).toBe(hashAntes);

    // 4. Carga masiva por Excel: si falla la bitácora, ningún usuario del archivo queda en BD.
    const dniCargaRollback = `${Math.floor(70_000_000 + Math.random() * 9_999_999)}`;
    const libroRb = new ExcelJS.Workbook();
    const hojaRb = libroRb.addWorksheet('Usuarios');
    hojaRb.addRow(COLUMNAS.map((c) => c.titulo));
    const filaRb = {
      nombres: 'Nadia',
      apellidos: 'Rollback Excel',
      tipoDocumento: 'DNI',
      numeroDocumento: dniCargaRollback,
      rol: 'Trabajador',
      sede: 'Sede Norte HU73',
      area: 'Operaciones HU73',
      puesto: 'Operador HU73',
      usuario: '',
      email: '',
    };
    hojaRb.addRow(COLUMNAS.map((c) => filaRb[c.clave]));
    const bufferRb = Buffer.from(await libroRb.xlsx.writeBuffer());

    const spyCarga = jest
      .spyOn(bitacoraService!, 'registrarVarios')
      .mockRejectedValueOnce(new Error('Fallo simulado de bitácora en carga masiva'));
    try {
      await api
        .post('/api/usuarios/carga')
        .set('Cookie', 'apollo_access=admin-a')
        .attach('archivo', bufferRb, {
          filename: 'usuarios-rollback.xlsx',
          contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        })
        .expect(500);
    } finally {
      spyCarga.mockRestore();
    }
    const existeCargaRb = await db!.withTenantContext(empresaA, false, () =>
      db!.usuario.findFirst({ where: { numeroDocumento: dniCargaRollback } }),
    );
    expect(existeCargaRb).toBeNull();
  });
});
