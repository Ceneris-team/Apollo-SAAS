/** HU-20: reglas del renderizado de diapositivas (sin dependencias de Nest ni S3). */

export const EXTENSIONES_RENDER = ['pdf', 'ppt', 'pptx'] as const;
/** DEF-42: 5120 para ampliar en pantallas de alta densidad. DEF-183: 960 para el celular. */
export const ANCHOS_RENDER = [480, 960, 1280, 2560, 5120] as const;
export const ANCHO_DENSO = 5120;
/** DEF-183: el ancho que distingue a esta generación de renders (ver `necesitaReproceso`). */
export const ANCHO_CELULAR = 960;
/**
 * Listas de anchos que generaron las versiones anteriores del renderizador. Siguen
 * siendo válidas: el visor firma y usa solo los anchos que el manifiesto declara.
 */
export const ANCHOS_RENDER_ANTERIOR = [480, 1280, 2560] as const;
const ANCHOS_RENDER_ANTERIORES = [
  [480, 1280, 2560],
  [480, 1280, 2560, 5120],
  [480, 960, 1280, 2560],
] as const;
export type AnchoRender = (typeof ANCHOS_RENDER)[number];
/** Reintentos automáticos antes de dejar el render en ERROR (evita bucles con archivos que tumban el proceso). */
export const MAX_INTENTOS_RENDER = 3;
/** Las imágenes no cambian nunca: cada render escribe en un prefijo nuevo. */
export const CACHE_IMAGEN = 'private, max-age=31536000, immutable';

export interface HojaRender {
  ancho: number;
  alto: number;
  lqip: string;
  /**
   * DEF-42: esta página tiene la versión de 5120 px. Se decide página por página
   * (presupuesto del render), así que un documento largo puede traerla solo en
   * las primeras. Los renders anteriores a DEF-42 no traen el campo: lo deduce
   * `densaEnHoja` del `anchos` global.
   */
  densa?: boolean;
}
export interface ManifiestoRender {
  version: 1;
  /** Carpeta en S3 de este render, p. ej. empresas/…/render/<material>/<id>/ */
  prefijo: string;
  paginas: number;
  /** Unión de los anchos generados; `hojas[n].densa` dice qué páginas traen 5120. */
  anchos: number[];
  hojas: HojaRender[];
}

/**
 * DEF-42: ¿esta página tiene la versión de 5120 px? Los renders con `densa` por
 * hoja lo dicen; los anteriores (y los que la generaron para todas) se deducen de
 * que 5120 esté entre los anchos del manifiesto.
 */
export function densaEnHoja(
  render: Pick<ManifiestoRender, 'anchos'>,
  hoja: HojaRender | undefined,
): boolean {
  if (!render.anchos.includes(ANCHO_DENSO)) return false;
  return hoja?.densa ?? true;
}

/**
 * DEF-184: un render anterior a la versión de 5120 px no se puede ampliar con
 * nitidez en pantallas de alta densidad (en ellas la diapositiva ya se dibuja con
 * más píxeles físicos que los que tiene la imagen más grande). CA2 pide poder
 * ampliar, así que ese material se vuelve a generar aunque ya esté LISTO.
 */
export function necesitaReproceso(render: Pick<ManifiestoRender, 'anchos'> | null): boolean {
  // El ancho de 960 marca la generación actual: los renders que no lo traen son los
  // que tampoco tienen el de 5120 o se generaron antes de DEF-183.
  return !!render && !render.anchos.includes(ANCHO_CELULAR);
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
    // DEF-42: los documentos largos no traen la versión de 5120 px. Y los renders
    // anteriores traen las listas de su versión del renderizador.
    [ANCHOS_RENDER, ...ANCHOS_RENDER_ANTERIORES].some(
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
        h.lqip.length < 4000 &&
        (h.densa === undefined || typeof h.densa === 'boolean'),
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
