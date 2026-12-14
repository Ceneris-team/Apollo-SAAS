import { BadRequestException } from '@nestjs/common';
import type { TipoCapsula } from '../generated/prisma/enums';

export const MAX_CAPSULAS = 50;
/** Fragmento de video mínimo (o el video completo si dura menos). */
export const MIN_FRAGMENTO_SEG = 5;
export const MAX_DIAPOSITIVA = 1000;
export const MSJ_INICIO_FIN = 'El inicio debe ser menor que el fin.';
export const MSJ_PPT_SIN_TOTAL =
  'Todavía no se conoce cuántas diapositivas tiene este PPT: usa la presentación completa o espera a que termine de prepararse para elegir un grupo.';

const EXTENSIONES: Record<Exclude<TipoCapsula, 'JUEGO'>, string[]> = {
  VIDEO: ['mp4', 'mov'],
  DIAPOSITIVAS: ['pdf', 'ppt', 'pptx'],
};

export interface MaterialParaCapsula {
  extension: string;
  estado: string;
  metadatos: unknown;
}
export interface RangoEntrada {
  inicioSeg?: number;
  finSeg?: number;
  desde?: number;
  hasta?: number | null;
  pantalla?: Pantalla;
}
export type Pantalla = { texto: string; imagenUrl?: string; imagenRequerida?: boolean };

export function esPantalla(contenido: unknown): contenido is Pantalla {
  return (
    !!contenido &&
    typeof contenido === 'object' &&
    'texto' in contenido &&
    typeof contenido.texto === 'string'
  );
}

export type Contenido =
  | { inicioSeg: number; finSeg: number }
  | { desde: number; hasta: number | null }
  | Pantalla
  | Record<string, never>;

function numero(metadatos: unknown, clave: string): number | null {
  const v = (metadatos as Record<string, unknown> | null)?.[clave];
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;
}

/** Duración total del video según el procesador de HU-18. */
export function duracionVideo(metadatos: unknown) {
  return numero(metadatos, 'duracionSegundos');
}
/** Páginas del PDF o diapositivas del PPTX; null cuando el formato no permite contarlas (PPT). */
export function totalDiapositivas(metadatos: unknown) {
  return numero(metadatos, 'paginas') ?? numero(metadatos, 'diapositivas');
}

const redondear = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Valida tipo, material y rango, y devuelve el contenido normalizado a guardar.
 * Sin rango explícito se toma el material completo.
 */
export function contenidoCapsula(
  tipo: TipoCapsula,
  material: MaterialParaCapsula | null,
  r: RangoEntrada,
): Contenido {
  const conRango = [r.inicioSeg, r.finSeg, r.desde, r.hasta].some(
    (v) => v !== undefined && v !== null,
  );
  if (r.pantalla) {
    if (tipo !== 'DIAPOSITIVAS' || material || conRango)
      throw new BadRequestException('Una pantalla propia no usa material ni rangos.');
    const { texto, imagenUrl, imagenRequerida } = r.pantalla;
    return {
      texto,
      ...(imagenUrl ? { imagenUrl } : {}),
      ...(imagenRequerida ? { imagenRequerida } : {}),
    };
  }
  if (tipo === 'JUEGO') {
    if (material) throw new BadRequestException('Una cápsula de juego no usa material.');
    if (conRango) throw new BadRequestException('Una cápsula de juego no admite rango.');
    return {};
  }
  if (!material) throw new BadRequestException('Selecciona el material de la cápsula.');
  if (material.estado !== 'LISTO')
    throw new BadRequestException(
      'El material todavía no está listo. Espera a que termine su procesamiento.',
    );
  if (!EXTENSIONES[tipo].includes(material.extension)) {
    throw new BadRequestException(
      tipo === 'VIDEO'
        ? 'Para una cápsula de video selecciona un MP4 o MOV.'
        : 'Para una cápsula de diapositivas selecciona un PDF, PPT o PPTX.',
    );
  }
  if (tipo === 'VIDEO') {
    if (r.desde !== undefined || (r.hasta !== undefined && r.hasta !== null))
      throw new BadRequestException('Un video se recorta por segundos, no por páginas.');
    const duracion = duracionVideo(material.metadatos);
    if (!duracion)
      throw new BadRequestException(
        'No se conoce la duración del video. Reintenta su procesamiento.',
      );
    const inicioSeg = redondear(r.inicioSeg ?? 0);
    const finSeg = redondear(r.finSeg ?? duracion);
    if (inicioSeg < 0 || finSeg > redondear(duracion))
      throw new BadRequestException(
        `El fragmento debe estar entre 0 y ${redondear(duracion)} segundos.`,
      );
    // OBS-26: si el orden está invertido, decirlo antes que hablar de la duración mínima.
    if (inicioSeg >= finSeg) throw new BadRequestException(MSJ_INICIO_FIN);
    if (finSeg - inicioSeg < Math.min(MIN_FRAGMENTO_SEG, redondear(duracion))) {
      throw new BadRequestException(
        `El fragmento debe durar al menos ${MIN_FRAGMENTO_SEG} segundos.`,
      );
    }
    return { inicioSeg, finSeg };
  }
  if (r.inicioSeg !== undefined || r.finSeg !== undefined)
    throw new BadRequestException('Las diapositivas se seleccionan por número, no por segundos.');
  const total = totalDiapositivas(material.metadatos);
  const desde = r.desde ?? 1;
  const hasta = r.hasta ?? total;
  if (total !== null && Number.isInteger(desde) && desde > total)
    throw new BadRequestException(
      `El material solo tiene ${total} ${total === 1 ? 'diapositiva' : 'diapositivas'}.`,
    );
  if (
    !Number.isInteger(desde) ||
    desde < 1 ||
    (hasta !== null && (!Number.isInteger(hasta) || hasta < desde))
  ) {
    throw new BadRequestException('El rango de diapositivas no es válido.');
  }
  // OBS-27: sin el total (PPT todavía sin preparar) no se puede comprobar un grupo:
  // solo se admite la presentación completa hasta que el render cuente las diapositivas.
  if (total === null && (desde !== 1 || hasta !== null))
    throw new BadRequestException(MSJ_PPT_SIN_TOTAL);
  if (total !== null && (desde > total || (hasta !== null && hasta > total)))
    throw new BadRequestException(
      `El material solo tiene ${total} ${total === 1 ? 'diapositiva' : 'diapositivas'}.`,
    );
  if (desde > MAX_DIAPOSITIVA || (hasta !== null && hasta > MAX_DIAPOSITIVA))
    throw new BadRequestException('El rango de diapositivas no es válido.');
  return { desde, hasta };
}

/** El nuevo orden debe incluir exactamente las cápsulas actuales, una sola vez cada una. */
export function validarOrden(actuales: string[], ids: string[]) {
  const pedido = new Set(ids);
  if (
    pedido.size !== ids.length ||
    ids.length !== actuales.length ||
    actuales.some((id) => !pedido.has(id))
  ) {
    throw new BadRequestException(
      'El orden enviado no coincide con las cápsulas actuales. Recarga el recorrido.',
    );
  }
}
