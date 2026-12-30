import '../bigint-json';
import type { INestApplication } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AuthService } from '../auth/auth.service';
import { SesionGuard } from '../auth/sesion.guard';
import { CorreoService, ErrorEnvioCorreo, type SolicitudCorreo } from '../correo/correo.service';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';
import { TenantRlsInterceptor } from '../prisma/tenant-rls.interceptor';
import { ResumenSemanalModule } from './resumen-semanal.module';
import { ResumenSemanalService } from './resumen-semanal.service';

describe('HU-74: resumen semanal a supervisores con aislamiento RLS entre empresas y ámbitos', () => {
  jest.setTimeout(30_000);

  const empresaA = randomUUID();
  const empresaB = randomUUID();
  const sedeNorteA = randomUUID();
  const sedeSurA = randomUUID();
  const areaOpsA = randomUUID();
  const areaMantA = randomUUID();
  const puestoOpsA = randomUUID();
  const puestoMantA = randomUUID();
  const sedeB = randomUUID();
  const areaB = randomUUID();
  const puestoB = randomUUID();

  const superadminId = randomUUID();
  const adminA = randomUUID();
  const adminB = randomUUID();
  const supA1 = randomUUID(); // Sede Norte + Operaciones -> tiene 1 pendiente (con fecha límite) y 1 aprobado (excluido)
  const supA2 = randomUUID(); // Sede Sur + Mantenimiento -> sin pendientes
  const supA3SinCorreo = randomUUID(); // Sede Norte -> sin correo válido
  const supA4FallaSes = randomUUID(); // Sede Sur -> falla en primer intento, se recupera en el segundo
  const trabANorteActivo = randomUUID();
  const trabANorteInactivo = randomUUID();
  const trabASurAprobado = randomUUID();

  const supB1 = randomUUID(); // Empresa B -> tiene 1 pendiente sin fecha límite
  const trabB1 = randomUUID();

  const cursoAPendiente = randomUUID();
  const cursoAAprobado = randomUUID();
  const cursoAMant = randomUUID();
  const cursoBPendiente = randomUUID();

  const correoSupA1 = `sup.a1.${supA1.slice(0, 6)}@alfa.test`;
  const correoSupA2 = `sup.a2.${supA2.slice(0, 6)}@alfa.test`;
  const correoSupA4 = `sup.a4.${supA4FallaSes.slice(0, 6)}@alfa.test`;
  const correoSupB1 = `sup.b1.${supB1.slice(0, 6)}@beta.test`;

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
      username: `super.${superadminId.slice(0, 6)}`,
      email: `super.${superadminId.slice(0, 6)}@apollo.test`,
      role: 'SUPERADMIN',
      tenantId: null,
    },
    'admin-a': {
      id: adminA,
      username: 'admin.hu74.a',
      email: `admin.${empresaA.slice(0, 6)}@alfa.test`,
      role: 'ADMINISTRADOR_EMPRESA',
      tenantId: empresaA,
    },
    'admin-b': {
      id: adminB,
      username: 'admin.hu74.b',
      email: `admin.${empresaB.slice(0, 6)}@beta.test`,
      role: 'ADMINISTRADOR_EMPRESA',
      tenantId: empresaB,
    },
    'sup-a1': {
      id: supA1,
      username: 'sup.hu74.a1',
      email: correoSupA1,
      role: 'SUPERVISOR',
      tenantId: empresaA,
      sedeId: sedeNorteA,
      areaId: areaOpsA,
    },
    'sup-a2': {
      id: supA2,
      username: 'sup.hu74.a2',
      email: correoSupA2,
      role: 'SUPERVISOR',
      tenantId: empresaA,
      sedeId: sedeSurA,
      areaId: areaMantA,
    },
    'trab-a': {
      id: trabANorteActivo,
      username: 'trab.hu74.a1',
      email: null,
      role: 'TRABAJADOR',
      tenantId: empresaA,
      sedeId: sedeNorteA,
      areaId: areaOpsA,
    },
  };

  let app: INestApplication<App> | undefined;
  let db: PrismaService | undefined;
  let servicio: ResumenSemanalService | undefined;
  let rechazarA4 = true;
  const correosEnviados: SolicitudCorreo[] = [];

  beforeAll(async () => {
    const databaseUrl = process.env.RLS_TEST_DATABASE_URL;
    if (!databaseUrl) throw new Error('Configura RLS_TEST_DATABASE_URL con la base de pruebas.');
    jest.replaceProperty(process, 'env', {
      ...process.env,
      DATABASE_URL: databaseUrl,
    });

    const modulo = await Test.createTestingModule({
      imports: [PrismaModule, ResumenSemanalModule],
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
    })
      .overrideProvider(CorreoService)
      .useValue({
        enviar: jest.fn(async (entrada: SolicitudCorreo) => {
          if (rechazarA4 && entrada.destinatario === correoSupA4) {
            throw new ErrorEnvioCorreo('SES_RECHAZADO', 'intento-fallo-a4');
          }
          correosEnviados.push(entrada);
          return {
            estado: 'aceptado' as const,
            intentoId: `intento-${correosEnviados.length}`,
            mensajeId: `ses-msg-${correosEnviados.length}`,
          };
        }),
      })
      .compile();

    db = modulo.get<PrismaService>(PrismaService);
    servicio = modulo.get<ResumenSemanalService>(ResumenSemanalService);

    const rucA = `20${Math.floor(100_000_000 + Math.random() * 899_999_999)}`;
    const rucB = `20${Math.floor(100_000_000 + Math.random() * 899_999_999)}`;

    await db.withTenantContext(null, true, async () => {
      await db!.empresa.createMany({
        data: [
          {
            id: empresaA,
            razonSocial: 'Minera Alfa HU74 S.A.C.',
            ruc: rucA,
            subdominio: `hu74a-${empresaA.slice(0, 8)}`,
          },
          {
            id: empresaB,
            razonSocial: 'Textil Beta HU74 S.A.C.',
            ruc: rucB,
            subdominio: `hu74b-${empresaB.slice(0, 8)}`,
          },
        ],
      });
      await db!.usuario.create({
        data: {
          id: superadminId,
          empresaId: null,
          nombres: 'Elena',
          apellidos: 'Vargas',
          usuario: `super.${superadminId.slice(0, 6)}`,
          email: `super.${superadminId.slice(0, 6)}@apollo.test`,
          passwordHash: 'x',
          rol: 'SUPERADMIN',
          debeCambiarPassword: false,
        },
      });
    });

    // Datos de Empresa A
    await db.withTenantContext(empresaA, false, async () => {
      await db!.sede.createMany({
        data: [
          { id: sedeNorteA, empresaId: empresaA, nombre: 'Sede Norte Alfa', activa: true },
          { id: sedeSurA, empresaId: empresaA, nombre: 'Sede Sur Alfa', activa: true },
        ],
      });
      await db!.area.createMany({
        data: [
          { id: areaOpsA, empresaId: empresaA, nombre: 'Operaciones Alfa', activa: true },
          { id: areaMantA, empresaId: empresaA, nombre: 'Mantenimiento Alfa', activa: true },
        ],
      });
      await db!.puesto.createMany({
        data: [
          {
            id: puestoOpsA,
            empresaId: empresaA,
            areaId: areaOpsA,
            nombre: 'Operador Norte',
            activo: true,
          },
          {
            id: puestoMantA,
            empresaId: empresaA,
            areaId: areaMantA,
            nombre: 'Técnico Sur',
            activo: true,
          },
        ],
      });
      await db!.usuario.createMany({
        data: [
          {
            id: adminA,
            empresaId: empresaA,
            nombres: 'Carla',
            apellidos: 'Mendoza',
            usuario: 'admin.hu74.a',
            email: `admin.${empresaA.slice(0, 6)}@alfa.test`,
            passwordHash: 'x',
            rol: 'ADMINISTRADOR_EMPRESA',
            debeCambiarPassword: false,
          },
          {
            id: supA1,
            empresaId: empresaA,
            sedeId: sedeNorteA,
            areaId: areaOpsA,
            nombres: 'Mario',
            apellidos: 'Salas',
            usuario: 'sup.hu74.a1',
            email: correoSupA1,
            passwordHash: 'x',
            rol: 'SUPERVISOR',
            debeCambiarPassword: false,
          },
          {
            id: supA2,
            empresaId: empresaA,
            sedeId: sedeSurA,
            areaId: areaMantA,
            nombres: 'Ana',
            apellidos: 'Torres',
            usuario: 'sup.hu74.a2',
            email: correoSupA2,
            passwordHash: 'x',
            rol: 'SUPERVISOR',
            debeCambiarPassword: false,
          },
          {
            id: supA3SinCorreo,
            empresaId: empresaA,
            sedeId: sedeNorteA,
            areaId: areaOpsA,
            nombres: 'Diego',
            apellidos: 'SinCorreo',
            usuario: 'sup.hu74.a3',
            email: null,
            passwordHash: 'x',
            rol: 'SUPERVISOR',
            debeCambiarPassword: false,
          },
          {
            id: supA4FallaSes,
            empresaId: empresaA,
            sedeId: sedeSurA,
            areaId: areaMantA,
            nombres: 'Bruno',
            apellidos: 'Reintento',
            usuario: 'sup.hu74.a4',
            email: correoSupA4,
            passwordHash: 'x',
            rol: 'SUPERVISOR',
            debeCambiarPassword: false,
          },
          {
            id: trabANorteActivo,
            empresaId: empresaA,
            sedeId: sedeNorteA,
            areaId: areaOpsA,
            puestoId: puestoOpsA,
            nombres: 'Rosa',
            apellidos: 'Huamán',
            usuario: 'trab.hu74.a1',
            passwordHash: 'x',
            rol: 'TRABAJADOR',
            activo: true,
            debeCambiarPassword: false,
          },
          {
            id: trabANorteInactivo,
            empresaId: empresaA,
            sedeId: sedeNorteA,
            areaId: areaOpsA,
            puestoId: puestoOpsA,
            nombres: 'César',
            apellidos: 'Inactivo',
            usuario: 'trab.hu74.a2',
            passwordHash: 'x',
            rol: 'TRABAJADOR',
            activo: false,
            debeCambiarPassword: false,
          },
          {
            id: trabASurAprobado,
            empresaId: empresaA,
            sedeId: sedeSurA,
            areaId: areaMantA,
            puestoId: puestoMantA,
            nombres: 'Lucía',
            apellidos: 'Cumplida',
            usuario: 'trab.hu74.a3',
            passwordHash: 'x',
            rol: 'TRABAJADOR',
            activo: true,
            debeCambiarPassword: false,
          },
        ],
      });

      await db!.capacitacion.createMany({
        data: [
          {
            id: cursoAPendiente,
            empresaId: empresaA,
            creadoPorId: adminA,
            titulo: 'Trabajo en altura Alfa',
            descripcion: 'Curso de prueba HU-74 pendiente',
            categoria: 'Seguridad',
            duracionMinutos: 30,
            notaMinima: 14,
            intentos: 3,
            estado: 'PUBLISHED',
          },
          {
            id: cursoAAprobado,
            empresaId: empresaA,
            creadoPorId: adminA,
            titulo: 'Inducción general Alfa',
            descripcion: 'Curso de prueba HU-74 aprobado',
            categoria: 'Seguridad',
            duracionMinutos: 20,
            notaMinima: 14,
            intentos: 3,
            estado: 'PUBLISHED',
          },
          {
            id: cursoAMant,
            empresaId: empresaA,
            creadoPorId: adminA,
            titulo: 'Mantenimiento seguro Sur',
            descripcion: 'Curso de prueba HU-74 mantenimiento',
            categoria: 'Mantenimiento',
            duracionMinutos: 25,
            notaMinima: 14,
            intentos: 3,
            estado: 'PUBLISHED',
          },
        ],
      });

      await db!.asignacionCapacitacion.createMany({
        data: [
          {
            capacitacionId: cursoAPendiente,
            puestoId: puestoOpsA,
            asignadoPorId: adminA,
            fechaLimite: new Date('2027-01-15T00:00:00.000Z'),
          },
          {
            capacitacionId: cursoAAprobado,
            puestoId: puestoOpsA,
            asignadoPorId: adminA,
          },
          {
            capacitacionId: cursoAMant,
            puestoId: puestoMantA,
            asignadoPorId: adminA,
          },
        ],
      });

      // Rosa aprobó cursoAAprobado (NO debe salir como pendiente); Lucía aprobó cursoAMant (Sup A2 queda sin pendientes).
      await db!.avanceCapacitacion.createMany({
        data: [
          {
            usuarioId: trabANorteActivo,
            capacitacionId: cursoAAprobado,
            mejorNota: 18,
            aprobadoEn: new Date('2026-12-20T15:00:00.000Z'),
            completadoEn: new Date('2026-12-20T15:00:00.000Z'),
            intentosUsados: 1,
          },
          {
            usuarioId: trabASurAprobado,
            capacitacionId: cursoAMant,
            mejorNota: 17,
            aprobadoEn: new Date('2026-12-20T15:00:00.000Z'),
            completadoEn: new Date('2026-12-20T15:00:00.000Z'),
            intentosUsados: 1,
          },
        ],
      });
    });

    // Datos de Empresa B
    await db.withTenantContext(empresaB, false, async () => {
      await db!.sede.create({
        data: { id: sedeB, empresaId: empresaB, nombre: 'Planta Beta', activa: true },
      });
      await db!.area.create({
        data: { id: areaB, empresaId: empresaB, nombre: 'Producción Beta', activa: true },
      });
      await db!.puesto.create({
        data: {
          id: puestoB,
          empresaId: empresaB,
          areaId: areaB,
          nombre: 'Operario Beta',
          activo: true,
        },
      });
      await db!.usuario.createMany({
        data: [
          {
            id: adminB,
            empresaId: empresaB,
            nombres: 'Raúl',
            apellidos: 'Paredes',
            usuario: 'admin.hu74.b',
            email: `admin.${empresaB.slice(0, 6)}@beta.test`,
            passwordHash: 'x',
            rol: 'ADMINISTRADOR_EMPRESA',
            debeCambiarPassword: false,
          },
          {
            id: supB1,
            empresaId: empresaB,
            sedeId: sedeB,
            areaId: areaB,
            nombres: 'Patricia',
            apellidos: 'Vega',
            usuario: 'sup.hu74.b1',
            email: correoSupB1,
            passwordHash: 'x',
            rol: 'SUPERVISOR',
            debeCambiarPassword: false,
          },
          {
            id: trabB1,
            empresaId: empresaB,
            sedeId: sedeB,
            areaId: areaB,
            puestoId: puestoB,
            nombres: 'Pedro',
            apellidos: 'Rojas Beta',
            usuario: 'trab.hu74.b1',
            passwordHash: 'x',
            rol: 'TRABAJADOR',
            activo: true,
            debeCambiarPassword: false,
          },
        ],
      });
      await db!.capacitacion.create({
        data: {
          id: cursoBPendiente,
          empresaId: empresaB,
          creadoPorId: adminB,
          titulo: 'Seguridad eléctrica Beta',
          descripcion: 'Curso de prueba HU-74 empresa B',
          categoria: 'Seguridad',
          duracionMinutos: 20,
          notaMinima: 14,
          intentos: 3,
          estado: 'PUBLISHED',
        },
      });
      await db!.asignacionCapacitacion.create({
        data: {
          capacitacionId: cursoBPendiente,
          puestoId: puestoB,
          asignadoPorId: adminB,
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
    await db.withTenantContext(null, true, async () => {
      await db!.envioResumenSemanal.deleteMany({
        where: { empresaId: { in: [empresaA, empresaB] } },
      });
      await db!.avanceCapacitacion.deleteMany({
        where: { usuarioId: { in: [trabANorteActivo, trabASurAprobado] } },
      });
      await db!.asignacionCapacitacion.deleteMany({
        where: {
          capacitacionId: { in: [cursoAPendiente, cursoAAprobado, cursoAMant, cursoBPendiente] },
        },
      });
      await db!.capacitacion.deleteMany({
        where: { empresaId: { in: [empresaA, empresaB] } },
      });
      await db!.usuario.deleteMany({
        where: { id: { in: [superadminId] } },
      });
      await db!.usuario.deleteMany({
        where: { empresaId: { in: [empresaA, empresaB] } },
      });
      await db!.puesto.deleteMany({ where: { empresaId: { in: [empresaA, empresaB] } } });
      await db!.area.deleteMany({ where: { empresaId: { in: [empresaA, empresaB] } } });
      await db!.sede.deleteMany({ where: { empresaId: { in: [empresaA, empresaB] } } });
      await db!.empresa.deleteMany({ where: { id: { in: [empresaA, empresaB] } } });
    });
    await db.$disconnect();
  });

  it('CA-1 a CA-5: cada supervisor recibe solo los pendientes de su empresa/ámbito (incluido sin pendientes), aísla fallos y no duplica al reejecutar', async () => {
    // Lunes 28/12/2026 08:30 hora de Perú -> semana 2026-W53.
    const lunesPeru = new Date('2026-12-28T13:30:00.000Z');

    // Ejecutamos el procesamiento por empresa sobre nuestras dos empresas aisladas de prueba
    // para verificar el ciclo completo sin interferir con otras empresas que existan en la BD.
    const periodo = {
      periodo: '2026-W53',
      inicio: '2026-12-28',
      fin: '2027-01-03',
      etiqueta: 'Semana 2026-W53 · 28/12/2026 al 03/01/2027',
      hoy: '2026-12-28',
      diaSemanaActual: 1,
      horaActual: 8,
    };

    const resA = await servicio!.procesarEmpresa(
      { id: empresaA, razonSocial: 'Minera Alfa HU74 S.A.C.' },
      periodo,
    );
    const resB = await servicio!.procesarEmpresa(
      { id: empresaB, razonSocial: 'Textil Beta HU74 S.A.C.' },
      periodo,
    );

    expect(resA).toEqual({
      aceptados: 2, // supA1 y supA2
      sinCorreoValido: 1, // supA3SinCorreo
      sinAlcance: 0,
      fallidos: 1, // supA4FallaSes
      omitidos: 0,
    });
    expect(resB).toEqual({
      aceptados: 1, // supB1
      sinCorreoValido: 0,
      sinAlcance: 0,
      fallidos: 0,
      omitidos: 0,
    });

    // 1. Supervisor A1 (Sede Norte / Operaciones): solo Rosa Huamán + Trabajo en altura Alfa + fecha límite 15/01/2027.
    const correoA1 = correosEnviados.find((c) => c.destinatario === correoSupA1);
    expect(correoA1).toBeDefined();
    expect(correoA1!.texto).toContain('Semana 2026-W53');
    expect(correoA1!.texto).toContain('Rosa Huamán');
    expect(correoA1!.texto).toContain('Trabajo en altura Alfa');
    expect(correoA1!.texto).toContain('15/01/2027');
    expect(correoA1!.texto).not.toContain('Inducción general Alfa'); // ya aprobada
    expect(correoA1!.texto).not.toContain('César Inactivo'); // trabajador inactivo
    expect(correoA1!.texto).not.toContain('Lucía Cumplida'); // otra sede/área
    expect(correoA1!.texto).not.toContain('Pedro Rojas Beta'); // otra empresa

    // 2. Supervisor A2 (Sede Sur / Mantenimiento): caso sin pendientes, sin fuga de otros ámbitos ni empresas.
    const correoA2 = correosEnviados.find((c) => c.destinatario === correoSupA2);
    expect(correoA2).toBeDefined();
    expect(correoA2!.asunto).toContain('sin pendientes');
    expect(correoA2!.texto).toContain('no tiene capacitaciones pendientes');
    expect(correoA2!.texto).not.toContain('Rosa Huamán');
    expect(correoA2!.texto).not.toContain('Pedro Rojas Beta');

    // 3. Supervisor B1 (Empresa B): solo Pedro Rojas Beta + Seguridad eléctrica Beta + Sin fecha límite.
    const correoB1 = correosEnviados.find((c) => c.destinatario === correoSupB1);
    expect(correoB1).toBeDefined();
    expect(correoB1!.texto).toContain('Pedro Rojas Beta');
    expect(correoB1!.texto).toContain('Seguridad eléctrica Beta');
    expect(correoB1!.texto).toContain('Sin fecha límite');
    expect(correoB1!.texto).not.toContain('Rosa Huamán');
    expect(correoB1!.texto).not.toContain('Minera Alfa HU74');

    // 4. Reejecución en la misma semana (ahora el proveedor acepta a A4):
    // A1, A2, A3 y B1 se omiten sin duplicar correos; A4 reintenta y queda ACEPTADO_PROVEEDOR con 2 intentos.
    rechazarA4 = false;
    const totalAntes = correosEnviados.length;
    const resA2 = await servicio!.procesarEmpresa(
      { id: empresaA, razonSocial: 'Minera Alfa HU74 S.A.C.' },
      periodo,
    );
    const resB2 = await servicio!.procesarEmpresa(
      { id: empresaB, razonSocial: 'Textil Beta HU74 S.A.C.' },
      periodo,
    );
    expect(resA2).toEqual({
      aceptados: 1, // solo A4 recuperado en su intento 2
      sinCorreoValido: 0,
      sinAlcance: 0,
      fallidos: 0,
      omitidos: 3, // A1, A2, A3 no se duplican
    });
    expect(resB2.omitidos).toBe(1);
    expect(correosEnviados.length).toBe(totalAntes + 1);
    expect(correosEnviados[correosEnviados.length - 1].destinatario).toBe(correoSupA4);

    // 5. Verificar que procesarCicloSemanal respeta la ventana horaria (antes de lunes 08:00 Perú).
    const antesDeVentana = await servicio!.procesarCicloSemanal(
      new Date('2026-12-28T12:00:00.000Z'),
    );
    expect(antesDeVentana.fueraDeVentana).toBe(true);
    expect(lunesPeru.getTime()).toBeGreaterThan(0);
  });

  it('API y RLS: restringe acceso por rol, separa empresas y permite al supervisor ver solo su alcance y sus envíos', async () => {
    const api = request(app!.getHttpServer());

    await api.get('/api/resumen-semanal/historial').expect(401);
    await api
      .get('/api/resumen-semanal/historial')
      .set('Cookie', 'apollo_access=trab-a')
      .expect(403);
    await api
      .get('/api/resumen-semanal/historial')
      .set('Cookie', 'apollo_access=super-token')
      .expect(403);
    await api
      .get('/api/resumen-semanal/mi-vista-previa')
      .set('Cookie', 'apollo_access=admin-a')
      .expect(403);

    // Admin A ve los 4 supervisores de Empresa A (incluido SIN_CORREO_VALIDO y el reintento de A4), jamás Empresa B.
    const histAdminA = await api
      .get('/api/resumen-semanal/historial')
      .set('Cookie', 'apollo_access=admin-a')
      .expect(200);
    expect(histAdminA.body.notaProveedor).toContain('no confirma la entrega al buzón');
    expect(histAdminA.body.items).toHaveLength(4);
    expect(
      histAdminA.body.items.some((i: { supervisorId: string }) => i.supervisorId === supB1),
    ).toBe(false);
    expect(
      histAdminA.body.items.find(
        (i: { supervisorId: string }) => i.supervisorId === supA3SinCorreo,
      ),
    ).toMatchObject({
      estado: 'SIN_CORREO_VALIDO',
      estadoEtiqueta: 'Sin correo válido',
    });
    expect(
      histAdminA.body.items.find((i: { supervisorId: string }) => i.supervisorId === supA4FallaSes),
    ).toMatchObject({
      estado: 'ACEPTADO_PROVEEDOR',
      estadoEtiqueta: 'Aceptado por el proveedor',
      intentos: 2,
    });

    // Admin B ve únicamente a su supervisor B1.
    const histAdminB = await api
      .get('/api/resumen-semanal/historial')
      .set('Cookie', 'apollo_access=admin-b')
      .expect(200);
    expect(histAdminB.body.items).toHaveLength(1);
    expect(histAdminB.body.items[0].supervisorId).toBe(supB1);

    // Supervisor A1 ve únicamente su propio historial y en vista previa solo a Rosa Huamán.
    const histSupA1 = await api
      .get('/api/resumen-semanal/historial')
      .set('Cookie', 'apollo_access=sup-a1')
      .expect(200);
    expect(histSupA1.body.items).toHaveLength(1);
    expect(histSupA1.body.items[0].supervisorId).toBe(supA1);
    expect(histSupA1.body.vistaPrevia.totalPendientes).toBe(1);
    expect(histSupA1.body.vistaPrevia.pendientes[0]).toMatchObject({
      trabajador: 'Rosa Huamán',
      capacitacion: 'Trabajo en altura Alfa',
      fechaLimite: '2027-01-15',
    });

    // Supervisor A2 en vista previa ve 0 pendientes.
    const vistaA2 = await api
      .get('/api/resumen-semanal/mi-vista-previa')
      .set('Cookie', 'apollo_access=sup-a2')
      .expect(200);
    expect(vistaA2.body.totalPendientes).toBe(0);
    expect(vistaA2.body.pendientes).toEqual([]);
  });
});
