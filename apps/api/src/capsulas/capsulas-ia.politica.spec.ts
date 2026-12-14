import { cantidadesCapsulasPosibles, duracionCapsulaIaValida } from './capsulas-ia.politica';

describe('HU-24: política de duración de cápsulas generadas', () => {
  it('acepta los límites de 3 y 5 minutos', () => {
    expect(duracionCapsulaIaValida(0, 180)).toBe(true);
    expect(duracionCapsulaIaValida(0, 300)).toBe(true);
  });

  it('rechaza cortes fuera del rango estricto', () => {
    expect(duracionCapsulaIaValida(0, 179.999)).toBe(false);
    expect(duracionCapsulaIaValida(0, 300.001)).toBe(false);
  });

  it('rechaza videos cuya duración no se puede cubrir con cápsulas válidas', () => {
    expect(cantidadesCapsulasPosibles(179)).toBeNull();
    expect(cantidadesCapsulasPosibles(301)).toBeNull();
    expect(cantidadesCapsulasPosibles(359)).toBeNull();
    expect(cantidadesCapsulasPosibles(360)).toEqual({ minimo: 2, maximo: 2 });
  });

  it('respeta el máximo de cápsulas disponibles en el recorrido', () => {
    expect(cantidadesCapsulasPosibles(600, 1)).toBeNull();
    expect(cantidadesCapsulasPosibles(600, 2)).toEqual({ minimo: 2, maximo: 2 });
  });
});
