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
});
