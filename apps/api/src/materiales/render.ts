/** HU-20: reglas del renderizado de diapositivas (sin dependencias de Nest ni S3). */

export const EXTENSIONES_RENDER = ['pdf', 'ppt', 'pptx'] as const;
/** DEF-42: 5120 para ampliar en pantallas de alta densidad. */
export const ANCHOS_RENDER = [480, 1280, 2560, 5120] as const;
/** Anchos de los renders anteriores a DEF-42 (su manifiesto no trae 5120). */
export const ANCHOS_RENDER_ANTERIOR = [480, 1280, 2560] as const;
export type AnchoRender = (typeof ANCHOS_RENDER)[number];
/** Reintentos automáticos antes de dejar el render en ERROR (evita bucles con archivos que tumban el proceso). */
export const MAX_INTENTOS_RENDER = 3;
/** Las imágenes no cambian nunca: cada render escribe en un prefijo nuevo. */
export const CACHE_IMAGEN = 'private, max-age=31536000, immutable';

export interface HojaRender {
  ancho: number;
  alto: number;
  lqip: string;
}
export interface ManifiestoRender {
  version: 1;
  /** Carpeta en S3 de este render, p. ej. empresas/…/render/<material>/<id>/ */
  prefijo: string;
  paginas: number;
  anchos: number[];
  hojas: HojaRender[];
}

/** empresas/e/capacitaciones/c/<material>.pptx → empresas/e/capacitaciones/c/render/<material>/<id>/ */
export function prefijoRender(claveS3: string, materialId: string, id: string) {
  const carpeta = claveS3.slice(0, claveS3.lastIndexOf('/') + 1);
  if (!carpeta.startsWith('empresas/')) throw new Error('Clave de material inesperada.');
  return `${carpeta}render/${materialId}/${id}/`;
}

export const claveImagen = (prefijo: string, numero: number, ancho: number) =>
  `${prefijo}${numero}-${ancho}.webp`;

/** Comprueba la salida del proceso de render antes de guardarla. */
export function validarManifiesto(m: unknown): Omit<ManifiestoRender, 'prefijo'> {
  const x = m as Partial<ManifiestoRender> | null;
  const ok =
    !!x &&
    x.version === 1 &&
    Number.isInteger(x.paginas) &&
    (x.paginas ?? 0) > 0 &&
    Array.isArray(x.hojas) &&
    x.hojas.length === x.paginas &&
    // DEF-42: los documentos largos no traen la versión de 5120 px.
    [ANCHOS_RENDER, ANCHOS_RENDER_ANTERIOR].some(
      (lista) => JSON.stringify(x.anchos) === JSON.stringify(lista),
    ) &&
    x.hojas.every(
      (h) =>
        Number.isInteger(h?.ancho) &&
        h.ancho > 0 &&
        Number.isInteger(h?.alto) &&
        h.alto > 0 &&
        typeof h.lqip === 'string' &&
        h.lqip.startsWith('data:image/webp;base64,') &&
        h.lqip.length < 4000,
    );
  if (!ok) throw new Error('El resultado de la conversión no es válido.');
  return {
    version: 1,
    paginas: x.paginas!,
    anchos: [...x.anchos!],
    hojas: x.hojas!,
  };
}

/**
 * Ventana de firma: todas las URLs firmadas dentro de la misma hora son
 * idénticas (caché del navegador) y siguen siendo válidas al menos una hora.
 */
export function ventanaFirma(ahora = Date.now(), ventanaSeg = 3600) {
  const inicio = Math.floor(ahora / (ventanaSeg * 1000)) * ventanaSeg * 1000;
  return {
    firmadoEn: new Date(inicio),
    segundos: ventanaSeg * 2,
    expiraEn: new Date(inicio + ventanaSeg * 2000),
  };
}
