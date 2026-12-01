import {
  dentroDelFragmento,
  formatoTiempo,
  opcionesPregunta,
  segundoPregunta,
} from './politica';

const op = (texto: string, correcta = false) => ({ texto, correcta });

describe('HU26: opciones de la pregunta', () => {
  it('verdadero o falso arma sus dos opciones fijas', () => {
    expect(
      opcionesPregunta({ tipo: 'VERDADERO_FALSO', esVerdadera: false }),
    ).toEqual([
      { id: 'v', texto: 'Verdadero', correcta: false },
      { id: 'f', texto: 'Falso', correcta: true },
    ]);
  });
  it('verdadero o falso exige la respuesta y no admite opciones propias', () => {
    expect(() => opcionesPregunta({ tipo: 'VERDADERO_FALSO' })).toThrow(
      'verdadero o falso',
    );
    expect(() =>
      opcionesPregunta({
        tipo: 'VERDADERO_FALSO',
        esVerdadera: true,
        opciones: [op('Sí', true), op('No')],
      }),
    ).toThrow('no lleva opciones');
  });
  it('opción única asigna ids por posición y limpia espacios', () => {
    expect(
      opcionesPregunta({
        tipo: 'OPCION_UNICA',
        opciones: [op('  Antes   de usar ', true), op('Al terminar')],
      }),
    ).toEqual([
      { id: 'a', texto: 'Antes de usar', correcta: true },
      { id: 'b', texto: 'Al terminar', correcta: false },
    ]);
  });
  it.each([
    ['ninguna correcta', [op('A'), op('B')]],
    ['dos correctas', [op('A', true), op('B', true)]],
    ['una sola opción', [op('A', true)]],
    ['siete opciones', 'abcdefg'.split('').map((t, i) => op(t, i === 0))],
    ['opciones repetidas', [op('Casco', true), op(' casco ')]],
    ['opción vacía', [op('A', true), op('   ')]],
    ['opción muy larga', [op('A', true), op('x'.repeat(201))]],
  ])('opción única rechaza %s', (_, opciones) => {
    expect(() =>
      opcionesPregunta({ tipo: 'OPCION_UNICA', opciones }),
    ).toThrow();
  });
  it('varias correctas acepta dos correctas y una incorrecta', () => {
    expect(
      opcionesPregunta({
        tipo: 'OPCION_MULTIPLE',
        opciones: [op('A', true), op('B', true), op('C')],
      }).filter((o) => o.correcta),
    ).toHaveLength(2);
  });
  it.each([
    ['solo dos opciones', [op('A', true), op('B', true)]],
    ['una sola correcta', [op('A', true), op('B'), op('C')]],
    ['todas correctas', [op('A', true), op('B', true), op('C', true)]],
  ])('varias correctas rechaza %s', (_, opciones) => {
    expect(() =>
      opcionesPregunta({ tipo: 'OPCION_MULTIPLE', opciones }),
    ).toThrow();
  });
  it('rechaza esVerdadera fuera de verdadero o falso', () => {
    expect(() =>
      opcionesPregunta({
        tipo: 'OPCION_UNICA',
        esVerdadera: true,
        opciones: [op('A', true), op('B')],
      }),
    ).toThrow('esVerdadera');
  });
});

describe('HU26: momento de la pregunta en el video', () => {
  const f = { inicioSeg: 10, finSeg: 70 };
  it('acepta un segundo dentro del fragmento y lo redondea a décimas', () => {
    expect(segundoPregunta(25.46, f, [])).toBe(25.5);
    expect(segundoPregunta(10, f, [])).toBe(10);
    expect(segundoPregunta(69, f, [])).toBe(69);
  });
  it.each([9.9, 69.5, 120])('rechaza %s fuera del fragmento', (s) => {
    expect(() => segundoPregunta(s, f, [])).toThrow('entre 0:10 y 1:09');
  });
  it('exige 5 segundos de separación con otra pregunta de la cápsula', () => {
    expect(() => segundoPregunta(33, f, [30])).toThrow(
      'Ya hay una pregunta en 0:30',
    );
    expect(segundoPregunta(35, f, [30])).toBe(35);
  });
  it('limita las preguntas por cápsula', () => {
    expect(() =>
      segundoPregunta(65, f, [10, 15, 20, 25, 30, 35, 40, 45, 50, 55]),
    ).toThrow('hasta 10');
  });
  it('dentroDelFragmento deja el último segundo libre', () => {
    expect(dentroDelFragmento(69, f)).toBe(true);
    expect(dentroDelFragmento(69.1, f)).toBe(false);
  });
  it('formatea minutos y segundos', () => {
    expect(formatoTiempo(125.4)).toBe('2:05');
    expect(formatoTiempo(0)).toBe('0:00');
  });
});
