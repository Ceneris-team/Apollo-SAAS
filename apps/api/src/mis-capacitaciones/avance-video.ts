/** HU-45: reglas puras para validar en el servidor el avance de un video. */

/** Lo máximo que se reconoce entre dos reportes, aunque haya pasado más tiempo (pausas largas). */
export const TOPE_INTERVALO_SEG = 30;
/** Holgura sobre la velocidad normal (1×) por relojes y red. */
export const FACTOR_TOLERANCIA = 1.1;
/** Margen fijo en segundos por reporte. */
export const MARGEN_SEG = 2;
/** Llegar a este margen del final cuenta como video completo. */
export const MARGEN_FIN_SEG = 1;

export interface EstadoAvance {
  segundoMaximo: number;
  ultimoReporteEn: Date | null;
  completadaEn: Date | null;
}

export interface Fragmento {
  inicioSeg: number;
  finSeg: number;
}

export type ResultadoAvance =
  | { tipo: 'fuera_de_rango' }
  /** CA2: avanza más de lo que permite el tiempo real; no se guarda nada. */
  | { tipo: 'rechazado'; segundoMaximo: number }
  | { tipo: 'aceptado'; segundoMaximo: number; completada: boolean; cambio: boolean };

/** Hasta qué segundo puede llegar el próximo reporte según el tiempo real transcurrido. */
export function segundoPermitido(estado: EstadoAvance, ahora: Date) {
  const transcurrido = estado.ultimoReporteEn
    ? Math.max(0, (ahora.getTime() - estado.ultimoReporteEn.getTime()) / 1000)
    : TOPE_INTERVALO_SEG;
  return (
    estado.segundoMaximo +
    Math.min(transcurrido, TOPE_INTERVALO_SEG) * FACTOR_TOLERANCIA +
    MARGEN_SEG
  );
}

export function validarAvance(
  estado: EstadoAvance,
  fragmento: Fragmento,
  segundo: number,
  ahora: Date,
): ResultadoAvance {
  if (
    !Number.isFinite(segundo) ||
    segundo < fragmento.inicioSeg - MARGEN_FIN_SEG ||
    segundo > fragmento.finSeg + MARGEN_FIN_SEG
  )
    return { tipo: 'fuera_de_rango' };
  // Repaso libre: ya vio todo.
  if (estado.completadaEn)
    return {
      tipo: 'aceptado',
      segundoMaximo: estado.segundoMaximo,
      completada: true,
      cambio: false,
    };
  // Retroceder o repetir lo visto nunca baja el máximo.
  if (segundo <= estado.segundoMaximo)
    return {
      tipo: 'aceptado',
      segundoMaximo: estado.segundoMaximo,
      completada: false,
      cambio: false,
    };
  if (segundo > segundoPermitido(estado, ahora))
    return { tipo: 'rechazado', segundoMaximo: estado.segundoMaximo };
  const segundoMaximo = Math.min(segundo, fragmento.finSeg);
  return {
    tipo: 'aceptado',
    segundoMaximo,
    completada: segundoMaximo >= fragmento.finSeg - MARGEN_FIN_SEG,
    cambio: true,
  };
}
