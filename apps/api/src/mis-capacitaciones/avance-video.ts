/**
 * HU-45: reglas puras para validar en el servidor el avance de un video.
 *
 * El avance se mide con un saldo de segundos (APO-409, DEF-84 y DEF-85): el
 * tiempo real transcurrido suma saldo a velocidad 1× más una holgura, y cada
 * segundo de video que avanza lo consume. El margen de red se da una sola vez
 * (el saldo inicial), no en cada reporte: muchos reportes seguidos no suman más
 * que el tiempo real que pasó.
 */

/** Lo máximo de tiempo real que se acumula como saldo, aunque pase más (pausas largas). */
export const TOPE_INTERVALO_SEG = 30;
/** Holgura sobre la velocidad normal (1×) por relojes y red. */
export const FACTOR_TOLERANCIA = 1.1;
/** Holgura de red: saldo con el que arranca el reloj en el primer reporte. */
export const MARGEN_SEG = 2;
/** Saldo máximo acumulable: una pausa larga no da permiso para saltar. */
export const SALDO_MAXIMO_SEG = TOPE_INTERVALO_SEG * FACTOR_TOLERANCIA + MARGEN_SEG;
/** Llegar a este margen del final cuenta como video completo. */
export const MARGEN_FIN_SEG = 1;

export interface EstadoAvance {
  segundoMaximo: number;
  /** null hasta el primer reporte: el reloj del avance aún no arrancó. */
  ultimoReporteEn: Date | null;
  completadaEn: Date | null;
  /** Saldo que quedó en el último reporte (segundos de video que aún puede avanzar). */
  saldoSeg: number;
}

export interface Fragmento {
  inicioSeg: number;
  finSeg: number;
}

export type ResultadoAvance =
  | { tipo: 'fuera_de_rango' }
  /** CA2: avanza más de lo que permite el tiempo real; no se reconoce el avance. */
  | { tipo: 'rechazado'; segundoMaximo: number; saldoSeg: number }
  | {
      tipo: 'aceptado';
      segundoMaximo: number;
      completada: boolean;
      cambio: boolean;
      /** Saldo disponible antes de descontar este avance. */
      saldoSeg: number;
    };

/**
 * Saldo disponible ahora. Sin reportes previos solo cuenta la holgura de red:
 * el primer reporte no puede dar por visto nada que no se haya reproducido
 * (DEF-85); el reproductor arranca el reloj al empezar a reproducir.
 */
export function saldoDisponible(estado: EstadoAvance, ahora: Date) {
  if (!estado.ultimoReporteEn) return MARGEN_SEG;
  const transcurrido = Math.max(0, (ahora.getTime() - estado.ultimoReporteEn.getTime()) / 1000);
  return Math.min(
    SALDO_MAXIMO_SEG,
    Math.max(0, estado.saldoSeg) + transcurrido * FACTOR_TOLERANCIA,
  );
}

/** Hasta qué segundo puede llegar el próximo reporte según el tiempo real transcurrido. */
export function segundoPermitido(estado: EstadoAvance, ahora: Date) {
  return estado.segundoMaximo + saldoDisponible(estado, ahora);
}

/** Saldo que queda tras avanzar de `desde` a `hasta` teniendo `disponible`. */
export function saldoTrasAvance(disponible: number, desde: number, hasta: number) {
  return Math.max(0, disponible - Math.max(0, hasta - desde));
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
  const saldoSeg = saldoDisponible(estado, ahora);
  // Repaso libre: ya vio todo.
  if (estado.completadaEn)
    return {
      tipo: 'aceptado',
      segundoMaximo: estado.segundoMaximo,
      completada: true,
      cambio: false,
      saldoSeg,
    };
  // Retroceder o repetir lo visto nunca baja el máximo.
  if (segundo <= estado.segundoMaximo)
    return {
      tipo: 'aceptado',
      segundoMaximo: estado.segundoMaximo,
      completada: false,
      cambio: false,
      saldoSeg,
    };
  if (segundo > estado.segundoMaximo + saldoSeg)
    return { tipo: 'rechazado', segundoMaximo: estado.segundoMaximo, saldoSeg };
  const segundoMaximo = Math.min(segundo, fragmento.finSeg);
  return {
    tipo: 'aceptado',
    segundoMaximo,
    completada: segundoMaximo >= fragmento.finSeg - MARGEN_FIN_SEG,
    cambio: true,
    saldoSeg,
  };
}
