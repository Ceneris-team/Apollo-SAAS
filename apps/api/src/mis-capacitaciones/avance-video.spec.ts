import { segundoPermitido, validarAvance, type EstadoAvance } from './avance-video';

describe('HU45: validación del avance del video en el servidor', () => {
  const fragmento = { inicioSeg: 10, finSeg: 610 };
  const t0 = new Date('2026-12-10T15:00:00Z');
  const mas = (seg: number) => new Date(t0.getTime() + seg * 1000);
  const estado = (extra: Partial<EstadoAvance> = {}): EstadoAvance => ({
    segundoMaximo: 100,
    ultimoReporteEn: t0,
    completadaEn: null,
    ...extra,
  });

  it('acepta el avance normal a velocidad 1×', () => {
    expect(validarAvance(estado(), fragmento, 110, mas(10))).toEqual({
      tipo: 'aceptado',
      segundoMaximo: 110,
      completada: false,
      cambio: true,
    });
  });

  it('CA2: rechaza saltar más de lo que permite el tiempo real', () => {
    expect(validarAvance(estado(), fragmento, 200, mas(10))).toEqual({
      tipo: 'rechazado',
      segundoMaximo: 100,
    });
  });

  it('CA2: rechaza marcar el final de golpe, aunque sea el primer reporte', () => {
    const inicial = estado({ segundoMaximo: 10, ultimoReporteEn: null });
    expect(validarAvance(inicial, fragmento, 610, t0).tipo).toBe('rechazado');
  });

  it('una pausa larga no da permiso para saltar: el intervalo tiene tope', () => {
    expect(segundoPermitido(estado(), mas(600))).toBeCloseTo(100 + 30 * 1.1 + 2);
    expect(validarAvance(estado(), fragmento, 300, mas(600)).tipo).toBe('rechazado');
  });

  it('retroceder no baja el máximo ni cuenta como cambio', () => {
    expect(validarAvance(estado(), fragmento, 40, mas(5))).toEqual({
      tipo: 'aceptado',
      segundoMaximo: 100,
      completada: false,
      cambio: false,
    });
  });

  it('marca completada al llegar al final del fragmento', () => {
    const r = validarAvance(estado({ segundoMaximo: 600 }), fragmento, 610, mas(10));
    expect(r).toEqual({ tipo: 'aceptado', segundoMaximo: 610, completada: true, cambio: true });
  });

  it('una cápsula completada se repasa libremente', () => {
    const hecho = estado({ segundoMaximo: 610, completadaEn: t0 });
    expect(validarAvance(hecho, fragmento, 50, mas(1))).toEqual({
      tipo: 'aceptado',
      segundoMaximo: 610,
      completada: true,
      cambio: false,
    });
  });

  it('rechaza posiciones fuera del fragmento o no numéricas', () => {
    expect(validarAvance(estado(), fragmento, 2, mas(10)).tipo).toBe('fuera_de_rango');
    expect(validarAvance(estado(), fragmento, 700, mas(10)).tipo).toBe('fuera_de_rango');
    expect(validarAvance(estado(), fragmento, Number.NaN, mas(10)).tipo).toBe('fuera_de_rango');
  });
});
