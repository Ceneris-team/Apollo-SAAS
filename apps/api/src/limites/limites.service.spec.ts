import { ConflictException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import type { PrismaService } from '../prisma/prisma.service';
import { CreditosIaService } from './creditos-ia.service';
import { LimitesService } from './limites.service';
import {
  CODIGO_LIMITE_ALCANZADO,
  LimiteAlcanzadoException,
  periodoIa,
  UMBRAL_BLOQUEO,
} from './politica';

const EMP = 'emp1';

function crearDb() {
  const db = {
    empresa: {
      findUniqueOrThrow: jest.fn().mockResolvedValue({
        limiteUsuarios: null,
        limiteAlmacenamientoBytes: null,
        limiteCreditosIa: null,
        plan: {
          nombre: 'Estándar',
          maxUsuarios: 250,
          maxAlmacenamientoBytes: 50_000_000_000n,
          creditosIaMensuales: 3750,
        },
      }),
    },
    usuario: {
      count: jest.fn().mockResolvedValue(100),
      findMany: jest.fn().mockResolvedValue([{ id: 'admin' }, { id: 'supervisor' }]),
    },
    materialCapacitacion: {
      aggregate: jest.fn().mockResolvedValue({ _sum: { bytes: 1_000_000 } }),
    },
    configuracionIa: { findUnique: jest.fn().mockResolvedValue({ periodo: 'MENSUAL' }) },
    costoOperacionIa: { findUnique: jest.fn().mockResolvedValue({ creditos: 10 }) },
    movimientoCreditosIa: {
      aggregate: jest.fn().mockResolvedValue({ _sum: { creditos: 0 } }),
      create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'mov', ...data })),
      findUnique: jest.fn(),
      findFirst: jest.fn().mockResolvedValue(null),
    },
    avisoLimite: {
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: 'aviso' }),
    },
    notificacion: { createMany: jest.fn().mockResolvedValue({ count: 2 }) },
    $executeRaw: jest.fn().mockResolvedValue(1),
    $transaction: jest.fn(),
  };
  db.$transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(db));
  return db;
}

describe('HU-03 LimitesService', () => {
  let db: ReturnType<typeof crearDb>;
  let limites: LimitesService;

  beforeEach(() => {
    db = crearDb();
    limites = new LimitesService(db as unknown as PrismaService);
  });

  it('CA1: lee el límite de la BD en cada acción; la excepción de la empresa gana al plan', async () => {
    const e1 = await limites.estado(db as never, EMP, 'USUARIOS');
    expect(e1).toMatchObject({ uso: 100n, limite: 250n, ciclo: '250', plan: 'Estándar' });
    expect(db.usuario.count).toHaveBeenCalledWith({ where: { empresaId: EMP, activo: true } });

    db.empresa.findUniqueOrThrow.mockResolvedValueOnce({
      ...(await db.empresa.findUniqueOrThrow()),
      limiteUsuarios: 120,
    });
    const e2 = await limites.estado(db as never, EMP, 'USUARIOS');
    expect(e2.limite).toBe(120n);
  });

  it('el almacenamiento suma los materiales de la empresa, salvo los cancelados', async () => {
    const e = await limites.estado(db as never, EMP, 'ALMACENAMIENTO');
    expect(e).toMatchObject({ uso: 1_000_000n, limite: 50_000_000_000n });
    expect(db.materialCapacitacion.aggregate).toHaveBeenCalledWith({
      where: { capacitacion: { empresaId: EMP }, estado: { not: 'CANCELADO' } },
      _sum: { bytes: true },
    });
  });

  it('los créditos se cuentan por periodo y se prorratean si el periodo es semanal', async () => {
    db.configuracionIa.findUnique.mockResolvedValue({ periodo: 'SEMANAL' });
    db.movimientoCreditosIa.aggregate.mockResolvedValue({ _sum: { creditos: 40 } });
    const e = await limites.estado(db as never, EMP, 'CREDITOS_IA');
    const periodo = periodoIa('SEMANAL');
    expect(e).toMatchObject({ uso: 40n, limite: 875n, periodo, ciclo: `${periodo}:875` });
    expect(db.movimientoCreditosIa.aggregate.mock.calls[0][0].where).toEqual({
      empresaId: EMP,
      periodo,
    });
  });

  it('ejecuta la acción con bloqueo por empresa cuando hay cupo, sin avisar por debajo del 80 %', async () => {
    const accion = jest.fn().mockResolvedValue('ok');
    await expect(limites.conLimite(EMP, 'USUARIOS', 1, accion)).resolves.toBe('ok');
    expect(db.$executeRaw).toHaveBeenCalled();
    expect(accion).toHaveBeenCalledWith(db, expect.objectContaining({ uso: 100n }));
    expect(db.avisoLimite.create).not.toHaveBeenCalled();
  });

  it('avisa a administradores y supervisores al cruzar el 80 %', async () => {
    db.usuario.count.mockResolvedValue(199);
    await limites.conLimite(EMP, 'USUARIOS', 1, jest.fn());
    expect(db.avisoLimite.create).toHaveBeenCalledWith({
      data: {
        empresaId: EMP,
        recurso: 'USUARIOS',
        umbral: 80,
        ciclo: '250',
        uso: 200n,
        limite: 250n,
      },
      select: { id: true },
    });
    expect(db.usuario.findMany).toHaveBeenCalledWith({
      where: { empresaId: EMP, activo: true, rol: { in: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'] } },
      select: { id: true },
    });
    const notificaciones = db.notificacion.createMany.mock.calls[0][0].data;
    expect(notificaciones.map((n: { usuarioId: string }) => n.usuarioId)).toEqual([
      'admin',
      'supervisor',
    ]);
    expect(notificaciones[0]).toMatchObject({ tipo: 'LIMITE_CERCANO', avisoId: 'aviso' });
  });

  it('CA2: bloquea la acción que supera el límite y avisa una vez', async () => {
    db.usuario.count.mockResolvedValue(250);
    const accion = jest.fn();
    const error = await limites.conLimite(EMP, 'USUARIOS', 1, accion).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(LimiteAlcanzadoException);
    expect((error as LimiteAlcanzadoException).getResponse()).toMatchObject({
      codigo: CODIGO_LIMITE_ALCANZADO,
      recurso: 'USUARIOS',
    });
    expect(accion).not.toHaveBeenCalled();
    expect(db.avisoLimite.create.mock.calls[0][0].data).toMatchObject({ umbral: 100 });
    expect(db.notificacion.createMany.mock.calls[0][0].data[0].tipo).toBe('LIMITE_ALCANZADO');

    // Un segundo intento bloqueado no repite el aviso.
    db.avisoLimite.findUnique.mockResolvedValue({ id: 'aviso' });
    await expect(limites.conLimite(EMP, 'USUARIOS', 1, accion)).rejects.toThrow(
      LimiteAlcanzadoException,
    );
    expect(db.avisoLimite.create).toHaveBeenCalledTimes(1);
  });

  it('DEF-24: un bloqueo antes del tope no avisa «alcanzó su límite»; el tope real sí', async () => {
    // 248 de 250: una carga de 5 no cabe, pero el uso no llegó al límite.
    db.usuario.count.mockResolvedValue(248);
    await expect(limites.conLimite(EMP, 'USUARIOS', 5, jest.fn())).rejects.toThrow(
      LimiteAlcanzadoException,
    );
    expect(db.avisoLimite.create.mock.calls[0][0].data).toMatchObject({
      umbral: UMBRAL_BLOQUEO,
      uso: 248n,
      limite: 250n,
    });
    const bloqueo = db.notificacion.createMany.mock.calls[0][0].data[0];
    expect(bloqueo.tipo).toBe('LIMITE_BLOQUEO');
    expect(bloqueo.titulo).toBe('Se bloqueó una acción por falta de usuarios activos');
    expect(bloqueo.titulo).not.toMatch(/alcanzó/);

    // Después, un alta que deja el uso justo en 250 sí emite el aviso del 100 %.
    db.avisoLimite.create.mockClear();
    db.notificacion.createMany.mockClear();
    db.usuario.count.mockResolvedValue(249);
    await limites.conLimite(EMP, 'USUARIOS', 1, async () => 'ok');
    expect(db.avisoLimite.create.mock.calls[0][0].data).toMatchObject({ umbral: 100, uso: 250n });
    expect(db.notificacion.createMany.mock.calls[0][0].data[0]).toMatchObject({
      tipo: 'LIMITE_ALCANZADO',
      titulo: 'Tu empresa alcanzó su límite de usuarios activos',
    });
  });

  it('DEF-24: verificar también usa el aviso de bloqueo si el uso no llegó al tope', async () => {
    db.usuario.count.mockResolvedValue(240);
    await expect(limites.verificar(EMP, 'USUARIOS', 40)).rejects.toThrow(LimiteAlcanzadoException);
    expect(db.avisoLimite.create.mock.calls[0][0].data).toMatchObject({ umbral: UMBRAL_BLOQUEO });
  });

  it('si el límite bajó por debajo del uso, también bloquea (no borra nada)', async () => {
    db.usuario.count.mockResolvedValue(300);
    await expect(limites.conLimite(EMP, 'USUARIOS', 1, jest.fn())).rejects.toThrow(
      'alcanzó el límite de 250 usuarios',
    );
  });

  it('un fallo al avisar no hace fallar la acción principal', async () => {
    db.usuario.count.mockResolvedValue(220);
    db.avisoLimite.create.mockRejectedValue(new Error('BD caída'));
    jest.spyOn(limites['log'], 'error').mockImplementation(() => undefined);
    await expect(limites.conLimite(EMP, 'USUARIOS', 1, async () => 'ok')).resolves.toBe('ok');
  });

  it('dos avisos simultáneos: el duplicado (P2002) se ignora', async () => {
    db.usuario.count.mockResolvedValue(220);
    db.avisoLimite.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('x', { code: 'P2002', clientVersion: 'test' }),
    );
    const log = jest.spyOn(limites['log'], 'error');
    await limites.conLimite(EMP, 'USUARIOS', 1, jest.fn());
    expect(log).not.toHaveBeenCalled();
  });

  it('verificar rechaza un lote que no cabe sin ejecutar nada', async () => {
    db.usuario.count.mockResolvedValue(240);
    await expect(limites.verificar(EMP, 'USUARIOS', 40)).rejects.toThrow(
      'Esta carga crearía 40 usuarios, pero tu plan Estándar solo admite 10 más',
    );
    await expect(limites.verificar(EMP, 'USUARIOS', 10)).resolves.toMatchObject({ uso: 240n });
  });
});

describe('HU-03 CreditosIaService', () => {
  let db: ReturnType<typeof crearDb>;
  let creditos: CreditosIaService;

  beforeEach(() => {
    db = crearDb();
    const prisma = db as unknown as PrismaService;
    creditos = new CreditosIaService(prisma, new LimitesService(prisma));
  });

  it('descuenta el costo de la operación en el periodo actual', async () => {
    const mov = await creditos.consumir(EMP, 'GENERAR_PREGUNTAS', {
      usuarioId: 'u1',
      referencia: 'cap1',
      cantidad: 2,
    });
    expect(db.movimientoCreditosIa.create).toHaveBeenCalledWith({
      data: {
        empresaId: EMP,
        periodo: periodoIa('MENSUAL'),
        operacion: 'GENERAR_PREGUNTAS',
        creditos: 20,
        usuarioId: 'u1',
        referencia: 'cap1',
      },
      select: { id: true, periodo: true, creditos: true },
    });
    expect(mov).toMatchObject({ creditos: 20 });
  });

  it('bloquea si los créditos no alcanzan', async () => {
    db.movimientoCreditosIa.aggregate.mockResolvedValue({ _sum: { creditos: 3745 } });
    await expect(creditos.consumir(EMP, 'GENERAR_PREGUNTAS')).rejects.toThrow(
      'quedan 5 de 3,750 en este periodo y la operación cuesta 10',
    );
    expect(db.movimientoCreditosIa.create).not.toHaveBeenCalled();
  });

  it('devuelve los créditos de un consumo una sola vez y en su mismo periodo', async () => {
    db.movimientoCreditosIa.findUnique.mockResolvedValue({
      id: 'm1',
      empresaId: EMP,
      periodo: '2026-11',
      operacion: 'GENERAR_IMAGEN',
      creditos: 5,
      usuarioId: null,
    });
    await creditos.devolver('m1');
    expect(db.movimientoCreditosIa.create.mock.calls[0][0].data).toMatchObject({
      periodo: '2026-11',
      creditos: -5,
      referencia: 'devolucion:m1',
    });

    db.movimientoCreditosIa.findFirst.mockResolvedValue({ id: 'ya' });
    await expect(creditos.devolver('m1')).rejects.toThrow(ConflictException);
  });

  it('informa el saldo del periodo', async () => {
    db.movimientoCreditosIa.aggregate.mockResolvedValue({ _sum: { creditos: 750 } });
    await expect(creditos.saldo(EMP)).resolves.toEqual({
      periodo: periodoIa('MENSUAL'),
      limite: 3750,
      usados: 750,
      disponibles: 3000,
    });
  });
});
