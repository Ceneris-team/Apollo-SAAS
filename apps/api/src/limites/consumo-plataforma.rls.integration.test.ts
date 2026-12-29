import { randomUUID } from 'node:crypto';
import { ConsumoPlataformaService } from './consumo-plataforma.service';
import { PrismaService } from '../prisma/prisma.service';

describe('HU-04 consumo histórico de almacenamiento (RLS)', () => {
  jest.setTimeout(30_000);
  const empresaId = randomUUID();
  const usuarioId = randomUUID();
  const cursoId = randomUUID();
  const urlAnterior = process.env.DATABASE_URL;
  let db: PrismaService;

  beforeAll(async () => {
    if (!process.env.RLS_TEST_DATABASE_URL) throw new Error('Se requiere RLS_TEST_DATABASE_URL.');
    process.env.DATABASE_URL = process.env.RLS_TEST_DATABASE_URL;
    db = new PrismaService();

    await db.withTenantContext(null, true, async () => {
      await db.empresa.create({
        data: {
          id: empresaId,
          razonSocial: 'Consumo histórico',
          subdominio: `consumo-${empresaId.slice(0, 8)}`,
          ruc: '20' + empresaId.replace(/\D/g, '').padEnd(9, '0').slice(0, 9),
        },
      });
      await db.usuario.create({
        data: {
          id: usuarioId,
          empresaId,
          nombres: 'Super',
          apellidos: 'Consumo',
          usuario: `consumo-${usuarioId.slice(0, 8)}`,
          passwordHash: 'prueba',
          rol: 'SUPERADMIN',
        },
      });
      await db.capacitacion.create({
        data: {
          id: cursoId,
          empresaId,
          creadoPorId: usuarioId,
          titulo: 'Curso de consumo',
          descripcion: 'Prueba',
          categoria: 'Prueba',
          duracionMinutos: 10,
          intentos: 3,
        },
      });

      await db.materialCapacitacion.createMany({
        data: [
          {
            id: randomUUID(),
            empresaId,
            capacitacionId: cursoId,
            creadoPorId: usuarioId,
            clienteId: randomUUID(),
            nombre: 'octubre.mp4',
            extension: 'mp4',
            bytes: 2_500_000_000n,
            hashes: [],
            claveS3: `consumo/${randomUUID()}.mp4`,
            estado: 'LISTO',
            creadoEn: new Date('2026-10-10T15:00:00Z'),
            actualizadoEn: new Date('2026-10-10T15:00:00Z'),
          },
          {
            id: randomUUID(),
            empresaId,
            capacitacionId: cursoId,
            creadoPorId: usuarioId,
            clienteId: randomUUID(),
            nombre: 'diciembre.mp4',
            extension: 'mp4',
            bytes: 1_250_000_000n,
            hashes: [],
            claveS3: `consumo/${randomUUID()}.mp4`,
            estado: 'LISTO',
            creadoEn: new Date('2026-12-10T15:00:00Z'),
            actualizadoEn: new Date('2026-12-10T15:00:00Z'),
          },
          {
            id: randomUUID(),
            empresaId,
            capacitacionId: cursoId,
            creadoPorId: usuarioId,
            clienteId: randomUUID(),
            nombre: 'cancelado.mp4',
            extension: 'mp4',
            bytes: 250_000_000n,
            hashes: [],
            claveS3: `consumo/${randomUUID()}.mp4`,
            estado: 'CANCELADO',
            creadoEn: new Date('2026-10-15T15:00:00Z'),
            actualizadoEn: new Date('2026-11-15T15:00:00Z'),
          },
        ],
      });
    });
  });

  afterAll(async () => {
    if (db) {
      await db.withTenantContext(null, true, async () => {
        await db.materialCapacitacion.deleteMany({ where: { empresaId } });
        await db.capacitacion.deleteMany({ where: { id: cursoId } });
        await db.usuario.deleteMany({ where: { id: usuarioId } });
        await db.empresa.deleteMany({ where: { id: empresaId } });
      });
      await db.$disconnect();
    }
    if (urlAnterior === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = urlAnterior;
  });

  it('DEVUELVE los GB propios de cada mes y conserva el mes actual', async () => {
    const servicio = new ConsumoPlataformaService(db);
    await db.withTenantContext(null, true, async () => {
      const septiembre = await servicio.consultar('2026-09');
      const octubre = await servicio.consultar('2026-10');
      const noviembre = await servicio.consultar('2026-11');
      const diciembre = await servicio.consultar('2026-12');

      expect(septiembre.empresas.find((e) => e.empresaId === empresaId)?.almacenamientoGb).toBe(0);
      expect(octubre.empresas.find((e) => e.empresaId === empresaId)?.almacenamientoGb).toBe(2.75);
      expect(noviembre.empresas.find((e) => e.empresaId === empresaId)?.almacenamientoGb).toBe(2.5);
      expect(diciembre.empresas.find((e) => e.empresaId === empresaId)?.almacenamientoGb).toBe(
        3.75,
      );
    });
  });
});
