/** HU-32: cantidad de sugerencias devueltas al abrir "Elegir del banco". */
export const LIMITE_SUGERENCIAS_BANCO = 6;
const MAX_ETIQUETAS_IMAGEN = 20;

const PALABRAS_VACIAS = new Set([
  'con',
  'sin',
  'del',
  'las',
  'los',
  'una',
  'uno',
  'unos',
  'unas',
  'para',
  'por',
  'que',
  'como',
  'cuando',
  'donde',
  'sobre',
  'entre',
  'desde',
  'hasta',
  'hacia',
  'este',
  'esta',
  'estos',
  'estas',
  'ese',
  'esa',
  'esos',
  'esas',
  'sus',
  'son',
  'ser',
  'hay',
  'mas',
  'muy',
  'pero',
  'foto',
  'imagen',
  'imagenes',
  'img',
  'jpg',
  'jpeg',
  'png',
  'webp',
  'whatsapp',
  'image',
  'captura',
  'pantalla',
  'archivo',
]);

/**
 * Normaliza un texto en español (sin tildes, minúsculas, sin palabras vacías)
 * y devuelve tokens únicos utilizables como etiquetas de búsqueda.
 */
export function normalizarTextoEtiquetas(texto: string): string[] {
  const limpio = texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  const tokens = limpio.split(/[^a-z0-9]+/u);
  const vistos = new Set<string>();
  const resultado: string[] = [];

  for (const token of tokens) {
    if (token.length < 3) continue;
    if (/^\d+$/.test(token)) continue;
    if (PALABRAS_VACIAS.has(token)) continue;
    if (vistos.has(token)) continue;
    vistos.add(token);
    resultado.push(token);
    if (resultado.length >= MAX_ETIQUETAS_IMAGEN) break;
  }

  return resultado;
}

/**
 * Extrae etiquetas limpias y sin duplicados a partir de la descripción del espacio
 * y del nombre original del archivo (sin extensión).
 */
export function extraerEtiquetasImagen({
  descripcion,
  nombreOriginal,
  etiquetasPrevias,
}: {
  descripcion?: string | null;
  nombreOriginal?: string | null;
  etiquetasPrevias?: readonly string[];
}): string[] {
  const sinExtension = nombreOriginal ? nombreOriginal.replace(/\.[^./\\]+$/, '') : '';
  const combinadas = [
    ...(etiquetasPrevias ?? []),
    ...normalizarTextoEtiquetas(descripcion ?? ''),
    ...normalizarTextoEtiquetas(sinExtension),
  ];

  const unicas: string[] = [];
  const vistos = new Set<string>();
  for (const etiqueta of combinadas) {
    for (const token of normalizarTextoEtiquetas(etiqueta)) {
      if (vistos.has(token)) continue;
      vistos.add(token);
      unicas.push(token);
      if (unicas.length >= MAX_ETIQUETAS_IMAGEN) return unicas;
    }
  }
  return unicas;
}

export interface CandidatoImagenBanco {
  id: string;
  nombreOriginal: string;
  descripcion: string | null;
  etiquetas: string[];
  creadoEn: Date;
}

function puntuarCoincidencia(etiquetas: readonly string[], tokensConsulta: readonly string[]) {
  if (tokensConsulta.length === 0 || etiquetas.length === 0) {
    return { puntaje: 0, coincidencias: 0 };
  }
  let puntaje = 0;
  let coincidencias = 0;

  for (const token of tokensConsulta) {
    let mejor = 0;
    for (const etiqueta of etiquetas) {
      if (etiqueta === token) {
        mejor = 3;
        break;
      }
      if (
        token.length >= 4 &&
        etiqueta.length >= 4 &&
        (etiqueta.startsWith(token) || token.startsWith(etiqueta))
      ) {
        mejor = Math.max(mejor, 2);
      } else if (token.length >= 4 && etiqueta.includes(token)) {
        mejor = Math.max(mejor, 1);
      }
    }
    if (mejor > 0) {
      puntaje += mejor;
      coincidencias += 1;
    }
  }

  return { puntaje, coincidencias };
}

/**
 * Ordena las imágenes del banco de la empresa según su similitud por etiquetas
 * respecto a la consulta dada y devuelve como máximo `limite` (por defecto 6).
 */
export function sugerirImagenesPorEtiquetas<T extends CandidatoImagenBanco>(
  imagenes: readonly T[],
  consulta: string,
  limite = LIMITE_SUGERENCIAS_BANCO,
): T[] {
  const tokensConsulta = normalizarTextoEtiquetas(consulta);
  const evaluadas = imagenes.map((imagen) => {
    const etiquetasEfectivas =
      imagen.etiquetas.length > 0
        ? imagen.etiquetas
        : extraerEtiquetasImagen({
            descripcion: imagen.descripcion,
            nombreOriginal: imagen.nombreOriginal,
          });
    const { puntaje, coincidencias } = puntuarCoincidencia(etiquetasEfectivas, tokensConsulta);
    return { imagen, puntaje, coincidencias };
  });

  evaluadas.sort((a, b) => {
    if (b.puntaje !== a.puntaje) return b.puntaje - a.puntaje;
    if (b.coincidencias !== a.coincidencias) return b.coincidencias - a.coincidencias;
    const diffFecha = b.imagen.creadoEn.getTime() - a.imagen.creadoEn.getTime();
    if (diffFecha !== 0) return diffFecha;
    return a.imagen.id.localeCompare(b.imagen.id);
  });

  return evaluadas.slice(0, Math.max(1, limite)).map(({ imagen }) => imagen);
}
