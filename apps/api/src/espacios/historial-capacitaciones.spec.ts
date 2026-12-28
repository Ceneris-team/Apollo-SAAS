import type { PrismaService } from '../prisma/prisma.service';
import { historialCapacitaciones } from './historial-capacitaciones';

describe('HU-68: historial de aprobaciones', () => {
  const fecha = new Date('2026-12-15T12:00:00Z');
  const posterior = new Date('2026-12-22T12:00:00Z');
  const base = {
    id: 'curso',
    titulo: 'Curso modificado',
    notaMinima: 16,
    intentos: 3,
    _count: { capsulas: 8 },
    asignaciones: [],
    asignacionesDirectas: [],
    certificados: [],
    eventosAprendizaje: [],
    avances: [],
  };
  const avance = {
    capsulasCompletadas: 0,
    mejorNota: null,
    intentosUsados: 0,
    iniciadoEn: null,
    completadoEn: null,
    aprobadoEn: null,
    certificadoGanadoEn: null,
    certificadoGanadoNota: null,
    certificadosAnteriores: [],
  };
  const snapshot = {
    titulo: 'Curso original',
    nota: 14,
    notaMinima: 11,
    version: '1:1',
    aprobadoEn: fecha.toISOString(),
    completadoEn: fecha.toISOString(),
    iniciadoEn: '2026-12-14T12:00:00.000Z',
    asignadaEn: '2026-12-12T12:00:00.000Z',
    intentosUsados: 2,
    intentosMaximos: 3,
  };
  const prisma = {
    $transaction: jest.fn((ejecutar: (tx: unknown) => unknown) => ejecutar(prisma)),
    usuario: {
      findFirst: jest.fn().mockResolvedValue({ nombres: 'Ana', apellidos: 'Demo', puestoId: 'p' }),
    },
    capacitacion: { findMany: jest.fn() },
  };
  const ejecutar = async (curso: unknown) => {
    prisma.capacitacion.findMany.mockResolvedValueOnce([curso]);
    const resultado = await historialCapacitaciones(
      prisma as unknown as PrismaService,
      'empresa',
      'trabajador',
    );
    return resultado.capacitaciones[0];
  };

  it('DEF-5017: conserva aprobación retenida aunque el curso se reactive sin certificado', async () => {
    const resultado = await ejecutar({
      ...base,
      avances: [{ ...avance, certificadoGanadoEn: fecha, certificadoGanadoNota: 14 }],
    });
    expect(resultado).toMatchObject({
      estado: 'APROBADA',
      avance: 100,
      nota: 14,
      aprobadoEn: fecha.toISOString(),
      completadoEn: fecha.toISOString(),
      certificados: [],
    });
    expect(prisma.capacitacion.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({
          avances: expect.objectContaining({
            select: expect.objectContaining({
              certificadoGanadoEn: true,
              certificadoGanadoNota: true,
            }),
          }),
        }),
      }),
    );
  });

  it('DEF-5018: no recalifica al publicar con nota mínima más alta', async () => {
    await expect(
      ejecutar({
        ...base,
        avances: [
          { ...avance, mejorNota: 14, aprobadoEn: fecha, completadoEn: fecha, intentosUsados: 1 },
        ],
      }),
    ).resolves.toMatchObject({
      estado: 'APROBADA',
      avance: 100,
      nota: 14,
      aprobadoEn: fecha.toISOString(),
    });
  });

  it('congela título, nota, fechas e intentos de la primera aprobación y conserva las posteriores', async () => {
    const nueva = {
      ...snapshot,
      titulo: 'Curso actualizado',
      nota: 18,
      notaMinima: 16,
      version: '2:3',
      aprobadoEn: posterior.toISOString(),
      completadoEn: posterior.toISOString(),
    };
    const resultado = await ejecutar({
      ...base,
      intentos: 9,
      avances: [{ ...avance, mejorNota: 8, intentosUsados: 1, iniciadoEn: posterior }],
      eventosAprendizaje: [
        {
          id: 'nuevo',
          tipo: 'CURSO_CALIFICADO',
          ocurridoEn: posterior,
          datos: { aprobacionHistorica: nueva },
        },
        {
          id: 'original',
          tipo: 'CURSO_CALIFICADO',
          ocurridoEn: fecha,
          datos: { aprobacionHistorica: snapshot },
        },
      ],
    });
    expect(resultado).toMatchObject({
      titulo: snapshot.titulo,
      estado: 'APROBADA',
      nota: 14,
      avance: 100,
      aprobadoEn: snapshot.aprobadoEn,
      completadoEn: snapshot.completadoEn,
      iniciadoEn: snapshot.iniciadoEn,
      asignadaEn: snapshot.asignadaEn,
      intentosUsados: 2,
      intentosMaximos: 3,
      aprobaciones: [snapshot, nueva],
    });
  });

  it('recupera el título del certificado anterior y no refleja el nuevo intento', async () => {
    const resultado = await ejecutar({
      ...base,
      avances: [{ ...avance, mejorNota: 4, iniciadoEn: posterior }],
      certificados: [
        {
          codigo: 'cert',
          capacitacionTitulo: 'Título aprobado',
          nota: 18,
          aprobadoEn: fecha,
          emitidoEn: fecha,
          reemplazadoPor: null,
        },
      ],
    });
    expect(resultado).toMatchObject({
      titulo: 'Título aprobado',
      estado: 'APROBADA',
      nota: 18,
      aprobadoEn: fecha.toISOString(),
      iniciadoEn: null,
    });
  });

  it('no inventa una aprobación si se reduce la nota mínima sin haber aprobado', async () => {
    const resultado = await ejecutar({
      ...base,
      notaMinima: 11,
      avances: [
        { ...avance, mejorNota: 14, iniciadoEn: fecha, completadoEn: fecha, intentosUsados: 3 },
      ],
    });
    expect(resultado).toMatchObject({
      estado: 'DESAPROBADA',
      nota: 14,
      aprobadoEn: null,
      aprobaciones: [],
    });
  });

  it('no cuenta el snapshot de migración como un nuevo examen', async () => {
    const resultado = await ejecutar({
      ...base,
      eventosAprendizaje: [
        {
          id: 'legacy',
          tipo: 'CURSO_APROBADO_HISTORICO',
          ocurridoEn: fecha,
          datos: { aprobacionHistorica: snapshot },
        },
      ],
    });
    expect(resultado).toMatchObject({
      estado: 'APROBADA',
      nota: 14,
      evaluaciones: [],
      aprobaciones: [snapshot],
    });
  });
});
