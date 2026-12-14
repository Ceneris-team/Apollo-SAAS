import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import type { PrismaService } from '../../prisma/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import {
  MSJ_NO_A_SI_MISMO,
  MSJ_PUESTO_NO_EXISTE,
  MSJ_SEDE_NO_EXISTE,
  type UsuariosService,
} from '../usuarios.service';
import { CambiarPuestoMasivoDto, MAX_USUARIOS_CAMBIO } from './cambio-puesto.dto';
import {
  CambioPuestoService,
  MSJ_SIN_CAMBIOS,
  MSJ_SIN_CAMBIOS_VARIOS,
  MSJ_USUARIOS_INEXISTENTES,
} from './cambio-puesto.service';
import { type AvanceImpacto, calcularImpacto, textoAvisoCambio } from './impacto';

const avance = (capacitacionId: string, o: Partial<AvanceImpacto> = {}): AvanceImpacto => ({
  capacitacionId,
  capsulasCompletadas: 0,
  mejorNota: null,
  intentosUsados: 0,
  iniciadoEn: null,
  notaMinima: 11,
  intentos: 3,
  ...o,
});

describe('HU-16 impacto del cambio de puesto', () => {
  const antes = new Set(['a', 'b', 'c', 'd', 'comun']);
  const despues = new Set(['comun', 'x', 'y', 'aprobadaAntes']);

  it('cuenta nuevas, las que continúan, las que quedan solo para consulta y las aprobadas', () => {
    const impacto = calcularImpacto(antes, despues, [
      avance('a', { iniciadoEn: new Date() }), // en curso → solo consulta
      avance('b', { intentosUsados: 3, mejorNota: 5 }), // sin intentos → solo consulta
      avance('c', { mejorNota: 15 }), // aprobada → se conserva
      // 'd' sin avance: pendiente del puesto anterior → desaparece
      avance('comun', { capsulasCompletadas: 2 }), // en ambos → continúa
      avance('aprobadaAntes', { mejorNota: 18 }), // del puesto nuevo pero ya aprobada → no es nueva
    ]);
    expect(impacto).toEqual({ nuevas: 2, continuan: 1, soloConsulta: 2, aprobadas: 2 });
  });

  it('sin puesto anterior todo lo del nuevo puesto es nuevo', () => {
    expect(calcularImpacto(new Set(), new Set(['x', 'y']), [])).toEqual({
      nuevas: 2,
      continuan: 0,
      soloConsulta: 0,
      aprobadas: 0,
    });
  });

  it('arma el aviso para el trabajador', () => {
    const destino = { sede: 'Lima', area: 'Operaciones', puesto: 'Operador de planta' };
    expect(
      textoAvisoCambio(destino, { nuevas: 3, continuan: 0, soloConsulta: 1, aprobadas: 0 }),
    ).toEqual({
      titulo: 'Tu puesto cambió a Operador de planta',
      mensaje:
        'Ahora estás en Operaciones · Lima. Tienes 3 capacitaciones nuevas por completar. 1 capacitación en curso de tu puesto anterior queda solo para consulta.',
    });
    expect(
      textoAvisoCambio(destino, { nuevas: 0, continuan: 2, soloConsulta: 0, aprobadas: 4 }).mensaje,
    ).toBe('Ahora estás en Operaciones · Lima. No tienes capacitaciones nuevas por completar.');
  });

  it('si solo cambia la sede o el área no habla de un nuevo puesto', () => {
    const destino = { sede: 'Arequipa', area: 'Operaciones', puesto: 'Operador de planta' };
    expect(
      textoAvisoCambio(destino, { nuevas: 0, continuan: 4, soloConsulta: 0, aprobadas: 1 }, false),
    ).toEqual({
      titulo: 'Tu ubicación cambió',
      mensaje:
        'Ahora estás en Operaciones · Arequipa, como Operador de planta. Tus capacitaciones no cambian.',
    });
  });
});

describe('HU-16 CambiarPuestoMasivoDto', () => {
  const ID = '11111111-1111-4111-8111-111111111111';
  const errores = (datos: object) =>
    validateSync(plainToInstance(CambiarPuestoMasivoDto, datos)).map((e) => e.property);
  const destino = { sedeId: ID, areaId: ID, puestoId: ID };

  it('exige entre 1 y 200 usuarios distintos', () => {
    expect(errores({ ...destino, usuarioIds: [ID] })).toEqual([]);
    expect(errores({ ...destino, usuarioIds: [] })).toEqual(['usuarioIds']);
    expect(errores({ ...destino, usuarioIds: [ID, ID] })).toEqual(['usuarioIds']);
    const muchos = Array.from(
      { length: MAX_USUARIOS_CAMBIO + 1 },
      (_, i) => `11111111-1111-4111-8111-${String(i).padStart(12, '0')}`,
    );
    expect(errores({ ...destino, usuarioIds: muchos })).toEqual(['usuarioIds']);
  });
});

const EMP = 'emp1';
const ADMIN = 'admin';
const SEDE = 'sede-nueva';
const AREA = 'area-nueva';
const PUESTO = 'puesto-nuevo';
const destino = { sedeId: SEDE, areaId: AREA, puestoId: PUESTO };

function crear() {
  const usuarios = [
    { id: 'u1', activo: true, sedeId: 's0', areaId: 'a0', puestoId: 'p0' },
    { id: 'u2', activo: false, sedeId: 's0', areaId: 'a0', puestoId: 'p0' },
    { id: 'u3', activo: true, sedeId: SEDE, areaId: AREA, puestoId: PUESTO },
  ];
  const db = {
    usuario: {
      findMany: jest.fn(({ where }: { where: { id: { in: string[] } } }) =>
        Promise.resolve(usuarios.filter((u) => where.id.in.includes(u.id))),
      ),
      findFirst: jest.fn().mockResolvedValue({ id: 'u1' }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    puesto: {
      findFirst: jest.fn().mockResolvedValue({ id: PUESTO, nombre: 'Operador de planta' }),
    },
    sede: { findFirst: jest.fn().mockResolvedValue({ nombre: 'Lima' }) },
    area: { findFirst: jest.fn().mockResolvedValue({ nombre: 'Operaciones' }) },
    asignacionCapacitacion: {
      findMany: jest.fn().mockResolvedValue([
        { puestoId: 'p0', capacitacionId: 'vieja' },
        { puestoId: PUESTO, capacitacionId: 'nueva1' },
        { puestoId: PUESTO, capacitacionId: 'nueva2' },
      ]),
    },
    avanceCapacitacion: {
      findMany: jest.fn().mockResolvedValue([
        {
          usuarioId: 'u1',
          capacitacionId: 'vieja',
          capsulasCompletadas: 1,
          mejorNota: null,
          intentosUsados: 0,
          iniciadoEn: new Date(),
          capacitacion: { notaMinima: 11, intentos: 3 },
        },
      ]),
    },
    historialPuesto: { createMany: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
    notificacion: { createMany: jest.fn() },
    $queryRaw: jest.fn().mockResolvedValue([]),
    $transaction: jest.fn(),
  };
  db.$transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(db));
  const usuariosService = { validarCatalogos: jest.fn().mockResolvedValue(undefined) };
  const servicio = new CambioPuestoService(
    db as unknown as PrismaService,
    usuariosService as unknown as UsuariosService,
  );
  return { db, usuariosService, servicio };
}

describe('HU-16 CambioPuestoService', () => {
  it('CA1: cambia sede, área y puesto, deja historial y avisa al usuario', async () => {
    const { db, usuariosService, servicio } = crear();
    const r = await servicio.cambiar(EMP, ADMIN, 'u1', destino);

    expect(usuariosService.validarCatalogos).toHaveBeenCalledWith(EMP, destino);
    expect(db.usuario.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['u1'] }, empresaId: EMP },
      data: destino,
    });
    expect(db.historialPuesto.createMany.mock.calls[0][0].data).toEqual([
      {
        empresaId: EMP,
        usuarioId: 'u1',
        sedeAnteriorId: 's0',
        areaAnteriorId: 'a0',
        puestoAnteriorId: 'p0',
        sedeNuevaId: SEDE,
        areaNuevaId: AREA,
        puestoNuevoId: PUESTO,
        loteId: null,
        realizadoPorId: ADMIN,
      },
    ]);
    expect(db.notificacion.createMany.mock.calls[0][0].data).toEqual([
      expect.objectContaining({
        usuarioId: 'u1',
        tipo: 'CAMBIO_PUESTO',
        titulo: 'Tu puesto cambió a Operador de planta',
        mensaje: expect.stringContaining('Tienes 2 capacitaciones nuevas'),
      }),
    ]);
    expect(r).toMatchObject({ cambiados: 1, sinCambios: 0, nuevas: 2, soloConsulta: 1 });
  });

  it('masivo: omite a quien ya está en ese puesto, no avisa a inactivos y agrupa en un lote', async () => {
    const { db, servicio } = crear();
    const r = await servicio.cambiarVarios(EMP, ADMIN, ['u1', 'u2', 'u3'], destino);
    expect(r).toMatchObject({ cambiados: 2, sinCambios: 1 });
    const historial = db.historialPuesto.createMany.mock.calls[0][0].data;
    expect(historial.map((h: { usuarioId: string }) => h.usuarioId)).toEqual(['u1', 'u2']);
    expect(historial[0].loteId).toEqual(expect.any(String));
    expect(historial[0].loteId).toBe(historial[1].loteId);
    const avisados = db.notificacion.createMany.mock.calls[0][0].data;
    expect(avisados.map((n: { usuarioId: string }) => n.usuarioId)).toEqual(['u1']);
  });

  it('rechaza cambiar al propio administrador', async () => {
    const { db, servicio } = crear();
    await expect(servicio.cambiarVarios(EMP, ADMIN, ['u1', ADMIN], destino)).rejects.toThrow(
      new BadRequestException(MSJ_NO_A_SI_MISMO),
    );
    expect(db.usuario.updateMany).not.toHaveBeenCalled();
  });

  it('todo o nada: si un usuario no es de la empresa no cambia ninguno', async () => {
    const { db, servicio } = crear();
    await expect(servicio.cambiarVarios(EMP, ADMIN, ['u1', 'otra'], destino)).rejects.toThrow(
      new NotFoundException(MSJ_USUARIOS_INEXISTENTES),
    );
    expect(db.usuario.updateMany).not.toHaveBeenCalled();
  });

  it('sin cambios responde 409', async () => {
    const { servicio } = crear();
    await expect(servicio.cambiar(EMP, ADMIN, 'u3', destino)).rejects.toThrow(
      new ConflictException(MSJ_SIN_CAMBIOS),
    );
    await expect(servicio.cambiarVarios(EMP, ADMIN, ['u3'], destino)).rejects.toThrow(
      new ConflictException(MSJ_SIN_CAMBIOS_VARIOS),
    );
  });

  it('si el destino no cumple las reglas de HU-14/15 no se toca nada', async () => {
    const { db, usuariosService, servicio } = crear();
    usuariosService.validarCatalogos.mockRejectedValue(new BadRequestException('Puesto inactivo'));
    await expect(servicio.cambiar(EMP, ADMIN, 'u1', destino)).rejects.toThrow('Puesto inactivo');
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('DEF-31: destino eliminado tras validar → 400 con el motivo, nunca 500', async () => {
    const { db, servicio } = crear();
    db.puesto.findFirst.mockResolvedValue(null);
    await expect(servicio.cambiar(EMP, ADMIN, 'u1', destino)).rejects.toThrow(
      new BadRequestException(MSJ_PUESTO_NO_EXISTE),
    );
    db.puesto.findFirst.mockResolvedValue({ id: PUESTO, nombre: 'Operador de planta' });
    db.sede.findFirst.mockResolvedValue(null);
    await expect(servicio.cambiarVarios(EMP, ADMIN, ['u1', 'u2'], destino)).rejects.toThrow(
      new BadRequestException(MSJ_SEDE_NO_EXISTE),
    );
    expect(db.usuario.updateMany).not.toHaveBeenCalled();
  });

  it('DEF-31: el destino se elimina al guardar (FK) → 400 con el motivo', async () => {
    const { db, servicio } = crear();
    db.usuario.updateMany.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('fk', {
        code: 'P2003',
        clientVersion: 'x',
        meta: { constraint: 'usuarios_puesto_id_fkey' },
      }),
    );
    await expect(servicio.cambiar(EMP, ADMIN, 'u1', destino)).rejects.toThrow(
      new BadRequestException(MSJ_PUESTO_NO_EXISTE),
    );
  });

  it('la vista previa suma el impacto sin cambiar nada', async () => {
    const { db, servicio } = crear();
    await expect(servicio.vistaPrevia(EMP, ['u1', 'u3'], PUESTO)).resolves.toEqual({
      usuarios: 2,
      mismoPuesto: 1,
      nuevas: 2,
      continuan: 0,
      soloConsulta: 1,
      aprobadas: 0,
    });
    expect(db.usuario.updateMany).not.toHaveBeenCalled();
  });

  it('el historial es solo de usuarios de la empresa', async () => {
    const { db, servicio } = crear();
    db.usuario.findFirst.mockResolvedValue(null);
    await expect(servicio.historial(EMP, 'otra')).rejects.toThrow(NotFoundException);
  });
});
