import { BadRequestException } from '@nestjs/common';
import type { TipoPregunta } from '../generated/prisma/enums';

export const MAX_PREGUNTAS = 100;
export const MAX_POR_CAPSULA = 10;
export const SEPARACION_MIN_SEG = 5;
export const MIN_OPCIONES = 2;
export const MAX_OPCIONES = 6;
export const MAX_TEXTO_OPCION = 200;

export interface OpcionEntrada {
  texto: string;
  correcta: boolean;
}
export interface Opcion extends OpcionEntrada {
  id: string;
}
export interface PreguntaEntrada {
  tipo: TipoPregunta;
  opciones?: OpcionEntrada[];
  esVerdadera?: boolean;
}

const normalizar = (t: string) =>
  t.trim().replace(/\s+/g, ' ').toLocaleLowerCase('es');
const ID_OPCIONES = 'abcdef';

/** Valida las opciones según el tipo y devuelve las que se guardan, con ids por posición. */
export function opcionesPregunta(p: PreguntaEntrada): Opcion[] {
  if (p.tipo === 'VERDADERO_FALSO') {
    if (p.opciones?.length)
      throw new BadRequestException(
        'Una pregunta de verdadero o falso no lleva opciones propias.',
      );
    if (typeof p.esVerdadera !== 'boolean')
      throw new BadRequestException(
        'Indica si el enunciado es verdadero o falso.',
      );
    return [
      { id: 'v', texto: 'Verdadero', correcta: p.esVerdadera },
      { id: 'f', texto: 'Falso', correcta: !p.esVerdadera },
    ];
  }
  if (p.esVerdadera !== undefined)
    throw new BadRequestException(
      'Solo una pregunta de verdadero o falso usa "esVerdadera".',
    );
  const opciones = (p.opciones ?? []).map((o) => ({
    texto: o.texto.trim().replace(/\s+/g, ' '),
    correcta: o.correcta,
  }));
  const multiple = p.tipo === 'OPCION_MULTIPLE';
  const minimo = multiple ? MIN_OPCIONES + 1 : MIN_OPCIONES;
  if (opciones.length < minimo || opciones.length > MAX_OPCIONES) {
    throw new BadRequestException(
      `Escribe entre ${minimo} y ${MAX_OPCIONES} opciones.`,
    );
  }
  if (opciones.some((o) => !o.texto))
    throw new BadRequestException('Ninguna opción puede quedar vacía.');
  if (opciones.some((o) => o.texto.length > MAX_TEXTO_OPCION))
    throw new BadRequestException(
      `Cada opción admite hasta ${MAX_TEXTO_OPCION} caracteres.`,
    );
  if (
    new Set(opciones.map((o) => normalizar(o.texto))).size !== opciones.length
  )
    throw new BadRequestException('Hay opciones repetidas.');
  const correctas = opciones.filter((o) => o.correcta).length;
  if (!multiple && correctas !== 1)
    throw new BadRequestException('Marca exactamente una opción correcta.');
  if (multiple && correctas < 2)
    throw new BadRequestException(
      'En una pregunta de varias correctas marca al menos dos opciones correctas.',
    );
  if (multiple && correctas === opciones.length)
    throw new BadRequestException('Deja al menos una opción incorrecta.');
  return opciones.map((o, i) => ({ id: ID_OPCIONES[i], ...o }));
}

export interface Fragmento {
  inicioSeg: number;
  finSeg: number;
}

const redondear = (n: number) => Math.round(n * 10) / 10;

/** El último segundo útil deja tiempo para mostrar la pregunta antes de que el fragmento termine. */
export function dentroDelFragmento(segundo: number, f: Fragmento) {
  return segundo >= f.inicioSeg && segundo <= f.finSeg - 1;
}

/**
 * Valida el momento en que aparece la pregunta dentro de la cápsula de video.
 * `otros` son los segundos de las demás preguntas ancladas a la misma cápsula.
 */
export function segundoPregunta(
  segundo: number,
  f: Fragmento,
  otros: number[],
) {
  const s = redondear(segundo);
  if (!Number.isFinite(s) || !dentroDelFragmento(s, f)) {
    throw new BadRequestException(
      `Elige un momento entre ${formatoTiempo(f.inicioSeg)} y ${formatoTiempo(Math.max(f.inicioSeg, f.finSeg - 1))}.`,
    );
  }
  if (otros.length >= MAX_POR_CAPSULA)
    throw new BadRequestException(
      `Una cápsula de video admite hasta ${MAX_POR_CAPSULA} preguntas.`,
    );
  const cercana = otros.find((o) => Math.abs(o - s) < SEPARACION_MIN_SEG);
  if (cercana !== undefined) {
    throw new BadRequestException(
      `Ya hay una pregunta en ${formatoTiempo(cercana)}. Deja al menos ${SEPARACION_MIN_SEG} segundos entre preguntas.`,
    );
  }
  return s;
}

/** 125.4 → "2:05". */
export function formatoTiempo(seg: number) {
  const t = Math.floor(seg);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}
