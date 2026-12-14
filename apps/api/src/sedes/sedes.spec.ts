import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { Prisma } from '../generated/prisma/client';
import { CatalogosService, MSJ_SEDES_EN_SU_PANTALLA, TipoCatalogo } from '../usuarios/catalogos';
import { ActualizarSedeDto, GuardarSedeDto } from './sede.dto';
import {
  estadoSede,
  hoyEnPeru,
  ordenarPorNombre,
  MSJ_EDITAR_INACTIVA,
  MSJ_FECHA_INVALIDA,
  MSJ_SEDE_DUPLICADA,
  MSJ_SEDE_YA_INACTIVA,
  MSJ_VIGENCIA_INVALIDA,
  SedesService,
} from './sedes.service';

const SEDE_ID = '11111111-1111-4111-8111-111111111111';

/** LimitesService con cupo: ejecuta la acción con el mismo cliente (DEF-59). */
const limitesConCupo = (prisma: any) => ({
  conLimite: jest.fn((_e: string, _r: string, _n: number, accion: (tx: any) => unknown) =>
    accion(prisma),
  ),
});
const fecha = (texto: string) => new Date(`${texto}T00:00:00Z`);

/** Consulta de nombre ocupado (DEF-29): texto SQL y parámetros de la última llamada a $queryRaw. */
const consultaNombre = (queryRaw: jest.Mock) => {
  const [partes, ...valores] = queryRaw.mock.calls.at(-1) as [TemplateStringsArray, ...unknown[]];
  return { sql: partes.join('?'), valores };
};

const enBD = (extra: object = {}) => ({
  id: SEDE_ID,
  nombre: 'Planta Lurín',
  ubicacion: 'Av. Industrial 123, Lurín',
  vigenciaDesde: null,
  vigenciaHasta: null,
  activa: true,
  creadoEn: new Date('2026-11-27T10:00:00Z'),
  _count: { usuarios: 0 },
  ...extra,
});

describe('estadoSede', () => {
  const base = { activa: true, vigenciaDesde: null, vigenciaHasta: null };
  const hoy = '2026-11-27';

  it('sin vigencia y activa: admite usuarios', () => {
    expect(estadoSede(base, hoy)).toBe('ACTIVA');
  });

  it('desactivada a mano: INACTIVA aunque esté dentro de su vigencia', () => {
    expect(estadoSede({ ...base, activa: false }, hoy)).toBe('INACTIVA');
  });

  it('los días de inicio y fin cuentan como vigentes', () => {
    expect(estadoSede({ ...base, vigenciaDesde: fecha(hoy), vigenciaHasta: fecha(hoy) }, hoy)).toBe(
      'ACTIVA',
    );
  });

  it('PROGRAMADA antes del inicio y VENCIDA después del fin', () => {
    expect(estadoSede({ ...base, vigenciaDesde: fecha('2026-11-28') }, hoy)).toBe('PROGRAMADA');
    expect(estadoSede({ ...base, vigenciaHasta: fecha('2026-11-26') }, hoy)).toBe('VENCIDA');
  });

  it('usa la fecha de Perú (UTC-5)', () => {
    // 27/11 a las 02:00 UTC todavía es 26/11 en Lima.
    expect(hoyEnPeru(new Date('2026-11-27T02:00:00Z'))).toBe('2026-11-26');
  });
});

describe('GuardarSedeDto', () => {
  const errores = (datos: object) =>
    validateSync(plainToInstance(GuardarSedeDto, datos)).map((e) => e.property);

  it('solo el nombre es obligatorio', () => {
    expect(errores({ nombre: 'Planta Lurín' })).toEqual([]);
    expect(errores({ nombre: '   ' })).toContain('nombre');
  });

  it('acepta ubicación y fechas vacías como «sin dato»', () => {
    const dto = plainToInstance(GuardarSedeDto, {
      nombre: ' Planta   Lurín ',
      ubicacion: '  ',
      vigenciaDesde: '',
      vigenciaHasta: null,
    });
    expect(validateSync(dto)).toEqual([]);
    expect(dto).toMatchObject({
      nombre: 'Planta Lurín',
      ubicacion: null,
      vigenciaDesde: null,
      vigenciaHasta: null,
    });
  });

  it('exige fechas AAAA-MM-DD', () => {
    expect(errores({ nombre: 'X', vigenciaDesde: '27/11/2026' })).toContain('vigenciaDesde');
    expect(errores({ nombre: 'X', vigenciaHasta: '2026-13-01' })).toContain('vigenciaHasta');
  });
});

describe('HU-14: SedesService', () => {
  let prisma: any;
  let service: SedesService;

  beforeEach(() => {
    prisma = {
      sede: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
        findUniqueOrThrow: jest.fn().mockResolvedValue(enBD({ activa: false })),
        create: jest.fn().mockImplementation(({ data }) => Promise.resolve(enBD(data))),
        update: jest.fn().mockImplementation(({ data }) => Promise.resolve(enBD(data))),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $queryRaw: jest.fn().mockResolvedValue([]),
    };
    service = new SedesService(prisma, limitesConCupo(prisma) as any);
  });

  it('CA1: registra la sede en la empresa de la sesión y la devuelve para el listado', async () => {
    const sede = await service.crear('emp1', {
      nombre: 'Planta Lurín',
      ubicacion: 'Av. Industrial 123, Lurín',
      vigenciaDesde: '2026-01-01',
      vigenciaHasta: '2099-12-31',
    });
    expect(prisma.sede.create.mock.calls[0][0].data).toMatchObject({
      empresaId: 'emp1',
      nombre: 'Planta Lurín',
      vigenciaDesde: fecha('2026-01-01'),
      vigenciaHasta: fecha('2099-12-31'),
    });
    expect(sede).toMatchObject({
      vigenciaDesde: '2026-01-01',
      vigenciaHasta: '2099-12-31',
      estado: 'ACTIVA',
      usuarios: 0,
    });
  });

  it('CA1: la ubicación y la vigencia son opcionales', async () => {
    await service.crear('emp1', { nombre: 'Oficina central' });
    expect(prisma.sede.create.mock.calls[0][0].data).toMatchObject({
      ubicacion: null,
      vigenciaDesde: null,
      vigenciaHasta: null,
    });
  });

  it('CA2: no permite un nombre ya existente (sin distinguir mayúsculas, también inactivas)', async () => {
    prisma.$queryRaw.mockResolvedValue([{ id: 'otra' }]);
    await expect(service.crear('emp1', { nombre: 'planta lurín' })).rejects.toThrow(
      new ConflictException(MSJ_SEDE_DUPLICADA),
    );
    const { sql, valores } = consultaNombre(prisma.$queryRaw);
    // Sin filtro por «activa»: las inactivas también ocupan el nombre.
    expect(sql).toContain('clave_catalogo("nombre") = clave_catalogo(?)');
    expect(sql).not.toContain('activa');
    expect(valores).toEqual(expect.arrayContaining(['emp1', 'planta lurín', null]));
    expect(prisma.sede.create).not.toHaveBeenCalled();
  });

  it('CA2: si dos altas simultáneas pasan el chequeo, el índice único responde 409', async () => {
    prisma.sede.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('dup', {
        code: 'P2002',
        clientVersion: 'x',
      }),
    );
    await expect(service.crear('emp1', { nombre: 'Planta Lurín' })).rejects.toThrow(
      MSJ_SEDE_DUPLICADA,
    );
  });

  it('CA2: al editar, el nombre no puede chocar con otra sede (sí puede conservar el suyo)', async () => {
    prisma.sede.findFirst.mockResolvedValue({ id: SEDE_ID, activa: true });
    await service.actualizar('emp1', SEDE_ID, { nombre: 'Planta Lurín' });
    expect(consultaNombre(prisma.$queryRaw).valores).toEqual(
      expect.arrayContaining(['emp1', 'Planta Lurín', SEDE_ID]),
    );

    prisma.$queryRaw.mockResolvedValueOnce([{ id: 'otra' }]);
    await expect(service.actualizar('emp1', SEDE_ID, { nombre: 'Otra' })).rejects.toThrow(
      MSJ_SEDE_DUPLICADA,
    );
  });

  it('la fecha de fin no puede ser anterior a la de inicio', async () => {
    await expect(
      service.crear('emp1', {
        nombre: 'X',
        vigenciaDesde: '2026-12-01',
        vigenciaHasta: '2026-11-30',
      }),
    ).rejects.toThrow(new BadRequestException(MSJ_VIGENCIA_INVALIDA));
  });

  it('rechaza fechas que no existen', async () => {
    await expect(
      service.crear('emp1', { nombre: 'X', vigenciaDesde: '2026-02-30' }),
    ).rejects.toThrow(MSJ_FECHA_INVALIDA);
  });

  it('desactiva de forma lógica: solo cambia activa, nunca borra', async () => {
    prisma.sede.findFirst.mockResolvedValue({ id: SEDE_ID, activa: true });
    const sede = await service.cambiarActiva('emp1', SEDE_ID, false);
    expect(prisma.sede.updateMany).toHaveBeenCalledWith({
      where: { id: SEDE_ID, empresaId: 'emp1', activa: true },
      data: { activa: false },
    });
    expect(sede.estado).toBe('INACTIVA');
  });

  it('409 si ya estaba inactiva', async () => {
    prisma.sede.findFirst.mockResolvedValue({ id: SEDE_ID, activa: false });
    prisma.sede.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.cambiarActiva('emp1', SEDE_ID, false)).rejects.toThrow(
      MSJ_SEDE_YA_INACTIVA,
    );
  });

  it('una sede inactiva no recibe cambios hasta reactivarla', async () => {
    prisma.sede.findFirst.mockResolvedValue({ id: SEDE_ID, activa: false });
    await expect(service.actualizar('emp1', SEDE_ID, { nombre: 'Nuevo' })).rejects.toThrow(
      MSJ_EDITAR_INACTIVA,
    );
    expect(prisma.sede.update).not.toHaveBeenCalled();
  });

  it('no permite actuar sobre una sede de otra empresa', async () => {
    await expect(service.cambiarActiva('emp1', SEDE_ID, false)).rejects.toThrow(NotFoundException);
    expect(prisma.sede.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: SEDE_ID, empresaId: 'emp1' } }),
    );
  });

  it('DEF-59: crear ocupa un cupo de sedes activas del plan', async () => {
    const limites = limitesConCupo(prisma);
    service = new SedesService(prisma, limites as any);
    await service.crear('emp1', { nombre: 'Planta Lurín' });
    expect(limites.conLimite).toHaveBeenCalledWith('emp1', 'SEDES', 1, expect.any(Function));
    expect(prisma.sede.create).toHaveBeenCalled();
  });

  it('DEF-59: sin cupo no crea la sede (409 del límite)', async () => {
    const limites = {
      conLimite: jest.fn().mockRejectedValue(new ConflictException('límite de sedes')),
    };
    service = new SedesService(prisma, limites as any);
    await expect(service.crear('emp1', { nombre: 'Planta Lurín' })).rejects.toThrow(
      'límite de sedes',
    );
    expect(prisma.sede.create).not.toHaveBeenCalled();
  });

  it('DEF-59: reactivar pasa por el límite; desactivar no', async () => {
    const limites = limitesConCupo(prisma);
    service = new SedesService(prisma, limites as any);
    prisma.sede.findFirst.mockResolvedValue({ id: SEDE_ID, activa: true });
    await service.cambiarActiva('emp1', SEDE_ID, false);
    expect(limites.conLimite).not.toHaveBeenCalled();
    prisma.sede.findFirst.mockResolvedValue({ id: SEDE_ID, activa: false });
    await service.cambiarActiva('emp1', SEDE_ID, true);
    expect(limites.conLimite).toHaveBeenCalledWith('emp1', 'SEDES', 1, expect.any(Function));
  });

  it('lista con el estado calculado y la cantidad de usuarios', async () => {
    prisma.sede.findMany.mockResolvedValue([
      enBD({ _count: { usuarios: 4 } }),
      enBD({ id: 'b', nombre: 'Almacén', vigenciaHasta: fecha('2020-01-01') }),
    ]);
    const sedes = await service.listar('emp1');
    expect(sedes.map((s) => [s.estado, s.usuarios])).toEqual([
      ['VENCIDA', 0], // «Almacén» va antes que «Planta Lurín»
      ['ACTIVA', 4],
    ]);
    expect(prisma.sede.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { empresaId: 'emp1' } }),
    );
  });
});

describe('HU-14: catálogo de sedes para el formulario de usuario', () => {
  it('marca qué sedes admiten usuarios nuevos y ya no permite crearlas desde ahí', async () => {
    const prisma: any = {
      sede: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'a',
            nombre: 'Activa',
            activa: true,
            vigenciaDesde: null,
            vigenciaHasta: null,
          },
          {
            id: 'b',
            nombre: 'Inactiva',
            activa: false,
            vigenciaDesde: null,
            vigenciaHasta: null,
          },
        ]),
      },
    };
    const catalogos = new CatalogosService(prisma, {} as any, {} as any);
    await expect(catalogos.listar(TipoCatalogo.sedes, 'emp1')).resolves.toEqual([
      { id: 'a', nombre: 'Activa', disponible: true },
      { id: 'b', nombre: 'Inactiva', disponible: false },
    ]);
    await expect(catalogos.crear(TipoCatalogo.sedes, 'emp1', { nombre: 'Nueva' })).rejects.toThrow(
      MSJ_SEDES_EN_SU_PANTALLA,
    );
  });
});

describe('HU-14: correcciones de QA', () => {
  it('ordena en español: Ñ después de N, tildes y mayúsculas juntas', () => {
    const nombres = ordenarPorNombre(
      ['Ñaña', 'zeta', 'Nazca', 'Ácido', 'abeja', 'Sede 10', 'Sede 2'].map((nombre) => ({
        nombre,
      })),
    ).map((s) => s.nombre);
    expect(nombres).toEqual(['abeja', 'Ácido', 'Nazca', 'Ñaña', 'Sede 2', 'Sede 10', 'zeta']);
  });

  it('rechaza años fuera de 1900–9999 (Postgres no acepta el año 0)', () => {
    const errores = (datos: object) =>
      validateSync(plainToInstance(GuardarSedeDto, datos)).map((e) => e.property);
    expect(errores({ nombre: 'X', vigenciaDesde: '0000-01-01' })).toContain('vigenciaDesde');
    expect(errores({ nombre: 'X', vigenciaHasta: '1899-12-31' })).toContain('vigenciaHasta');
    expect(errores({ nombre: 'X', vigenciaHasta: '9999-12-31' })).toEqual([]);
  });

  it('la edición admite enviar solo algunos campos, pero no un nombre vacío o null', () => {
    const errores = (datos: object) =>
      validateSync(plainToInstance(ActualizarSedeDto, datos)).map((e) => e.property);
    expect(errores({ ubicacion: 'Nueva' })).toEqual([]);
    expect(errores({})).toEqual([]);
    expect(errores({ nombre: '  ' })).toContain('nombre');
    expect(errores({ nombre: null })).toContain('nombre');
  });

  describe('edición parcial', () => {
    let prisma: any;
    let service: SedesService;
    beforeEach(() => {
      prisma = {
        sede: {
          findFirst: jest.fn().mockImplementation(({ where }) =>
            Promise.resolve(
              where.id === SEDE_ID
                ? {
                    id: SEDE_ID,
                    activa: true,
                    vigenciaDesde: fecha('2026-01-01'),
                    vigenciaHasta: null,
                  }
                : null,
            ),
          ),
          update: jest.fn().mockImplementation(({ data }) => Promise.resolve(enBD(data))),
        },
      };
      service = new SedesService(prisma, limitesConCupo(prisma) as any);
    });

    it('solo actualiza los campos enviados', async () => {
      await service.actualizar('emp1', SEDE_ID, {
        ubicacion: 'Nueva dirección',
      });
      expect(prisma.sede.update.mock.calls[0][0].data).toEqual({
        ubicacion: 'Nueva dirección',
      });
    });

    it('valida una fecha de fin contra el inicio ya guardado', async () => {
      await expect(
        service.actualizar('emp1', SEDE_ID, { vigenciaHasta: '2025-12-31' }),
      ).rejects.toThrow(MSJ_VIGENCIA_INVALIDA);
      expect(prisma.sede.update).not.toHaveBeenCalled();
    });

    it('null deja vacíos la ubicación y la vigencia', async () => {
      await service.actualizar('emp1', SEDE_ID, {
        ubicacion: null,
        vigenciaDesde: null,
      });
      expect(prisma.sede.update.mock.calls[0][0].data).toEqual({
        ubicacion: null,
        vigenciaDesde: null,
      });
    });
  });
});
