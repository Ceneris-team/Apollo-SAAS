import { NotFoundException } from '@nestjs/common';
import type { UsuarioSesion } from '../auth/decoradores';
import type { PrismaService } from '../prisma/prisma.service';
import { detallePorActividad, leerCalificacion, notaDelIntento } from './detalle-nota';
import { recalcularNotaDesdeEvento } from './nota-eventos';
import { MSJ_SIN_RESULTADO, ResultadoCursoService } from './resultado-curso.service';

const VIDEO = '00000000-0000-4000-8000-000000000001';
const JUEGO = '00000000-0000-4000-8000-000000000002';
const PANTALLA = '00000000-0000-4000-8000-000000000003';
const capsulas = [
  { id: VIDEO, tipo: 'VIDEO', titulo: 'Uso del extintor' },
  { id: JUEGO, tipo: 'JUEGO', titulo: 'Clasifica los riesgos' },
  { id: PANTALLA, tipo: 'DIAPOSITIVAS', titulo: 'Señalización' },
];

/** Datos como los guarda `finalizar` en el evento CURSO_CALIFICADO (algoritmo 2). */
function calificado(
  actividades: Record<string, boolean[]>,
  pesos: Record<string, number> | null,
  mejorNotaAnterior = 0,
) {
  return {
    algoritmo: 2,
    version: '1:1',
    intento: null,
    mejorNotaAnterior,
    aportes: Object.values(actividades).map((aciertos) => ({ aciertos })),
    actividades: Object.entries(actividades).map(([id, aciertos]) => ({ id, aciertos })),
    pesos,
    redondeo: 'DOS_DECIMALES',
  };
}

describe('HU-55: detalle de la nota por actividad', () => {
  const pesos = { [VIDEO]: 20, [JUEGO]: 30, [PANTALLA]: 10, EVALUACION: 40 };
  // El cierre agrupa primero los juegos y luego las preguntas: el detalle sigue el recorrido.
  const datos = calificado(
    {
      [JUEGO]: [true, true, false, false],
      [VIDEO]: [true, true],
      [PANTALLA]: [true],
      EVALUACION: [true, true, true, false, false],
    },
    pesos,
  );

  test('CA2: nota de 0 a 20 de cada juego, de las preguntas del video y de la evaluación', () => {
    const calificacion = leerCalificacion(datos)!;
    expect(detallePorActividad(calificacion, capsulas, new Map())).toEqual([
      {
        id: VIDEO,
        tipo: 'VIDEO',
        titulo: 'Uso del extintor',
        peso: 20,
        aciertos: 2,
        total: 2,
        nota: 20,
      },
      {
        id: JUEGO,
        tipo: 'JUEGO',
        titulo: 'Clasifica los riesgos',
        peso: 30,
        aciertos: 2,
        total: 4,
        nota: 10,
      },
      {
        id: PANTALLA,
        tipo: 'PANTALLA',
        titulo: 'Señalización',
        peso: 10,
        aciertos: 1,
        total: 1,
        nota: 20,
      },
      {
        id: 'EVALUACION',
        tipo: 'EVALUACION',
        titulo: 'Evaluación final',
        peso: 40,
        aciertos: 3,
        total: 5,
        nota: 12,
      },
    ]);
  });

  test('la nota del intento es la ponderada, sin mezclarla con la mejor nota anterior', () => {
    // 20 % × 1 + 30 % × 0,5 + 10 % × 1 + 40 % × 0,6 = 69 % → 13,8
    const calificacion = leerCalificacion({ ...datos, mejorNotaAnterior: 18 })!;
    expect(notaDelIntento(calificacion)).toBe(13.8);
    expect(recalcularNotaDesdeEvento({ ...datos, mejorNotaAnterior: 18 })).toBe(18);
  });

  test('sin pesos guardados muestra el reparto con el que se calificó', () => {
    const calificacion = leerCalificacion(
      calificado({ [JUEGO]: [true, false], [VIDEO]: [true, false, true] }, null),
    )!;
    // Cada pregunta y cada juego pesan igual: 3 preguntas + 1 juego.
    expect(
      detallePorActividad(calificacion, capsulas, new Map()).map(({ id, peso }) => [id, peso]),
    ).toEqual([
      [VIDEO, 75],
      [JUEGO, 25],
    ]);
  });

  test('una calificación anterior a HU-52 agrupa las preguntas por su cápsula', () => {
    const calificacion = leerCalificacion({
      algoritmo: 1,
      mejorNotaAnterior: 0,
      aportes: [
        { intentoJuegoId: 'i', capsulaId: JUEGO, aciertos: [true, true] },
        { preguntaId: 'p-video', aciertos: [false] },
        { preguntaId: 'p-suelta', aciertos: [true] },
      ],
    })!;
    const detalle = detallePorActividad(
      calificacion,
      capsulas,
      new Map([
        ['p-video', VIDEO],
        ['p-suelta', null],
      ]),
    );
    expect(detalle.map(({ id, nota }) => [id, nota])).toEqual([
      [VIDEO, 0],
      [JUEGO, 20],
      ['EVALUACION', 20],
    ]);
  });

  test('ignora datos con un formato desconocido', () => {
    expect(leerCalificacion({ algoritmo: 9 })).toBeNull();
  });
});

describe('HU-55: GET /mis-capacitaciones/:id/resultado', () => {
  const trabajador: UsuarioSesion = {
    id: 'trabajador',
    usuario: 'ana',
    rol: 'TRABAJADOR',
    empresaId: 'empresa',
    email: null,
  };
  const curso = {
    notaMinima: 11,
    intentos: 3,
    capsulas,
    preguntas: [{ id: 'p1', capsulaId: VIDEO }],
  };

  function servicio(avance: unknown, eventos: { ocurridoEn: Date; datos: unknown }[]) {
    const db = {
      avanceCapacitacion: { findFirst: jest.fn().mockResolvedValue(avance) },
      eventoAprendizaje: { findMany: jest.fn().mockResolvedValue(eventos) },
    };
    return { db, servicio: new ResultadoCursoService(db as unknown as PrismaService) };
  }

  test('CA1 y detalle de la conversación: muestra la nota del mejor intento y su detalle', async () => {
    const primero = new Date('2026-12-10T15:00:00Z');
    const segundo = new Date('2026-12-12T15:00:00Z');
    const { db, servicio: s } = servicio(
      { mejorNota: 16, intentosUsados: 2, capacitacion: curso },
      [
        // El último intento salió peor (10): la mejor nota sigue siendo la del primero.
        { ocurridoEn: segundo, datos: calificado({ [VIDEO]: [true, false] }, null, 16) },
        {
          ocurridoEn: primero,
          datos: calificado({ [VIDEO]: [true, true, true, true, false] }, null),
        },
      ],
    );
    await expect(s.resultado(trabajador, 'curso')).resolves.toEqual({
      nota: 16,
      notaMinima: 11,
      aprobada: true,
      intentosUsados: 2,
      intentosMaximos: 3,
      calificadoEn: primero.toISOString(),
      actividades: [
        {
          id: VIDEO,
          tipo: 'VIDEO',
          titulo: 'Uso del extintor',
          peso: 100,
          aciertos: 4,
          total: 5,
          nota: 16,
        },
      ],
    });
    expect(db.avanceCapacitacion.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          usuarioId: 'trabajador',
          capacitacionId: 'curso',
          capacitacion: { empresaId: 'empresa', estado: 'PUBLISHED' },
        },
      }),
    );
    expect(db.eventoAprendizaje.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          usuarioId: 'trabajador',
          capacitacionId: 'curso',
          empresaId: 'empresa',
          tipo: 'CURSO_CALIFICADO',
        },
      }),
    );
  });

  test('CA1: indica que no aprobó si la mejor nota no alcanza la mínima', async () => {
    const { servicio: s } = servicio({ mejorNota: 8, intentosUsados: 1, capacitacion: curso }, [
      {
        ocurridoEn: new Date('2026-12-10T15:00:00Z'),
        datos: calificado({ [VIDEO]: [true, true, false, false, false] }, null),
      },
    ]);
    const resultado = await s.resultado(trabajador, 'curso');
    expect(resultado).toMatchObject({ nota: 8, aprobada: false });
    expect(resultado.actividades).toHaveLength(1);
  });

  test('sin registro del intento devuelve la nota sin detalle', async () => {
    const { servicio: s } = servicio({ mejorNota: 14, intentosUsados: 1, capacitacion: curso }, []);
    await expect(s.resultado(trabajador, 'curso')).resolves.toMatchObject({
      nota: 14,
      calificadoEn: null,
      actividades: [],
    });
  });

  test('sin nota todavía responde 404', async () => {
    const { servicio: s } = servicio(
      { mejorNota: null, intentosUsados: 0, capacitacion: curso },
      [],
    );
    await expect(s.resultado(trabajador, 'curso')).rejects.toThrow(
      new NotFoundException(MSJ_SIN_RESULTADO),
    );
  });

  test('solo el trabajador consulta su resultado', async () => {
    const { servicio: s } = servicio(null, []);
    await expect(
      s.resultado({ ...trabajador, rol: 'ADMINISTRADOR_EMPRESA' }, 'curso'),
    ).rejects.toThrow('Forbidden');
  });
});
