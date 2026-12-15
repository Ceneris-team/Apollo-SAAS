import {
  ACTIVIDAD_EVALUACION,
  actividadesCalificables,
  calcularNota,
  errorPesos,
  leerPesos,
  redondearNota,
} from './pesos-nota';

const ordenar = {
  templateId: 'drag_drop_blocks',
  version: '1.0',
  config: { pointsPerHit: 2, passingScore: 4, requireCompletion: true },
  data: {
    steps: [
      { id: 'a', texto: 'Cortar', explanation: 'Evita descargas.' },
      { id: 'b', texto: 'Bloquear', explanation: 'Evita reconexiones.' },
      { id: 'c', texto: 'Verificar', explanation: 'Confirma el corte.' },
    ],
  },
};

describe('HU-52: actividades calificables', () => {
  test('lista preguntas de video y pantalla, juegos con puntaje y la evaluación final, en orden', () => {
    const actividades = actividadesCalificables(
      [
        { id: 'v1', tipo: 'VIDEO', titulo: 'Video 1' },
        { id: 'v2', tipo: 'VIDEO', titulo: 'Video sin preguntas' },
        { id: 'p1', tipo: 'DIAPOSITIVAS', titulo: 'Pantalla' },
        { id: 'j1', tipo: 'JUEGO', titulo: 'Juego', revisionesJuego: [{ contenido: ordenar }] },
        { id: 'j2', tipo: 'JUEGO', titulo: 'Inválido', revisionesJuego: [{ contenido: { x: 1 } }] },
        { id: 'j3', tipo: 'JUEGO', titulo: 'Sin configurar', revisionesJuego: [] },
      ],
      [{ capsulaId: 'v1' }, { capsulaId: 'v1' }, { capsulaId: 'p1' }, { capsulaId: null }],
    );
    expect(actividades.map(({ id, tipo, elementos }) => [id, tipo, elementos])).toEqual([
      ['v1', 'VIDEO', 2],
      ['p1', 'PANTALLA', 1],
      ['j1', 'JUEGO', 3],
      [ACTIVIDAD_EVALUACION, 'EVALUACION', 1],
    ]);
  });

  test('un visor de documento no califica', () => {
    expect(
      actividadesCalificables(
        [
          {
            id: 'j1',
            tipo: 'JUEGO',
            titulo: 'Lectura',
            revisionesJuego: [
              { contenido: { templateId: 'document_viewer', data: { documentoUrl: 'x' } } },
            ],
          },
        ],
        [],
      ),
    ).toEqual([]);
  });
});

describe('HU-52 CA1: los pesos deben sumar 100 %', () => {
  const actividades = [
    { id: 'v1', tipo: 'VIDEO' as const, titulo: 'Video', elementos: 2 },
    { id: ACTIVIDAD_EVALUACION, tipo: 'EVALUACION' as const, titulo: 'Evaluación', elementos: 5 },
  ];

  test('acepta pesos que suman 100, con decimales', () => {
    expect(errorPesos(actividades, { v1: 33.33, [ACTIVIDAD_EVALUACION]: 66.67 })).toBeNull();
    expect(errorPesos(actividades, { v1: 0, [ACTIVIDAD_EVALUACION]: 100 })).toBeNull();
  });

  test('indica cuánto falta o sobra', () => {
    expect(errorPesos(actividades, { v1: 30, [ACTIVIDAD_EVALUACION]: 60 })).toBe(
      'Los pesos deben sumar 100 %. Faltan 10 %.',
    );
    expect(errorPesos(actividades, { v1: 30.5, [ACTIVIDAD_EVALUACION]: 75 })).toBe(
      'Los pesos deben sumar 100 %. Sobran 5,5 %.',
    );
  });

  test('rechaza pesos fuera de rango, con más de dos decimales o de otras actividades', () => {
    expect(errorPesos(actividades, { v1: -10, [ACTIVIDAD_EVALUACION]: 110 })).toMatch(/de 0 a 100/);
    expect(errorPesos(actividades, { v1: 10.001, [ACTIVIDAD_EVALUACION]: 89.999 })).toMatch(
      /dos decimales/,
    );
    expect(errorPesos(actividades, { [ACTIVIDAD_EVALUACION]: 100 })).toMatch(/cambiaron/);
    expect(errorPesos(actividades, { v1: 50, [ACTIVIDAD_EVALUACION]: 50, otro: 0 })).toMatch(
      /cambiaron/,
    );
    expect(errorPesos([], {})).toMatch(/no tiene actividades/);
  });

  test('leerPesos ignora valores que no son un mapa de números', () => {
    expect(leerPesos(null)).toBeNull();
    expect(leerPesos({ a: 'x' })).toBeNull();
    expect(leerPesos({ a: 40, b: 60 })).toEqual({ a: 40, b: 60 });
  });
});

describe('HU-52 CA2: nota de 0 a 20 con los pesos', () => {
  test('cada actividad aporta su peso por la fracción de aciertos', () => {
    const nota = calcularNota(
      new Map([
        ['v1', [true, false]],
        ['j1', [true, true, true, true]],
        [ACTIVIDAD_EVALUACION, [true, true, true, false, false]],
      ]),
      { v1: 20, j1: 30, [ACTIVIDAD_EVALUACION]: 50 },
      'DOS_DECIMALES',
      [],
    );
    // 20 % × 1/2 + 30 % × 1 + 50 % × 3/5 = 70 % → 14
    expect(nota).toBe(14);
  });

  test('una actividad con peso 0 no influye', () => {
    const notas = [true, false].map((acierto) =>
      calcularNota(
        new Map([
          ['v1', [acierto]],
          [ACTIVIDAD_EVALUACION, [true]],
        ]),
        { v1: 0, [ACTIVIDAD_EVALUACION]: 100 },
        'DOS_DECIMALES',
        [],
      ),
    );
    expect(notas).toEqual([20, 20]);
  });

  test('sin pesos usa la fórmula anterior', () => {
    expect(calcularNota(new Map(), null, 'DOS_DECIMALES', [[true], [false], [true]])).toBe(13.33);
    expect(calcularNota(new Map(), null, 'ENTERO_MEDIO_ARRIBA', [[true], [false], [true]])).toBe(
      13,
    );
  });
});

describe('HU-52: regla de redondeo configurable', () => {
  test.each([
    [13.335, 'DOS_DECIMALES', 13.34],
    [13.005, 'DOS_DECIMALES', 13.01],
    [10.5, 'ENTERO_MEDIO_ARRIBA', 11],
    [10.49, 'ENTERO_MEDIO_ARRIBA', 10],
    [10.99, 'ENTERO_TRUNCADO', 10],
    [20, 'ENTERO_TRUNCADO', 20],
  ] as const)('%s con %s → %s', (nota, modo, esperado) => {
    expect(redondearNota(nota, modo)).toBe(esperado);
  });

  test('CA3: con redondeo a entero, 10.5 aprueba con mínima 11; truncando no', () => {
    const exacta = calcularNota(
      new Map([[ACTIVIDAD_EVALUACION, [true, false, false, false]]]),
      { [ACTIVIDAD_EVALUACION]: 100 },
      'DOS_DECIMALES',
      [],
    );
    expect(exacta).toBe(5);
    const media = (modo: 'ENTERO_MEDIO_ARRIBA' | 'ENTERO_TRUNCADO') =>
      calcularNota(
        new Map([
          ['a', [true]],
          ['b', [false]],
        ]),
        { a: 52.5, b: 47.5 },
        modo,
        [],
      );
    expect(media('ENTERO_MEDIO_ARRIBA')).toBe(11);
    expect(media('ENTERO_TRUNCADO')).toBe(10);
  });
});
