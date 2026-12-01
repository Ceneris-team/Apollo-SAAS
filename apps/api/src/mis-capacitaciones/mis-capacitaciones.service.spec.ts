import { ForbiddenException } from '@nestjs/common';
import { MisCapacitacionesService } from './mis-capacitaciones.service';
import { PrismaService } from '../prisma/prisma.service';
import type { UsuarioSesion } from '../auth/decoradores';

describe('HU44: servicio Mis capacitaciones', () => {
  const sesion: UsuarioSesion = {
    id: 'juan',
    usuario: 'juan',
    email: null,
    rol: 'TRABAJADOR',
    empresaId: 'empresa',
  };
  // 1 de diciembre de 2026, 23:30 en Lima (ya es 2 de diciembre en UTC).
  const ahora = new Date('2026-12-02T04:30:00Z');
  const cap = (id: string, extra: object = {}) => ({
    id,
    titulo: id,
    descripcion: '',
    categoria: 'SST',
    duracionMinutos: 20,
    notaMinima: 11,
    intentos: 3,
    _count: { capsulas: 4 },
    ...extra,
  });
  const dia = (iso: string) => new Date(`${iso}T00:00:00Z`);
  const db = {
    usuario: { findFirst: jest.fn() },
    asignacionCapacitacion: { findMany: jest.fn() },
    avanceCapacitacion: { findMany: jest.fn() },
  };
  let servicio: MisCapacitacionesService;
  beforeEach(() => {
    jest.clearAllMocks();
    db.usuario.findFirst.mockResolvedValue({
      nombres: 'Juan',
      puestoId: 'operario',
      puesto: { nombre: 'Operario' },
    });
    db.asignacionCapacitacion.findMany.mockResolvedValue([
      { fechaLimite: dia('2026-12-04'), capacitacion: cap('epp') },
      { fechaLimite: dia('2026-11-30'), capacitacion: cap('extintores') },
      { fechaLimite: null, capacitacion: cap('altura') },
      { fechaLimite: dia('2026-12-01'), capacitacion: cap('aprobada') },
    ]);
    db.avanceCapacitacion.findMany.mockResolvedValue([
      {
        capacitacionId: 'altura',
        capsulasCompletadas: 3,
        mejorNota: null,
        intentosUsados: 0,
        iniciadoEn: new Date(),
        aprobadoEn: null,
        actualizadoEn: new Date('2026-11-30T10:00:00Z'),
        capacitacion: cap('altura'),
      },
      {
        capacitacionId: 'aprobada',
        capsulasCompletadas: 2,
        mejorNota: 15,
        intentosUsados: 1,
        iniciadoEn: new Date(),
        aprobadoEn: new Date('2026-11-20T10:00:00Z'),
        actualizadoEn: new Date(),
        capacitacion: cap('aprobada'),
      },
      // Aprobada en un puesto anterior: se conserva como historial.
      {
        capacitacionId: 'anterior',
        capsulasCompletadas: 4,
        mejorNota: 18,
        intentosUsados: 1,
        iniciadoEn: new Date(),
        aprobadoEn: new Date('2026-06-01T10:00:00Z'),
        actualizadoEn: new Date(),
        capacitacion: cap('anterior'),
      },
      // Empezada en un puesto anterior y no aprobada: ya no le corresponde.
      {
        capacitacionId: 'abandonada',
        capsulasCompletadas: 1,
        mejorNota: null,
        intentosUsados: 0,
        iniciadoEn: new Date(),
        aprobadoEn: null,
        actualizadoEn: new Date(),
        capacitacion: cap('abandonada'),
      },
    ]);
    servicio = new MisCapacitacionesService(db as unknown as PrismaService);
  });

  it('solo atiende a trabajadores', async () => {
    await expect(
      servicio.listar({ ...sesion, rol: 'SUPERVISOR' }, ahora),
    ).rejects.toThrow(ForbiddenException);
    expect(db.usuario.findFirst).not.toHaveBeenCalled();
  });

  it('solo pide capacitaciones publicadas del puesto y la empresa del trabajador', async () => {
    await servicio.listar(sesion, ahora);
    expect(
      (
        db.asignacionCapacitacion.findMany.mock.calls[0] as [{ where: unknown }]
      )[0].where,
    ).toEqual({
      puestoId: 'operario',
      capacitacion: { empresaId: 'empresa', estado: 'PUBLISHED' },
    });
  });

  it('CA1: pendientes primero con avance y nota; luego en curso y aprobadas', async () => {
    const r = await servicio.listar(sesion, ahora);
    expect(r.capacitaciones.map((c) => [c.id, c.estado])).toEqual([
      ['extintores', 'PENDIENTE'],
      ['epp', 'PENDIENTE'],
      ['altura', 'EN_CURSO'],
      ['aprobada', 'APROBADA'],
      ['anterior', 'APROBADA'],
    ]);
    const altura = r.capacitaciones.find((c) => c.id === 'altura')!;
    expect(altura.avance).toEqual({ porcentaje: 75, completadas: 3, total: 4 });
    expect(
      r.capacitaciones.find((c) => c.id === 'aprobada')!.avance.porcentaje,
    ).toBe(100);
    expect(r.capacitaciones.find((c) => c.id === 'aprobada')!.nota).toEqual({
      mejor: 15,
      minima: 11,
      intentosUsados: 1,
      intentosMaximos: 3,
      intentosRestantes: 2,
    });
  });

  it('CA2: calcula los vencimientos con la fecha de Perú', async () => {
    const r = await servicio.listar(sesion, ahora);
    expect(r.hoy).toBe('2026-12-01');
    const por = Object.fromEntries(
      r.capacitaciones.map((c) => [c.id, [c.diasRestantes, c.urgencia]]),
    );
    expect(por).toEqual({
      extintores: [-1, 'VENCIDA'],
      epp: [3, 'PRONTO'],
      altura: [null, null],
      aprobada: [0, null],
      anterior: [null, null],
    });
    expect(r.resumen.proximoVencimiento).toEqual({
      id: 'extintores',
      titulo: 'extintores',
      diasRestantes: -1,
    });
  });

  it('conserva como historial lo aprobado en otro puesto y oculta lo no aprobado de otro puesto', async () => {
    const r = await servicio.listar(sesion, ahora);
    expect(r.capacitaciones.find((c) => c.id === 'anterior')?.historial).toBe(
      true,
    );
    expect(r.capacitaciones.some((c) => c.id === 'abandonada')).toBe(false);
  });

  it('resume y propone continuar la última en curso', async () => {
    const r = await servicio.listar(sesion, ahora);
    expect(r.resumen).toEqual(
      expect.objectContaining({
        total: 5,
        pendientes: 2,
        enCurso: 1,
        sinIntentos: 0,
        aprobadas: 2,
      }),
    );
    expect(r.continuarId).toBe('altura');
    expect(r.trabajador).toEqual({ nombres: 'Juan', puesto: 'Operario' });
  });

  it('sin puesto no consulta asignaciones y lo indica', async () => {
    db.usuario.findFirst.mockResolvedValue({
      nombres: 'Ana',
      puestoId: null,
      puesto: null,
    });
    db.avanceCapacitacion.findMany.mockResolvedValue([]);
    const r = await servicio.listar(sesion, ahora);
    expect(db.asignacionCapacitacion.findMany).not.toHaveBeenCalled();
    expect(r.sinPuesto).toBe(true);
    expect(r.capacitaciones).toEqual([]);
  });
});
