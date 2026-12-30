import type { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '../generated/prisma/client';
import { CierreCursoService } from './cierre-curso.service';
import { reintentoDisponibleDesde } from './politica';

const trabajador = {
  id: 'trabajador',
  rol: 'TRABAJADOR' as const,
  empresaId: 'empresa',
  email: null,
  usuario: 'qa',
};
const admin = { ...trabajador, id: 'admin', rol: 'ADMINISTRADOR_EMPRESA' as const };

function preparar(curso: object, anterior: object | null) {
  const tx = {
    $executeRaw: jest.fn(),
    $queryRaw: jest.fn().mockResolvedValue([{ id: 'curso' }]),
    usuario: { findFirst: jest.fn().mockResolvedValue({ puestoId: 'puesto' }) },
    capacitacion: {
      findFirst: jest
        .fn()
        .mockResolvedValue({ intentos: 3, notaMinima: 14, esperaIntentosHoras: 0, ...curso }),
    },
    avanceCapacitacion: { findUnique: jest.fn().mockResolvedValue(anterior), upsert: jest.fn() },
    avanceCapsula: { deleteMany: jest.fn() },
  };
  const servicio = new CierreCursoService({
    $transaction: (fn: (db: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService);
  return { tx, servicio };
}

describe('HU-54: espera entre intentos', () => {
  it('calcula desde cuándo se puede reintentar según las horas configuradas', () => {
    const fin = new Date('2026-12-16T10:00:00Z');
    expect(reintentoDisponibleDesde(fin, 0, new Date('2026-12-16T10:30:00Z'))).toBeNull();
    expect(reintentoDisponibleDesde(fin, 2, new Date('2026-12-16T11:59:00Z'))).toEqual(
      new Date('2026-12-16T12:00:00Z'),
    );
    expect(reintentoDisponibleDesde(fin, 2, new Date('2026-12-16T12:00:00Z'))).toBeNull();
    expect(reintentoDisponibleDesde(null, 2)).toBeNull();
  });

  it('no deja empezar otro intento mientras corre la espera', async () => {
    const { tx, servicio } = preparar(
      { esperaIntentosHoras: 24 },
      { intentosUsados: 1, mejorNota: 8, completadoEn: new Date() },
    );
    await expect(servicio.reintentar(trabajador, 'curso')).rejects.toThrow(
      /Podrás empezar otro intento desde el .*[ap]\.\sm\.$/,
    );
    expect(tx.avanceCapacitacion.upsert).not.toHaveBeenCalled();
  });

  it('pasada la espera, deja empezar otro intento', async () => {
    const { tx, servicio } = preparar(
      { esperaIntentosHoras: 24 },
      { intentosUsados: 1, mejorNota: 8, completadoEn: new Date(Date.now() - 25 * 3_600_000) },
    );
    await expect(servicio.reintentar(trabajador, 'curso')).resolves.toEqual({ disponible: true });
    expect(tx.avanceCapacitacion.upsert).toHaveBeenCalled();
  });
});

describe('HU-54: número de intentos', () => {
  it('CA1: con los 3 intentos agotados no puede rendir otra vez', async () => {
    const { servicio } = preparar(
      {},
      { intentosUsados: 3, mejorNota: 8, completadoEn: new Date() },
    );
    await expect(servicio.reintentar(trabajador, 'curso')).rejects.toThrow('otro intento');
  });

  it('CA2: el administrador habilita un intento adicional y conserva la mejor nota', async () => {
    const { tx, servicio } = preparar(
      { esperaIntentosHoras: 48 },
      { intentosUsados: 3, mejorNota: 8, completadoEn: new Date() },
    );
    await expect(servicio.habilitarIntento(admin, 'curso', 'trabajador')).resolves.toEqual({
      disponible: true,
    });
    expect(tx.avanceCapacitacion.upsert.mock.calls[0][0].update).toEqual({
      reiniciadoEn: expect.any(Date),
      completadoEn: null,
      firmaCierre: null,
      capsulasCompletadas: 0,
      puntoGuardado: Prisma.DbNull,
      puntoGuardadoEn: null,
      examen: Prisma.DbNull,
      examenVenceEn: null,
      intentosUsados: 2,
    });
    expect(tx.avanceCapsula.deleteMany).toHaveBeenCalled();
  });

  it('CA2: no habilita intentos a quien aún tiene o ya aprobó', async () => {
    const conIntentos = preparar({}, { intentosUsados: 1, mejorNota: 8, completadoEn: new Date() });
    await expect(
      conIntentos.servicio.habilitarIntento(admin, 'curso', 'trabajador'),
    ).rejects.toThrow('aún tiene intentos');
    const aprobado = preparar(
      {},
      { intentosUsados: 3, mejorNota: 18, aprobadoEn: new Date(), completadoEn: new Date() },
    );
    await expect(aprobado.servicio.habilitarIntento(admin, 'curso', 'trabajador')).rejects.toThrow(
      'ya aprobó',
    );
    await expect(
      aprobado.servicio.habilitarIntento(trabajador, 'curso', 'trabajador'),
    ).rejects.toThrow();
  });
});
