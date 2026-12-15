import { BadRequestException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import type { PrismaService } from '../prisma/prisma.service';
import { ActualizarLimitesDto } from './limites.dto';
import { LimitesEmpresaService, MSJ_PLAN_INEXISTENTE } from './limites-empresa.service';
import type { LimitesService } from './limites.service';
import { NotificacionesService } from './notificaciones.service';
import '../bigint-json';

const EMP = 'emp1';
const ESTANDAR = {
  id: 'ESTANDAR',
  nombre: 'Estándar',
  orden: 2,
  maxUsuarios: 250,
  maxAlmacenamientoBytes: 50_000_000_000n,
  creditosIaMensuales: 3750,
  maxSedes: 10,
  actualizadoEn: new Date(),
};

function crear() {
  const db = {
    plan: {
      findUnique: jest.fn().mockResolvedValue(ESTANDAR),
      findMany: jest.fn().mockResolvedValue([ESTANDAR]),
    },
    empresa: {
      findUnique: jest.fn().mockResolvedValue({
        id: EMP,
        planId: 'BASICO',
        limiteUsuarios: null,
        limiteAlmacenamientoBytes: null,
        limiteCreditosIa: null,
        limiteSedes: null,
      }),
      findMany: jest.fn().mockResolvedValue([
        {
          id: EMP,
          planId: 'ESTANDAR',
          limiteUsuarios: 300,
          limiteAlmacenamientoBytes: null,
          limiteCreditosIa: null,
          limiteSedes: null,
          plan: ESTANDAR,
        },
        {
          id: 'emp2',
          planId: 'ESTANDAR',
          limiteUsuarios: null,
          limiteAlmacenamientoBytes: null,
          limiteCreditosIa: null,
          limiteSedes: null,
          plan: ESTANDAR,
        },
      ]),
      update: jest.fn(),
    },
    sede: { groupBy: jest.fn().mockResolvedValue([{ empresaId: EMP, _count: { _all: 4 } }]) },
    usuario: { groupBy: jest.fn().mockResolvedValue([{ empresaId: EMP, _count: { _all: 240 } }]) },
    movimientoCreditosIa: {
      groupBy: jest.fn().mockResolvedValue([{ empresaId: EMP, _sum: { creditos: 100 } }]),
    },
    configuracionIa: { findUnique: jest.fn().mockResolvedValue({ periodo: 'MENSUAL' }) },
    cambioLimitesEmpresa: { create: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
    $queryRaw: jest.fn().mockResolvedValue([{ empresa_id: EMP, bytes: 2_000_000_000n }]),
    $transaction: jest.fn(),
  };
  db.$transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(db));
  const estado = (recurso: string) => ({
    recurso,
    uso: 10n,
    limite: 100n,
    ciclo: '100',
    plan: 'Estándar',
    periodo: recurso === 'CREDITOS_IA' ? '2026-12' : undefined,
  });
  const limites = {
    estado: jest.fn((_db: unknown, _e: string, recurso: string) =>
      Promise.resolve(estado(recurso)),
    ),
    avisar: jest.fn(),
  };
  const servicio = new LimitesEmpresaService(
    db as unknown as PrismaService,
    limites as unknown as LimitesService,
  );
  return { db, limites, servicio };
}

const cuerpo = {
  planId: 'ESTANDAR',
  limiteUsuarios: 300,
  limiteAlmacenamientoBytes: null,
  limiteCreditosIa: null,
};

describe('HU-03 LimitesEmpresaService (APO-15)', () => {
  it('resume el uso de todas las empresas con la excepción o el valor del plan', async () => {
    const { servicio } = crear();
    const [a, b] = await servicio.usoEmpresas();
    expect(a).toEqual({
      empresaId: EMP,
      planId: 'ESTANDAR',
      plan: 'Estándar',
      personalizado: true,
      recursos: [
        { recurso: 'USUARIOS', uso: 240, limite: 300 },
        { recurso: 'ALMACENAMIENTO', uso: 2_000_000_000, limite: 50_000_000_000 },
        { recurso: 'CREDITOS_IA', uso: 100, limite: 3750 },
        { recurso: 'SEDES', uso: 4, limite: 10 },
      ],
    });
    expect(b.personalizado).toBe(false);
    expect(b.recursos.map((r) => r.uso)).toEqual([0, 0, 0, 0]);
  });

  it('CA1: guarda plan y excepciones, deja historial y reevalúa los avisos', async () => {
    const { db, limites, servicio } = crear();
    await servicio.actualizar(EMP, cuerpo, 'superadmin');
    expect(db.empresa.update).toHaveBeenCalledWith({
      where: { id: EMP },
      data: {
        planId: 'ESTANDAR',
        limiteUsuarios: 300,
        limiteAlmacenamientoBytes: null,
        limiteCreditosIa: null,
        limiteSedes: null,
      },
    });
    expect(db.cambioLimitesEmpresa.create.mock.calls[0][0].data).toMatchObject({
      empresaId: EMP,
      planAnteriorId: 'BASICO',
      planNuevoId: 'ESTANDAR',
      anterior: { limiteUsuarios: null },
      nuevo: { limiteUsuarios: 300 },
      realizadoPorId: 'superadmin',
    });
    expect(limites.avisar).toHaveBeenCalledTimes(4);
  });

  it('DEF-59: guarda la excepción de sedes; sin el campo conserva la actual', async () => {
    const { db, servicio } = crear();
    await servicio.actualizar(EMP, { ...cuerpo, limiteSedes: 25 }, 'superadmin');
    expect(db.empresa.update.mock.calls[0][0].data.limiteSedes).toBe(25);

    db.empresa.update.mockClear();
    db.empresa.findUnique.mockResolvedValue({
      id: EMP,
      planId: 'ESTANDAR',
      limiteUsuarios: 300,
      limiteAlmacenamientoBytes: null,
      limiteCreditosIa: null,
      limiteSedes: 25,
    });
    await servicio.actualizar(EMP, cuerpo, 'superadmin');
    expect(db.empresa.update).not.toHaveBeenCalled();
  });

  it('sin cambios no escribe historial ni avisa', async () => {
    const { db, limites, servicio } = crear();
    db.empresa.findUnique.mockResolvedValue({
      id: EMP,
      planId: 'ESTANDAR',
      limiteUsuarios: 300,
      limiteAlmacenamientoBytes: null,
      limiteCreditosIa: null,
    });
    await servicio.actualizar(EMP, cuerpo, 'superadmin');
    expect(db.empresa.update).not.toHaveBeenCalled();
    expect(db.cambioLimitesEmpresa.create).not.toHaveBeenCalled();
    expect(limites.avisar).not.toHaveBeenCalled();
  });

  it('rechaza un plan inexistente y una empresa inexistente', async () => {
    const { db, servicio } = crear();
    db.plan.findUnique.mockResolvedValueOnce(null);
    await expect(servicio.actualizar(EMP, { ...cuerpo, planId: 'ORO' }, 'sa')).rejects.toThrow(
      new BadRequestException(MSJ_PLAN_INEXISTENTE),
    );
    db.empresa.findUnique.mockResolvedValue(null);
    await expect(servicio.detalle(EMP)).rejects.toThrow(NotFoundException);
  });

  it('el detalle se puede serializar a JSON (bytes como número)', async () => {
    const { servicio } = crear();
    const d = await servicio.detalle(EMP);
    const json = JSON.parse(JSON.stringify(d));
    expect(json.planes[0].maxAlmacenamientoBytes).toBe(50_000_000_000);
    expect(json.periodoCreditos).toEqual({ tipo: 'MENSUAL', periodo: '2026-12' });
  });
});

describe('ActualizarLimitesDto', () => {
  const errores = (datos: object) =>
    validateSync(plainToInstance(ActualizarLimitesDto, datos)).map((e) => e.property);

  it('acepta null (usar el plan) y números válidos', () => {
    expect(errores(cuerpo)).toEqual([]);
  });

  it('exige cada campo y rechaza valores no válidos', () => {
    expect(errores({ planId: 'ESTANDAR' })).toEqual([
      'limiteUsuarios',
      'limiteAlmacenamientoBytes',
      'limiteCreditosIa',
    ]);
    expect(
      errores({
        ...cuerpo,
        limiteUsuarios: 0,
        limiteAlmacenamientoBytes: 1.5,
        limiteCreditosIa: -1,
      }),
    ).toEqual(['limiteUsuarios', 'limiteAlmacenamientoBytes', 'limiteCreditosIa']);
  });
});

describe('HU-03 NotificacionesService', () => {
  const db = {
    notificacion: {
      findMany: jest.fn(),
      count: jest.fn(),
      findFirst: jest.fn(),
      updateMany: jest.fn(),
    },
  };
  const servicio = new NotificacionesService(db as unknown as PrismaService);

  beforeEach(() => {
    jest.resetAllMocks();
    db.notificacion.findMany.mockResolvedValue([
      { id: 'n1', tipo: 'LIMITE_CERCANO', titulo: 't', mensaje: 'm', leidaEn: null, creadaEn: 1 },
    ]);
    db.notificacion.count.mockResolvedValue(1);
  });

  it('lista solo las del usuario con su estado de lectura', async () => {
    await expect(servicio.listar('u1')).resolves.toEqual({
      items: [
        { id: 'n1', tipo: 'LIMITE_CERCANO', titulo: 't', mensaje: 'm', leida: false, creadaEn: 1 },
      ],
      noLeidas: 1,
    });
    expect(db.notificacion.findMany.mock.calls[0][0].where).toEqual({ usuarioId: 'u1' });
  });

  it('no deja marcar la notificación de otro usuario', async () => {
    db.notificacion.findFirst.mockResolvedValue(null);
    await expect(servicio.marcarLeida('u1', 'n2')).rejects.toThrow(NotFoundException);
    expect(db.notificacion.updateMany).not.toHaveBeenCalled();
  });

  it('marca como leídas solo las propias sin leer', async () => {
    await servicio.marcarTodas('u1');
    expect(db.notificacion.updateMany.mock.calls[0][0].where).toEqual({
      usuarioId: 'u1',
      leidaEn: null,
    });
  });
});
