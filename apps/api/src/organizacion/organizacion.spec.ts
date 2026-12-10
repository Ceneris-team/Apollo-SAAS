import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { Prisma } from '../generated/prisma/client';
import { CatalogosService, MSJ_PUESTO_SIN_AREA, TipoCatalogo } from '../usuarios/catalogos';
import {
  AreasService,
  MSJ_AREA_CON_PUESTOS,
  MSJ_AREA_CON_USUARIOS,
  MSJ_AREA_DUPLICADA,
  MSJ_AREA_NO_EXISTE,
  MSJ_EDITAR_AREA_INACTIVA,
} from './areas.service';
import { ActualizarPuestoDto, GuardarPuestoDto } from './organizacion.dto';
import {
  MSJ_AREA_DEL_PUESTO_INACTIVA,
  MSJ_AREA_DEL_PUESTO_NO_EXISTE,
  MSJ_CAMBIAR_AREA_CON_TRABAJADORES,
  MSJ_PUESTO_DUPLICADO,
  MSJ_PUESTO_NO_EXISTE,
  MSJ_PUESTO_YA_INACTIVO,
  msjPuestoConTrabajadores,
  PuestosService,
} from './puestos.service';

const AREA = '22222222-2222-4222-8222-222222222222';
const OTRA_AREA = '55555555-5555-4555-8555-555555555555';
const PUESTO = '33333333-3333-4333-8333-333333333333';

const errorPrisma = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('x', {
    code,
    clientVersion: 'test',
  });

const areaBD = (extra: object = {}) => ({
  id: AREA,
  nombre: 'Producción',
  activa: true,
  creadoEn: new Date('2026-11-27T10:00:00Z'),
  _count: { puestos: 0, usuarios: 0 },
  ...extra,
});

const puestoBD = (extra: object = {}) => ({
  id: PUESTO,
  nombre: 'Operario',
  activo: true,
  creadoEn: new Date('2026-11-27T10:00:00Z'),
  area: { id: AREA, nombre: 'Producción', activa: true },
  _count: { usuarios: 0 },
  ...extra,
});

describe('GuardarPuestoDto', () => {
  const errores = (datos: object) =>
    validateSync(plainToInstance(GuardarPuestoDto, datos)).map((e) => e.property);

  it('HU-15 CA1: exige nombre y área', () => {
    expect(errores({ nombre: 'Operario', areaId: AREA })).toEqual([]);
    expect(errores({ nombre: '  ', areaId: 'x' }).sort()).toEqual(['areaId', 'nombre']);
  });
});

describe('ActualizarPuestoDto', () => {
  const errores = (datos: object) =>
    validateSync(plainToInstance(ActualizarPuestoDto, datos)).map((e) => e.property);

  it('DEF-32: areaId null responde 400 en lugar de llegar a la BD', () => {
    expect(errores({ areaId: null })).toEqual(['areaId']);
    expect(errores({ areaId: '' })).toEqual(['areaId']);
  });

  it('el área ausente se conserva', () => {
    expect(errores({ nombre: 'Operario' })).toEqual([]);
    expect(errores({ areaId: AREA })).toEqual([]);
  });
});

describe('HU-15: PuestosService', () => {
  let prisma: any;
  let service: PuestosService;

  beforeEach(() => {
    prisma = {
      area: { findFirst: jest.fn().mockResolvedValue({ activa: true }) },
      puesto: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn().mockResolvedValue(puestoBD({ activo: false })),
        create: jest.fn().mockImplementation(({ data }) => Promise.resolve(puestoBD(data))),
        update: jest.fn().mockImplementation(({ data }) => Promise.resolve(puestoBD(data))),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        delete: jest.fn().mockResolvedValue({}),
      },
      usuario: { count: jest.fn().mockResolvedValue(0) },
      $queryRaw: jest.fn().mockResolvedValue([]),
    };
    service = new PuestosService(prisma);
  });

  /** Simula el puesto existente que lee `buscar` (primera llamada a findFirst con id). */
  const existente = (extra: object = {}) =>
    prisma.puesto.findFirst.mockImplementation(({ where }) =>
      Promise.resolve(
        where.id === PUESTO
          ? {
              id: PUESTO,
              activo: true,
              areaId: AREA,
              _count: { usuarios: 0 },
              ...extra,
            }
          : null,
      ),
    );

  it('CA1: registra el puesto dentro del área elegida', async () => {
    const puesto = await service.crear('emp1', {
      nombre: 'Operario',
      areaId: AREA,
    });
    expect(prisma.puesto.create.mock.calls[0][0].data).toEqual({
      empresaId: 'emp1',
      nombre: 'Operario',
      areaId: AREA,
    });
    expect(prisma.area.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: AREA, empresaId: 'emp1' } }),
    );
    expect(puesto).toMatchObject({
      area: { id: AREA },
      disponible: true,
      usuarios: 0,
    });
  });

  it('CA1: el área debe existir en la empresa y estar activa', async () => {
    prisma.area.findFirst.mockResolvedValueOnce(null);
    await expect(service.crear('emp1', { nombre: 'X', areaId: AREA })).rejects.toThrow(
      new BadRequestException(MSJ_AREA_DEL_PUESTO_NO_EXISTE),
    );
    prisma.area.findFirst.mockResolvedValueOnce({ activa: false });
    await expect(service.crear('emp1', { nombre: 'X', areaId: AREA })).rejects.toThrow(
      MSJ_AREA_DEL_PUESTO_INACTIVA,
    );
    expect(prisma.puesto.create).not.toHaveBeenCalled();
  });

  it('no repite el nombre en la empresa (también por carrera en la BD)', async () => {
    prisma.$queryRaw.mockResolvedValueOnce([{ id: 'otro' }]);
    await expect(service.crear('emp1', { nombre: 'operario', areaId: AREA })).rejects.toThrow(
      MSJ_PUESTO_DUPLICADO,
    );
    prisma.puesto.create.mockRejectedValueOnce(errorPrisma('P2002'));
    await expect(service.crear('emp1', { nombre: 'Operario', areaId: AREA })).rejects.toThrow(
      new ConflictException(MSJ_PUESTO_DUPLICADO),
    );
  });

  it('CA2: con trabajadores asignados no se elimina', async () => {
    existente({ _count: { usuarios: 3 } });
    await expect(service.eliminar('emp1', PUESTO)).rejects.toThrow(
      new ConflictException(msjPuestoConTrabajadores(3)),
    );
    expect(prisma.puesto.delete).not.toHaveBeenCalled();
    expect(msjPuestoConTrabajadores(1)).toBe(
      'El puesto tiene 1 trabajador asignado: no se puede eliminar, solo desactivar',
    );
  });

  it('CA2: si alguien lo asigna mientras tanto, la llave foránea lo impide igual', async () => {
    existente();
    prisma.puesto.delete.mockRejectedValueOnce(errorPrisma('P2003'));
    prisma.usuario.count.mockResolvedValueOnce(1);
    await expect(service.eliminar('emp1', PUESTO)).rejects.toThrow(msjPuestoConTrabajadores(1));
  });

  it('CA2: sin trabajadores sí se elimina', async () => {
    existente();
    await service.eliminar('emp1', PUESTO);
    expect(prisma.puesto.delete).toHaveBeenCalledWith({
      where: { id: PUESTO },
    });
  });

  it('CA2: un puesto con trabajadores se puede desactivar y deja de admitir usuarios nuevos', async () => {
    existente({ _count: { usuarios: 3 } });
    const puesto = await service.cambiarActivo('emp1', PUESTO, false);
    expect(prisma.puesto.updateMany).toHaveBeenCalledWith({
      where: { id: PUESTO, empresaId: 'emp1', activo: true },
      data: { activo: false },
    });
    expect(puesto).toMatchObject({ activo: false, disponible: false });
    prisma.puesto.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.cambiarActivo('emp1', PUESTO, false)).rejects.toThrow(
      MSJ_PUESTO_YA_INACTIVO,
    );
  });

  it('no cambia de área un puesto con trabajadores', async () => {
    existente({ _count: { usuarios: 2 } });
    await expect(service.actualizar('emp1', PUESTO, { areaId: OTRA_AREA })).rejects.toThrow(
      MSJ_CAMBIAR_AREA_CON_TRABAJADORES,
    );
    expect(prisma.puesto.update).not.toHaveBeenCalled();
  });

  it('a un puesto anterior a HU-15 (sin área) sí se le asigna una aunque tenga trabajadores', async () => {
    existente({ areaId: null, _count: { usuarios: 2 } });
    await service.actualizar('emp1', PUESTO, { areaId: AREA });
    expect(prisma.puesto.update.mock.calls[0][0].data).toEqual({
      areaId: AREA,
    });
  });

  it('DEF-33: no recibe un área que dejaría a sus trabajadores con un puesto de otra área', async () => {
    existente({ areaId: null, _count: { usuarios: 2 } });
    prisma.usuario.count.mockResolvedValueOnce(1);
    await expect(service.actualizar('emp1', PUESTO, { areaId: AREA })).rejects.toThrow(
      MSJ_CAMBIAR_AREA_CON_TRABAJADORES,
    );
    expect(prisma.usuario.count).toHaveBeenCalledWith({
      where: { puestoId: PUESTO, areaId: { not: AREA } },
    });
    expect(prisma.puesto.update).not.toHaveBeenCalled();
  });

  it('DEF-31: si el área se elimina entre la validación y el guardado, responde 400 (no 500)', async () => {
    prisma.puesto.create.mockRejectedValueOnce(errorPrisma('P2003'));
    await expect(service.crear('emp1', { nombre: 'Operario', areaId: AREA })).rejects.toThrow(
      new BadRequestException(MSJ_AREA_DEL_PUESTO_NO_EXISTE),
    );
  });

  it('DEF-31: si el puesto se elimina mientras se edita o se borra dos veces, responde 404', async () => {
    existente();
    prisma.puesto.update.mockRejectedValueOnce(errorPrisma('P2025'));
    await expect(service.actualizar('emp1', PUESTO, { nombre: 'Otro' })).rejects.toThrow(
      new NotFoundException(MSJ_PUESTO_NO_EXISTE),
    );
    prisma.puesto.delete.mockRejectedValueOnce(errorPrisma('P2025'));
    await expect(service.eliminar('emp1', PUESTO)).rejects.toThrow(NotFoundException);
    prisma.puesto.findUnique.mockResolvedValueOnce(null);
    await expect(service.cambiarActivo('emp1', PUESTO, false)).rejects.toThrow(NotFoundException);
  });

  it('un puesto de otra empresa responde 404', async () => {
    await expect(service.eliminar('emp1', PUESTO)).rejects.toThrow(NotFoundException);
  });

  it('un puesto sin área o en un área inactiva no está disponible', async () => {
    prisma.puesto.findMany.mockResolvedValue([
      puestoBD({ id: 'a', nombre: 'B', area: null }),
      puestoBD({
        id: 'b',
        nombre: 'A',
        area: { id: AREA, nombre: 'P', activa: false },
      }),
    ]);
    const lista = await service.listar('emp1');
    expect(lista.map((p) => [p.nombre, p.disponible])).toEqual([
      ['A', false],
      ['B', false],
    ]);
  });
});

describe('HU-15: AreasService', () => {
  let prisma: any;
  let service: AreasService;

  beforeEach(() => {
    prisma = {
      area: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(({ data }) => Promise.resolve(areaBD(data))),
        update: jest.fn().mockImplementation(({ data }) => Promise.resolve(areaBD(data))),
        delete: jest.fn().mockResolvedValue({}),
      },
      $queryRaw: jest.fn().mockResolvedValue([]),
    };
    service = new AreasService(prisma);
  });

  it('crea el área y no repite nombres', async () => {
    await expect(service.crear('emp1', 'Producción')).resolves.toMatchObject({
      nombre: 'Producción',
      puestos: 0,
      usuarios: 0,
    });
    prisma.$queryRaw.mockResolvedValueOnce([{ id: 'otra' }]);
    await expect(service.crear('emp1', 'Produccion')).rejects.toThrow(MSJ_AREA_DUPLICADA);
    // La comparación la hace clave_catalogo() en la BD, igual que el índice único.
    const [partes, ...valores] = prisma.$queryRaw.mock.calls.at(-1);
    expect(partes.join('?')).toContain('clave_catalogo("nombre") = clave_catalogo(?)');
    expect(valores).toEqual(expect.arrayContaining(['emp1', 'Produccion']));
    prisma.area.create.mockRejectedValueOnce(errorPrisma('P2002'));
    await expect(service.crear('emp1', 'Producción')).rejects.toThrow(MSJ_AREA_DUPLICADA);
  });

  it('DEF-31: un área eliminada mientras se edita o se borra responde 404', async () => {
    prisma.area.findFirst.mockResolvedValueOnce({ id: AREA, nombre: 'P', activa: true });
    prisma.area.update.mockRejectedValueOnce(errorPrisma('P2025'));
    await expect(service.renombrar('emp1', AREA, 'Nueva')).rejects.toThrow(
      new NotFoundException(MSJ_AREA_NO_EXISTE),
    );
    prisma.area.findFirst.mockResolvedValueOnce(areaBD());
    prisma.area.delete.mockRejectedValueOnce(errorPrisma('P2025'));
    await expect(service.eliminar('emp1', AREA)).rejects.toThrow(NotFoundException);
  });

  it('un área inactiva no se edita hasta reactivarla', async () => {
    prisma.area.findFirst.mockResolvedValueOnce({
      id: AREA,
      nombre: 'P',
      activa: false,
    });
    await expect(service.renombrar('emp1', AREA, 'Nueva')).rejects.toThrow(
      MSJ_EDITAR_AREA_INACTIVA,
    );
  });

  it('con puestos o trabajadores no se elimina: solo se desactiva', async () => {
    prisma.area.findFirst.mockResolvedValueOnce(areaBD({ _count: { puestos: 2, usuarios: 0 } }));
    await expect(service.eliminar('emp1', AREA)).rejects.toThrow(MSJ_AREA_CON_PUESTOS);
    prisma.area.findFirst.mockResolvedValueOnce(areaBD({ _count: { puestos: 0, usuarios: 1 } }));
    await expect(service.eliminar('emp1', AREA)).rejects.toThrow(MSJ_AREA_CON_USUARIOS);
    expect(prisma.area.delete).not.toHaveBeenCalled();
  });

  it('un área vacía sí se elimina', async () => {
    prisma.area.findFirst.mockResolvedValueOnce(areaBD());
    await service.eliminar('emp1', AREA);
    expect(prisma.area.delete).toHaveBeenCalledWith({ where: { id: AREA } });
  });
});

describe('HU-15: catálogos para el alta de usuarios', () => {
  it('lista puestos con su área y si admiten usuarios nuevos', async () => {
    const prisma: any = {
      puesto: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'a',
            nombre: 'Operario',
            areaId: AREA,
            activo: true,
            area: { activa: true },
          },
          { id: 'b', nombre: 'Viejo', areaId: null, activo: true, area: null },
        ]),
      },
    };
    const catalogos = new CatalogosService(prisma, {} as any, {} as any);
    await expect(catalogos.listar(TipoCatalogo.puestos, 'emp1')).resolves.toEqual([
      { id: 'a', nombre: 'Operario', areaId: AREA, disponible: true },
      { id: 'b', nombre: 'Viejo', areaId: null, disponible: false },
    ]);
  });

  it('el alta rápida de un puesto exige el área', async () => {
    const puestos: any = {
      crear: jest.fn().mockResolvedValue({ id: PUESTO, nombre: 'Operario' }),
    };
    const catalogos = new CatalogosService({} as any, {} as any, puestos);
    await expect(
      catalogos.crear(TipoCatalogo.puestos, 'emp1', { nombre: 'Operario' }),
    ).rejects.toThrow(MSJ_PUESTO_SIN_AREA);
    await expect(
      catalogos.crear(TipoCatalogo.puestos, 'emp1', {
        nombre: 'Operario',
        areaId: AREA,
      }),
    ).resolves.toEqual({
      id: PUESTO,
      nombre: 'Operario',
      areaId: AREA,
      disponible: true,
    });
    expect(puestos.crear).toHaveBeenCalledWith('emp1', {
      nombre: 'Operario',
      areaId: AREA,
    });
  });
});
