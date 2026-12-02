import { comparar, diasEntre, estadoDe, porcentaje, puedeContinuar, urgenciaDe } from './politica';

const avance = (extra: Partial<Parameters<typeof estadoDe>[0] & object> = {}) => ({
  capsulasCompletadas: 0,
  mejorNota: null,
  intentosUsados: 0,
  iniciadoEn: null,
  ...extra,
});

describe('HU44: estado de la capacitación del trabajador', () => {
  it('sin avance está pendiente', () => {
    expect(estadoDe(null, 11, 3)).toBe('PENDIENTE');
    expect(estadoDe(avance(), 11, 3)).toBe('PENDIENTE');
  });
  it('al empezar o avanzar cápsulas pasa a en curso', () => {
    expect(estadoDe(avance({ iniciadoEn: new Date() }), 11, 3)).toBe('EN_CURSO');
    expect(estadoDe(avance({ capsulasCompletadas: 2 }), 11, 3)).toBe('EN_CURSO');
  });
  it('desaprobada con intentos disponibles sigue en curso', () => {
    expect(estadoDe(avance({ mejorNota: 9, intentosUsados: 1 }), 11, 3)).toBe('EN_CURSO');
  });
  it('desaprobada sin intentos queda sin intentos', () => {
    expect(estadoDe(avance({ mejorNota: 9, intentosUsados: 3 }), 11, 3)).toBe('SIN_INTENTOS');
  });
  it('aprueba con nota igual o mayor a la mínima, aunque haya usado todos los intentos', () => {
    expect(estadoDe(avance({ mejorNota: 11, intentosUsados: 3 }), 11, 3)).toBe('APROBADA');
    expect(estadoDe(avance({ mejorNota: 10.99, intentosUsados: 1 }), 11, 3)).toBe('EN_CURSO');
  });
});

describe('HU44: avance y vencimientos', () => {
  it('calcula el porcentaje sin pasar de 100 ni dividir entre cero', () => {
    expect(porcentaje(2, 3)).toBe(67);
    expect(porcentaje(5, 3)).toBe(100);
    expect(porcentaje(0, 0)).toBe(0);
  });
  it('cuenta días de calendario', () => {
    expect(diasEntre('2026-12-01', '2026-12-04')).toBe(3);
    expect(diasEntre('2026-12-01', '2026-11-29')).toBe(-2);
    expect(diasEntre('2026-12-31', '2027-01-01')).toBe(1);
  });
  it.each([
    [-1, 'VENCIDA'],
    [0, 'HOY'],
    [1, 'PRONTO'],
    [7, 'PRONTO'],
    [8, null],
    [null, null],
  ] as const)('CA2: %s días → %s', (dias, esperado) => {
    expect(urgenciaDe('PENDIENTE', dias)).toBe(esperado);
  });
  it('CA2: una aprobada nunca se destaca', () => {
    expect(urgenciaDe('APROBADA', -3)).toBeNull();
  });
});

describe('HU44: orden de la lista', () => {
  const item = (
    titulo: string,
    estado: Parameters<typeof urgenciaDe>[0],
    diasRestantes: number | null,
    aprobadoEn: string | null = null,
  ) => ({ titulo, estado, diasRestantes, aprobadoEn });
  it('CA1: pendientes primero, luego en curso, sin intentos y aprobadas', () => {
    const lista = [
      item('Aprobada', 'APROBADA', null, '2026-11-01'),
      item('En curso', 'EN_CURSO', 2),
      item('Sin intentos', 'SIN_INTENTOS', null),
      item('Pendiente', 'PENDIENTE', 30),
    ].sort(comparar);
    expect(lista.map((i) => i.titulo)).toEqual([
      'Pendiente',
      'En curso',
      'Sin intentos',
      'Aprobada',
    ]);
  });
  it('dentro del grupo, la que vence antes primero y las sin fecha al final', () => {
    const lista = [
      item('Sin fecha', 'PENDIENTE', null),
      item('En 10', 'PENDIENTE', 10),
      item('Vencida', 'PENDIENTE', -2),
      item('Hoy', 'PENDIENTE', 0),
    ].sort(comparar);
    expect(lista.map((i) => i.titulo)).toEqual(['Vencida', 'Hoy', 'En 10', 'Sin fecha']);
  });
  it('las aprobadas, de la más reciente a la más antigua', () => {
    const lista = [
      item('Vieja', 'APROBADA', null, '2026-01-01T00:00:00Z'),
      item('Nueva', 'APROBADA', null, '2026-11-01T00:00:00Z'),
    ].sort(comparar);
    expect(lista.map((i) => i.titulo)).toEqual(['Nueva', 'Vieja']);
  });
});

describe('HU-16 puedeContinuar', () => {
  it('solo en capacitaciones del puesto actual, pendientes o en curso', () => {
    expect(puedeContinuar(true, 'PENDIENTE')).toBe(true);
    expect(puedeContinuar(true, 'EN_CURSO')).toBe(true);
    expect(puedeContinuar(true, 'APROBADA')).toBe(false);
    expect(puedeContinuar(true, 'SIN_INTENTOS')).toBe(false);
    expect(puedeContinuar(false, 'EN_CURSO')).toBe(false);
  });
});
