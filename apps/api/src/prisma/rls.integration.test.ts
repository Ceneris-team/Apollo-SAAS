import { NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { MaterialesService } from '../materiales/materiales.service';
import type { AlmacenMaterial } from '../materiales/almacen';
import type { LimitesService } from '../limites/limites.service';
import { PrismaService } from './prisma.service';
import type { UsuarioSesion } from '../auth/decoradores';

describe('PostgreSQL tenant RLS integration', () => {
  const ids = {
    empresaA: randomUUID(),
    empresaB: randomUUID(),
    usuarioA: randomUUID(),
    usuarioB: randomUUID(),
    capacitacionA: randomUUID(),
    capacitacionB: randomUUID(),
  };
  let prisma: PrismaService | undefined;
  let databaseUrlAnterior: string | undefined;

  beforeAll(async () => {
    const databaseUrl = process.env.RLS_TEST_DATABASE_URL;
    if (!databaseUrl)
      throw new Error('RLS_TEST_DATABASE_URL is required for this integration test.');
    databaseUrlAnterior = process.env.DATABASE_URL;
    process.env.DATABASE_URL = databaseUrl;
    prisma = new PrismaService();

    await prisma.withTenantContext(null, true, async () => {
      await Promise.all([
        prisma!.empresa.create({
          data: {
            id: ids.empresaA,
            razonSocial: 'Tenant RLS A',
            ruc: `20${randomUUID().replace(/\D/g, '').padEnd(9, '0').slice(0, 9)}`,
            subdominio: `rls-${ids.empresaA.slice(0, 8)}`,
          },
        }),
        prisma!.empresa.create({
          data: {
            id: ids.empresaB,
            razonSocial: 'Tenant RLS B',
            ruc: `21${randomUUID().replace(/\D/g, '').padEnd(9, '0').slice(0, 9)}`,
            subdominio: `rls-${ids.empresaB.slice(0, 8)}`,
          },
        }),
      ]);
    });

    for (const [empresaId, usuarioId, letra] of [
      [ids.empresaA, ids.usuarioA, 'A'],
      [ids.empresaB, ids.usuarioB, 'B'],
    ] as const) {
      await prisma.withTenantContext(empresaId, false, () =>
        prisma!.usuario.create({
          data: {
            id: usuarioId,
            empresaId,
            nombres: `Usuario ${letra}`,
            apellidos: 'RLS',
            usuario: `rls-${usuarioId.slice(0, 8)}`,
            passwordHash: 'no-se-utiliza',
            rol: 'ADMINISTRADOR_EMPRESA',
          },
        }),
      );
    }

    for (const [empresaId, usuarioId, capacitacionId, letra] of [
      [ids.empresaA, ids.usuarioA, ids.capacitacionA, 'A'],
      [ids.empresaB, ids.usuarioB, ids.capacitacionB, 'B'],
    ] as const) {
      await prisma.withTenantContext(empresaId, false, () =>
        prisma!.capacitacion.create({
          data: {
            id: capacitacionId,
            empresaId,
            creadoPorId: usuarioId,
            titulo: `Capacitación ${letra}`,
            descripcion: 'Registro de prueba RLS',
            categoria: 'Integración',
            duracionMinutos: 1,
            intentos: 1,
          },
        }),
      );
      await prisma.withTenantContext(empresaId, false, () =>
        prisma!.usoIaModelo.create({
          data: {
            empresaId,
            capacitacionId,
            usuarioId,
            proveedor: 'bedrock',
            modelo: 'test-model',
            operacion: 'TEST',
            tokensEntrada: 10,
            tokensSalida: 5,
            costoUsd: '0.000001',
          },
        }),
      );
    }
  });

  afterAll(async () => {
    const db = prisma;
    if (db) {
      await db.withTenantContext(null, true, async () => {
        await db.usoIaModelo.deleteMany({
          where: { empresaId: { in: [ids.empresaA, ids.empresaB] } },
        });
        await db.pregunta.deleteMany({
          where: { empresaId: { in: [ids.empresaA, ids.empresaB] } },
        });
        await db.capsula.deleteMany({ where: { empresaId: { in: [ids.empresaA, ids.empresaB] } } });
        await db.materialCapacitacion.deleteMany({
          where: { empresaId: { in: [ids.empresaA, ids.empresaB] } },
        });
        await db.capacitacion.deleteMany({
          where: { id: { in: [ids.capacitacionA, ids.capacitacionB] } },
        });
        await db.usuario.deleteMany({ where: { id: { in: [ids.usuarioA, ids.usuarioB] } } });
        await db.empresa.deleteMany({ where: { id: { in: [ids.empresaA, ids.empresaB] } } });
      });
      await db.$disconnect();
    }
    if (databaseUrlAnterior === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = databaseUrlAnterior;
  });

  it('hides another tenant from SQL and returns 404 for its API resource', async () => {
    await prisma!.withTenantContext(ids.empresaA, false, async () => {
      const visibles = await prisma!.capacitacion.findMany({ select: { id: true } });
      expect(visibles.map(({ id }) => id)).toEqual([ids.capacitacionA]);
      const usosVisibles = await prisma!.usoIaModelo.findMany({
        select: { empresaId: true, capacitacionId: true },
      });
      expect(usosVisibles).toEqual([
        { empresaId: ids.empresaA, capacitacionId: ids.capacitacionA },
      ]);

      const directos = await prisma!.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "capacitaciones" WHERE "id" = ${ids.capacitacionB}::uuid
      `;
      expect(directos).toEqual([]);

      const servicio = new MaterialesService(prisma!, {} as AlmacenMaterial, {} as LimitesService);
      const sesion: UsuarioSesion = {
        id: ids.usuarioA,
        email: null,
        usuario: 'tenant-a',
        rol: 'ADMINISTRADOR_EMPRESA',
        empresaId: ids.empresaA,
      };
      await expect(servicio.curso(sesion, ids.capacitacionB)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  it('runs as a non-bypass role against a table forced to use RLS', async () => {
    const controles = await prisma!.$queryRaw<
      { rolbypassrls: boolean; relrowsecurity: boolean; relforcerowsecurity: boolean }[]
    >`
      SELECT r.rolbypassrls, c.relrowsecurity, c.relforcerowsecurity
      FROM pg_roles AS r
      JOIN pg_class AS c ON c.oid = 'capacitaciones'::regclass
      WHERE r.rolname = current_user
    `;
    expect(controles).toEqual([
      { rolbypassrls: false, relrowsecurity: true, relforcerowsecurity: true },
    ]);
  });

  it('forces tenant RLS on the AI usage ledger', async () => {
    const controles = await prisma!.$queryRaw<
      { rolbypassrls: boolean; relrowsecurity: boolean; relforcerowsecurity: boolean }[]
    >`
      SELECT r.rolbypassrls, c.relrowsecurity, c.relforcerowsecurity
      FROM pg_roles AS r
      JOIN pg_class AS c ON c.oid = 'usos_ia_modelo'::regclass
      WHERE r.rolname = current_user
    `;
    expect(controles).toEqual([
      { rolbypassrls: false, relrowsecurity: true, relforcerowsecurity: true },
    ]);
  });

  it('rejects writes that try to assign another tenant id', async () => {
    await expect(
      prisma!.withTenantContext(ids.empresaA, false, () =>
        prisma!.capacitacion.create({
          data: {
            empresaId: ids.empresaB,
            creadoPorId: ids.usuarioA,
            titulo: 'Escritura cruzada',
            descripcion: 'Debe ser rechazada por RLS',
            categoria: 'Integración',
            duracionMinutos: 1,
            intentos: 1,
          },
        }),
      ),
    ).rejects.toThrow();
    await expect(
      prisma!.withTenantContext(ids.empresaA, false, () =>
        prisma!.usoIaModelo.create({
          data: {
            empresaId: ids.empresaB,
            capacitacionId: ids.capacitacionB,
            usuarioId: ids.usuarioB,
            proveedor: 'bedrock',
            modelo: 'test-model',
            operacion: 'TEST',
            tokensEntrada: 1,
            tokensSalida: 1,
            costoUsd: '0.000001',
          },
        }),
      ),
    ).rejects.toThrow();
  });
});
