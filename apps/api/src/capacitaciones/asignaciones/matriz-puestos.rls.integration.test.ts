import { randomUUID } from 'node:crypto';
import type { UsuarioSesion } from '../../auth/decoradores';
import { MisCapacitacionesService } from '../../mis-capacitaciones/mis-capacitaciones.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AsignacionesService } from './asignaciones.service';
import {
  consultaFormacion,
  filaFormacion,
  type FilaFormacionBD,
} from '../../espacios/reportes-formacion';

describe('HU-49 · Matriz de capacitaciones por puesto', () => {
  const empresaId = randomUUID();
  const urlAnterior = process.env.DATABASE_URL;
  let db: PrismaService;

  beforeAll(async () => {
    if (!process.env.RLS_TEST_DATABASE_URL) throw new Error('Se requiere RLS_TEST_DATABASE_URL.');
    process.env.DATABASE_URL = process.env.RLS_TEST_DATABASE_URL;
    db = new PrismaService();
    await db.withTenantContext(null, true, () =>
      db.empresa.create({
        data: {
          id: empresaId,
          razonSocial: 'Matriz HU-49',
          subdominio: `matriz-${empresaId}`,
          ruc: '20' + empresaId.replace(/\D/g, '').padEnd(9, '0').slice(0, 9),
        },
      }),
    );
  });

  afterAll(async () => {
    try {
      if (db) {
        await db.withTenantContext(null, true, () =>
          db.empresa.deleteMany({ where: { id: empresaId } }),
        );
      }
    } finally {
      if (urlAnterior === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = urlAnterior;
      await db?.$disconnect();
    }
  });

  it('aplica la obligación al puesto y conserva el avance al quitarla y volverla a marcar', async () => {
    const matriz = new AsignacionesService(db);
    const misCapacitaciones = new MisCapacitacionesService(db);
    const revertirDatos = new Error('Revertir datos de prueba');

    await expect(
      db.withTenantContext(empresaId, false, () =>
        db.$transaction(async (tx) => {
          const area = await tx.area.create({ data: { empresaId, nombre: 'Operaciones' } });
          const puesto = await tx.puesto.create({
            data: { empresaId, areaId: area.id, nombre: 'Operador' },
          });
          const otroPuesto = await tx.puesto.create({
            data: { empresaId, areaId: area.id, nombre: 'Conductor' },
          });
          async function crearUsuario(
            usuario: string,
            rol: UsuarioSesion['rol'],
            puestoId?: string,
          ): Promise<UsuarioSesion> {
            return tx.usuario.create({
              data: {
                empresaId,
                usuario,
                rol,
                puestoId,
                areaId: puestoId ? area.id : undefined,
                creadoEn: new Date('2026-11-01T12:00:00Z'),
                nombres: usuario,
                apellidos: 'Pruebas',
                passwordHash: 'usuario de prueba sin inicio de sesión',
              },
              select: { id: true, usuario: true, rol: true, empresaId: true, email: true },
            });
          }
          const admin = await crearUsuario('admin', 'ADMINISTRADOR_EMPRESA');
          const ana = await crearUsuario('ana', 'TRABAJADOR', puesto.id);
          const luis = await crearUsuario('luis', 'TRABAJADOR', puesto.id);
          const elena = await crearUsuario('elena', 'TRABAJADOR', otroPuesto.id);
          const datosCurso = {
            empresaId,
            creadoPorId: admin.id,
            descripcion: 'Capacitación de prueba',
            categoria: 'Seguridad',
            duracionMinutos: 10,
            intentos: 3,
          };
          const curso = await tx.capacitacion.create({
            data: {
              ...datosCurso,
              titulo: 'Uso de EPP',
              estado: 'PUBLISHED',
              publicadaEn: new Date(),
              publicadaPorId: admin.id,
            },
          });
          const borrador = await tx.capacitacion.create({
            data: { ...datosCurso, titulo: 'Borrador' },
          });
          expect((await matriz.listarMatriz(admin)).capacitaciones).toEqual([
            { id: curso.id, titulo: curso.titulo },
          ]);

          const casilla = { puestoId: puesto.id, capacitacionId: curso.id, obligatoria: true };
          await expect(
            matriz.guardarMatriz(admin, {
              cambios: [casilla, { ...casilla, capacitacionId: borrador.id }],
            }),
          ).rejects.toThrow('Solo se pueden modificar capacitaciones publicadas');
          expect((await misCapacitaciones.listar(ana)).capacitaciones).toEqual([]);

          await matriz.guardarMatriz(admin, { cambios: [casilla] });
          for (const trabajador of [ana, luis]) {
            expect((await misCapacitaciones.listar(trabajador)).capacitaciones).toMatchObject([
              { id: curso.id, obligatoria: true, estado: 'PENDIENTE' },
            ]);
          }
          expect((await misCapacitaciones.listar(elena)).capacitaciones).toEqual([]);

          const avance = await tx.avanceCapacitacion.create({
            data: { usuarioId: ana.id, capacitacionId: curso.id, iniciadoEn: new Date() },
          });
          await matriz.guardarMatriz(admin, { cambios: [{ ...casilla, obligatoria: false }] });
          expect((await misCapacitaciones.listar(luis)).capacitaciones).toEqual([]);
          expect((await misCapacitaciones.listar(ana)).capacitaciones).not.toContainEqual(
            expect.objectContaining({ id: curso.id, obligatoria: true }),
          );
          expect(await tx.avanceCapacitacion.findUnique({ where: { id: avance.id } })).toEqual(
            avance,
          );

          await matriz.guardarMatriz(admin, { cambios: [casilla] });
          expect((await misCapacitaciones.listar(ana)).capacitaciones).toMatchObject([
            { id: curso.id, obligatoria: true, estado: 'EN_CURSO' },
          ]);

          // Reportes no dependen de que el trabajador ya haya iniciado el curso.
          // Ana recibe la misma capacitación dos veces (puesto y directa); Luis
          // continúa sin avance y Elena solo tiene una asignación directa.
          await tx.capacitacion.update({
            where: { id: curso.id },
            data: { fechaLimite: new Date('2026-12-16') },
          });
          await tx.asignacionCapacitacion.update({
            where: { capacitacionId_puestoId: { capacitacionId: curso.id, puestoId: puesto.id } },
            data: { fechaLimite: new Date('2026-12-15') },
          });
          await tx.asignacionTrabajador.createMany({
            data: [ana, elena].map(({ id }) => ({
              empresaId,
              capacitacionId: curso.id,
              usuarioId: id,
            })),
          });
          const hoy = '2026-12-17';
          const filas = await tx.$queryRaw<FilaFormacionBD[]>(
            consultaFormacion({ empresaId }, hoy, 1, 25, true),
          );
          const reporte = filas.map((fila) => filaFormacion(fila, hoy));
          expect(reporte).toHaveLength(3);
          expect(reporte).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                trabajador: 'ana Pruebas',
                estado: 'EN_CURSO',
                urgencia: 'VENCIDA',
                fechaLimite: '2026-12-15',
              }),
              expect.objectContaining({
                trabajador: 'luis Pruebas',
                estado: 'PENDIENTE',
                avance: 0,
                nota: null,
                urgencia: 'VENCIDA',
                fechaLimite: '2026-12-15',
              }),
              expect.objectContaining({
                trabajador: 'elena Pruebas',
                estado: 'PENDIENTE',
                avance: 0,
                urgencia: 'VENCIDA',
                fechaLimite: '2026-12-16',
              }),
            ]),
          );
          expect(
            (await misCapacitaciones.listar(luis, new Date('2026-12-17T12:00:00Z'))).capacitaciones,
          ).toMatchObject([
            { id: curso.id, estado: 'PENDIENTE', urgencia: 'VENCIDA', fechaLimite: '2026-12-15' },
          ]);
          throw revertirDatos;
        }),
      ),
    ).rejects.toBe(revertirDatos);
  });

  it('DEF-209: reporta el plazo vencido en Lima sin adelantarse ni atrasarse por la hora de ingreso', async () => {
    const matriz = new AsignacionesService(db);
    const revertirDatos = new Error('Revertir datos DEF-209');

    await expect(
      db.withTenantContext(empresaId, false, () =>
        db.$transaction(async (tx) => {
          const area = await tx.area.create({ data: { empresaId, nombre: 'Operaciones DEF-209' } });
          const puesto = await tx.puesto.create({
            data: { empresaId, areaId: area.id, nombre: 'Operador DEF-209' },
          });
          const admin = await tx.usuario.create({
            data: {
              empresaId,
              usuario: `admin-def209-${randomUUID().slice(0, 8)}`,
              rol: 'ADMINISTRADOR_EMPRESA',
              nombres: 'Admin',
              apellidos: 'DEF-209',
              passwordHash: 'usuario de prueba',
            },
            select: { id: true, usuario: true, rol: true, empresaId: true, email: true },
          });
          const datosBase = {
            empresaId,
            creadoPorId: admin.id,
            descripcion: 'Prueba de zona horaria',
            categoria: 'Seguridad',
            duracionMinutos: 10,
            intentos: 3,
          };
          const curso22 = await tx.capacitacion.create({
            data: {
              ...datosBase,
              titulo: 'Curso vence 22/12',
              estado: 'PUBLISHED',
              fechaLimite: new Date('2026-12-22T00:00:00Z'),
              publicadaEn: new Date('2026-12-20T12:00:00Z'),
              publicadaPorId: admin.id,
            },
          });
          const curso10 = await tx.capacitacion.create({
            data: {
              ...datosBase,
              titulo: 'Curso venció antes del ingreso',
              estado: 'PUBLISHED',
              fechaLimite: new Date('2026-12-10T00:00:00Z'),
              publicadaEn: new Date('2026-12-09T12:00:00Z'),
              publicadaPorId: admin.id,
            },
          });

          await matriz.guardarMatriz(admin, {
            cambios: [
              { puestoId: puesto.id, capacitacionId: curso22.id, obligatoria: true },
              { puestoId: puesto.id, capacitacionId: curso10.id, obligatoria: true },
            ],
          });

          const ingresos = [
            ['10:00 Lima', new Date('2026-12-22T15:00:00Z')],
            ['13:59 Lima', new Date('2026-12-22T18:59:00Z')],
            ['14:00 Lima', new Date('2026-12-22T19:00:00Z')],
            ['15:00 Lima', new Date('2026-12-22T20:00:00Z')],
            ['20:00 Lima', new Date('2026-12-23T01:00:00Z')],
            ['23/12 00:30 Lima', new Date('2026-12-23T05:30:00Z')],
          ] as const;
          const trabajadores: Array<UsuarioSesion & { nombres: string; apellidos: string }> = [];
          for (const [nombre, creadoEn] of ingresos) {
            trabajadores.push(
              await tx.usuario.create({
                data: {
                  empresaId,
                  usuario: `def209-${nombre.replace(/[^a-zA-Z0-9]/g, '-').slice(0, 20)}-${randomUUID().slice(0, 6)}`,
                  rol: 'TRABAJADOR',
                  puestoId: puesto.id,
                  areaId: area.id,
                  creadoEn,
                  nombres: nombre,
                  apellidos: 'Pruebas',
                  passwordHash: 'usuario de prueba',
                },
                select: {
                  id: true,
                  usuario: true,
                  rol: true,
                  empresaId: true,
                  email: true,
                  nombres: true,
                  apellidos: true,
                },
              }),
            );
          }

          const filas = await tx.$queryRaw<FilaFormacionBD[]>(
            consultaFormacion({ empresaId }, '2026-12-23', 1, 25, true),
          );
          const reporte = filas
            .filter((fila) => fila.capacitacion === curso22.titulo)
            .map((fila) => filaFormacion(fila, '2026-12-23'));

          for (const trabajador of trabajadores.slice(0, 5)) {
            expect(reporte).toEqual(
              expect.arrayContaining([
                expect.objectContaining({
                  trabajador: `${trabajador.nombres ?? ''} Pruebas`,
                  fechaLimite: '2026-12-22',
                  estado: 'PENDIENTE',
                  urgencia: 'VENCIDA',
                }),
              ]),
            );
          }
          expect(reporte).not.toEqual(
            expect.arrayContaining([
              expect.objectContaining({ trabajador: '23/12 00:30 Lima Pruebas' }),
            ]),
          );

          const reporteCurso10 = filas
            .filter((fila) => fila.capacitacion === curso10.titulo)
            .map((fila) => filaFormacion(fila, '2026-12-23'));
          expect(reporteCurso10).toEqual([]);

          throw revertirDatos;
        }),
      ),
    ).rejects.toBe(revertirDatos);
  });
});
