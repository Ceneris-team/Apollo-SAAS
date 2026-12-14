import type { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '../generated/prisma/client';
import { CierreCursoService, notaSobreVeinte } from './cierre-curso.service';

test('resume las evaluaciones de la empresa y pagina los resultados registrados', async () => {
  const finalizacion = new Date('2026-12-11T18:00:00.000Z');
  const agregado = jest
    .fn()
    .mockResolvedValue({ _count: { _all: 31, aprobadoEn: 20 }, _avg: { mejorNota: 14.5 } });
  const findMany = jest.fn().mockResolvedValue([
    {
      usuario: { id: 'qa', nombres: 'QA', apellidos: 'Demo', usuario: 'qa' },
      mejorNota: 16,
      intentosUsados: 1,
      completadoEn: finalizacion,
      aprobadoEn: finalizacion,
    },
  ]);
  const tx = {
    capacitacion: { findFirst: jest.fn().mockResolvedValue({ notaMinima: 11 }) },
    avanceCapacitacion: { aggregate: agregado, findMany },
  };
  const servicio = new CierreCursoService({
    $transaction: (fn: (db: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService);
  const admin = {
    id: 'admin',
    usuario: 'admin',
    rol: 'ADMINISTRADOR_EMPRESA' as const,
    empresaId: 'empresa',
    email: null,
  };
  await expect(servicio.resultados(admin, 'curso', 3, 'otra')).resolves.toEqual({
    total: 31,
    aprobados: 20,
    promedio: 14.5,
    notaMinima: 11,
    pagina: 2,
    paginas: 2,
    trabajadores: [
      {
        id: 'qa',
        nombres: 'QA',
        apellidos: 'Demo',
        usuario: 'qa',
        mejorNota: 16,
        intentosUsados: 1,
        completadoEn: finalizacion.toISOString(),
        aprobado: true,
      },
    ],
  });
  expect(tx.capacitacion.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({
      where: {
        id: 'curso',
        empresaId: 'empresa',
        OR: [{ estado: 'PUBLISHED' }, { publicadaEn: { not: null } }],
      },
    }),
  );
  expect(findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      skip: 30,
      take: 30,
      where: expect.objectContaining({
        usuario: { empresaId: 'empresa', rol: 'TRABAJADOR' },
      }),
    }),
  );
});

test('reparte veinte puntos en céntimos sin perder el residuo al subdividir', () => {
  expect(notaSobreVeinte([[true], [true], [true]])).toBe(20);
  expect(notaSobreVeinte([[true], [false], [true]])).toBe(13.33);
  expect(notaSobreVeinte([[true], [true, true, true]])).toBe(20);
  expect(notaSobreVeinte([[false], [true, false, false]])).toBe(3.34);
  expect(notaSobreVeinte(Array(17).fill([true]))).toBe(20);
  expect(notaSobreVeinte([[false], [false], [false]])).toBe(0);
});

test('solo devuelve el nombre, curso, fecha y estado en la consulta pública', async () => {
  const datos = { nombre: 'Trabajador Demo', curso: 'Bloqueo', fecha: '2026-12-11T16:00:00Z' };
  const findUnique = jest.fn().mockResolvedValue({
    certificadoDatos: { ...datos, nota: 20, dni: 'privado' },
    aprobadoEn: null,
  });
  const db = {
    withTenantContext: (_empresa: null, _plataforma: boolean, action: () => unknown) => action(),
    avanceCapacitacion: { findUnique },
  } as unknown as PrismaService;
  const servicio = new CierreCursoService(db);
  await expect(servicio.verificar('3fe3b588-9ca6-4b09-a379-876fc103eab8')).resolves.toEqual({
    ...datos,
    estado: 'Vigente',
  });
  findUnique.mockResolvedValue(null);
  await expect(servicio.verificar('3fe3b588-9ca6-4b09-a379-876fc103eab8')).rejects.toThrow(
    'Certificado no encontrado',
  );
});

test('el reintento conserva el límite usado y la reactivación restaura el cupo sin borrar el certificado', async () => {
  const anterior = {
    intentosUsados: 1,
    mejorNota: 10,
    completadoEn: new Date(),
    certificadoCodigo: 'emitido',
  };
  const tx = {
    $executeRaw: jest.fn(),
    $queryRaw: jest.fn().mockResolvedValue([{ id: 'curso' }]),
    usuario: { findFirst: jest.fn().mockResolvedValue({ puestoId: 'puesto' }) },
    capacitacion: { findFirst: jest.fn().mockResolvedValue({ intentos: 2, notaMinima: 14 }) },
    avanceCapacitacion: { findUnique: jest.fn().mockResolvedValue(anterior), upsert: jest.fn() },
  };
  const servicio = new CierreCursoService({
    $transaction: (fn: (db: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService);
  const trabajador = {
    id: 'trabajador',
    rol: 'TRABAJADOR' as const,
    empresaId: 'empresa',
    email: null,
    usuario: 'qa',
  };
  await servicio.reintentar(trabajador, 'curso');
  expect(tx.avanceCapacitacion.upsert.mock.calls[0][0].update).toEqual({
    reiniciadoEn: expect.any(Date),
    iniciadoEn: expect.any(Date),
    completadoEn: null,
    firmaCierre: null,
    capsulasCompletadas: 0,
    // HU-47: el intento nuevo no retoma el punto del anterior.
    puntoGuardado: Prisma.DbNull,
    puntoGuardadoEn: null,
  });
  tx.avanceCapacitacion.findUnique.mockResolvedValue({ ...anterior, intentosUsados: 2 });
  await expect(servicio.reintentar(trabajador, 'curso')).rejects.toThrow('otro intento');
  await servicio.reactivar(
    { ...trabajador, rol: 'ADMINISTRADOR_EMPRESA' },
    'curso',
    trabajador.id,
    'ajena',
  );
  expect(tx.usuario.findFirst).toHaveBeenLastCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({ empresaId: 'empresa' }),
    }),
  );
  expect(tx.avanceCapacitacion.upsert.mock.calls[1][0].update).toEqual({
    reiniciadoEn: expect.any(Date),
    iniciadoEn: null,
    completadoEn: null,
    firmaCierre: null,
    capsulasCompletadas: 0,
    puntoGuardado: Prisma.DbNull,
    puntoGuardadoEn: null,
    intentosUsados: 0,
    mejorNota: null,
    aprobadoEn: null,
  });
});

test('entrega la nota emitida y las firmas solo desde el documento autorizado', async () => {
  const fecha = '2026-12-11T18:00:00.000Z';
  const datos = {
    nombre: 'Trabajador Demo',
    curso: 'Bloqueo',
    fecha,
    nota: 16.75,
    firmas: [{ nombre: 'Firmante Demo', cargo: 'Responsable' }],
  };
  const findFirst = jest.fn().mockResolvedValue({
    certificadoDatos: datos,
    mejorNota: 20,
    aprobadoEn: new Date(),
  });
  const db = { avanceCapacitacion: { findFirst } } as unknown as PrismaService;
  const servicio = new CierreCursoService(db);
  const trabajador = {
    id: 'titular',
    usuario: 'qa',
    email: null,
    empresaId: 'empresa',
    rol: 'TRABAJADOR' as const,
  };
  const codigo = '3fe3b588-9ca6-4b09-a379-876fc103eab8';
  await expect(servicio.documento(trabajador, codigo)).resolves.toEqual(datos);
  expect(findFirst).toHaveBeenCalledWith(
    expect.objectContaining({
      where: {
        certificadoCodigo: codigo,
        capacitacion: { empresaId: 'empresa' },
        usuarioId: 'titular',
      },
    }),
  );
  const admin = { ...trabajador, rol: 'ADMINISTRADOR_EMPRESA' as const };
  await servicio.documento(admin, codigo);
  expect(findFirst).toHaveBeenLastCalledWith(
    expect.objectContaining({
      where: { certificadoCodigo: codigo, capacitacion: { empresaId: 'empresa' } },
    }),
  );
  findFirst.mockResolvedValue(null);
  await expect(servicio.documento({ ...trabajador, id: 'otro' }, codigo)).rejects.toThrow(
    'no encontrado',
  );
  await expect(servicio.documento({ ...trabajador, rol: 'SUPERVISOR' }, codigo)).rejects.toThrow();
});
