import { randomUUID } from 'node:crypto';
import { identidadVerificada } from '../certificados/emision';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { sembrarDemo } from './seed-demo';

// HT-28 / APO-449: PostgreSQL real con el rol RLS. Todo se revierte incluso si
// aparecen certificados o eventos inmutables; nunca se limpia una demo existente.
describe('HT-28: seed de demostración (PostgreSQL RLS)', () => {
  jest.setTimeout(120_000);
  const empresaId = '34ad882a-67e1-4e50-9407-000000000001';
  const operarioId = '34ad882a-67e1-4e50-9407-000000000007';
  const tecnicoId = '34ad882a-67e1-4e50-9407-000000000008';
  let db: PrismaService;
  let urlAnterior: string | undefined;
  class Deshacer extends Error {}

  beforeAll(() => {
    if (!process.env.RLS_TEST_DATABASE_URL)
      throw new Error('RLS_TEST_DATABASE_URL is required for this integration test.');
    urlAnterior = process.env.DATABASE_URL;
    process.env.DATABASE_URL = process.env.RLS_TEST_DATABASE_URL;
    db = new PrismaService();
  });

  afterAll(async () => {
    await db?.$disconnect();
    if (urlAnterior === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = urlAnterior;
  });

  async function pruebaAislada(prueba: (tx: Prisma.TransactionClient) => Promise<void>) {
    await expect(
      db.withTenantContext(empresaId, true, () =>
        db.$transaction(async (tx) => {
          const existente = await tx.empresa.findFirst({
            where: { OR: [{ id: empresaId }, { subdominio: 'minera-demo' }] },
          });
          if (existente) throw new Error('Usa una base RLS de pruebas sin minera-demo existente.');
          await prueba(tx);
          throw new Deshacer();
        }),
      ),
    ).rejects.toBeInstanceOf(Deshacer);
  }

  const comprobarBase = async (tx: Prisma.TransactionClient) => {
    expect(await tx.empresa.count({ where: { id: empresaId } })).toBe(1);
    expect(await tx.sede.count({ where: { empresaId } })).toBe(2);
    expect(await tx.usuario.count({ where: { empresaId } })).toBe(3);
    expect(await tx.capacitacion.count({ where: { empresaId, estado: 'PUBLISHED' } })).toBe(2);
    expect(await tx.capsula.count({ where: { empresaId } })).toBe(13);
    expect(await tx.capsula.count({ where: { empresaId, tipo: 'JUEGO' } })).toBe(11);
    expect(await tx.asignacionTrabajador.count({ where: { empresaId } })).toBe(4);
    expect(await identidadVerificada(tx, empresaId, operarioId)).toMatchObject({
      nombreCompleto: 'Operario Ficticio DEMO',
      tipoDocumento: 'DNI',
      numeroDocumento: '00000000',
    });
    expect(await identidadVerificada(tx, empresaId, tecnicoId)).toBeNull();
  };

  it('CA-01/CA-02: crea y restaura dos veces sin duplicados; verificación ficticia idempotente', () =>
    pruebaAislada(async (tx) => {
      const a = await sembrarDemo(db);
      await comprobarBase(tx);
      const b = await sembrarDemo(db);
      expect(b.cursos).toEqual(a.cursos);
      await comprobarBase(tx);
      expect(
        await tx.verificacionIdentidad.count({ where: { empresaId, usuarioId: operarioId } }),
      ).toBe(1);
    }));

  it('DEF-5019: restaura con partidas temporizadas sin responder y respondidas (cápsulas 6 y 10)', () =>
    pruebaAislada(async (tx) => {
      const { cursos } = await sembrarDemo(db);
      const capacitacionId = cursos[0].id;
      const capsulas = await tx.capsula.findMany({
        where: { empresaId, capacitacionId, orden: { in: [6, 10] } },
        orderBy: { orden: 'asc' },
        include: { revisionesJuego: { where: { estado: 'PUBLISHED' } } },
      });
      expect(capsulas).toHaveLength(2);
      for (const [indice, capsula] of capsulas.entries()) {
        const revision = capsula.revisionesJuego[0];
        expect(revision).toBeDefined();
        await tx.sesionJuegoTemporizado.create({
          data: {
            empresaId,
            usuarioId: tecnicoId,
            revisionId: revision.id,
            ciclo: 'demo-test',
            payload: revision.contenido as Prisma.InputJsonValue,
            respuestas: indice === 0 ? [] : [{ afirmacion: 'respuesta-demo', correcta: true }],
            venceEn: indice === 0 ? new Date(Date.now() + 20_000) : null,
          },
        });
        if (indice === 1)
          await tx.intentoJuego.create({
            data: {
              empresaId,
              usuarioId: tecnicoId,
              revisionId: revision.id,
              clave: randomUUID(),
              resultado: { puntos: 1 },
            },
          });
        await tx.avanceCapsula.create({
          data: {
            empresaId,
            usuarioId: tecnicoId,
            capacitacionId,
            capsulaId: capsula.id,
            segundoMaximo: 0,
          },
        });
      }
      await tx.avanceCapacitacion.create({
        data: {
          capacitacionId,
          usuarioId: tecnicoId,
          capsulasCompletadas: 5,
          iniciadoEn: new Date(),
        },
      });
      expect(await tx.sesionJuegoTemporizado.count({ where: { empresaId } })).toBe(2);
      await sembrarDemo(db);
      expect(await tx.sesionJuegoTemporizado.count({ where: { empresaId } })).toBe(0);
      expect(await tx.intentoJuego.count({ where: { empresaId } })).toBe(0);
      expect(await tx.avanceCapsula.count({ where: { empresaId } })).toBe(0);
      expect(await tx.avanceCapacitacion.count({ where: { capacitacionId } })).toBe(0);
      await comprobarBase(tx);
    }));

  it('un lote nuevo conserva los cursos y el avance anterior; repetirlo no duplica', () =>
    pruebaAislada(async (tx) => {
      const original = await sembrarDemo(db);
      const capacitacionId = original.cursos[0].id;
      await tx.avanceCapacitacion.create({
        data: {
          capacitacionId,
          usuarioId: tecnicoId,
          capsulasCompletadas: 1,
          iniciadoEn: new Date(),
        },
      });
      const nuevo = await sembrarDemo(db, { lote: 'qa-r2' });
      expect(nuevo.cursos.map((c) => c.id)).not.toEqual(original.cursos.map((c) => c.id));
      await sembrarDemo(db, { lote: 'qa-r2' });
      expect(await tx.capacitacion.count({ where: { empresaId, estado: 'PUBLISHED' } })).toBe(4);
      expect(await tx.capsula.count({ where: { empresaId } })).toBe(26);
      expect(await tx.asignacionTrabajador.count({ where: { empresaId } })).toBe(8);
      expect(
        await tx.avanceCapacitacion.findUnique({
          where: { usuarioId_capacitacionId: { usuarioId: tecnicoId, capacitacionId } },
        }),
      ).toMatchObject({ capsulasCompletadas: 1 });
    }));
});
