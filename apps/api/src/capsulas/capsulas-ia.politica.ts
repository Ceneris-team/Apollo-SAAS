import { MAX_CAPSULAS } from './politica';

export const DURACION_MIN_CAPSULA_IA_SEG = 180;
export const DURACION_MAX_CAPSULA_IA_SEG = 300;

export function cantidadesCapsulasPosibles(duracionSeg: number, disponibles = MAX_CAPSULAS) {
  if (!Number.isFinite(duracionSeg) || duracionSeg <= 0 || disponibles < 1) return null;
  const minimo = Math.ceil(duracionSeg / DURACION_MAX_CAPSULA_IA_SEG);
  const maximo = Math.floor(duracionSeg / DURACION_MIN_CAPSULA_IA_SEG);
  if (minimo > maximo || minimo > disponibles) return null;
  return { minimo, maximo: Math.min(maximo, disponibles) };
}

export function duracionCapsulaIaValida(inicioSeg: number, finSeg: number) {
  const duracion = Math.round((finSeg - inicioSeg) * 1000) / 1000;
  return (
    Number.isFinite(duracion) &&
    duracion >= DURACION_MIN_CAPSULA_IA_SEG &&
    duracion <= DURACION_MAX_CAPSULA_IA_SEG
  );
}
