/** HU-32: cantidad de sugerencias devueltas al abrir "Elegir del banco". */
export const LIMITE_SUGERENCIAS_BANCO = 6;
/** DEF-224: tope alto para no perder etiquetas al reutilizar una imagen en varios espacios. */
const MAX_ETIQUETAS_IMAGEN = 120;

const INSTRUCCIONES_IA = new Set([
  'usa',
  'usando',
  'usar',
  'utiliza',
  'utilizando',
  'utilizar',
  'muestra',
  'mostrar',
  'mostrando',
  'debe',
  'deben',
]);

const PALABRAS_VACIAS = new Set([
  'la',
  'el',
  'lo',
  'y',
  'e',
  'o',
  'con',
  'sin',
  'del',
  'las',
  'los',
  'una',
  'un',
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
  'contra',
  'bajo',
  'ante',
  'tras',
  'segun',
  'mediante',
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
  'solo',
  'bien',
  'todo',
  'toda',
  'todos',
  'todas',
  'otro',
  'otra',
  'otros',
  'otras',
  'cada',
  'cual',
  'aqui',
  'alli',
  'antes',
  'despues',
  'durante',
  'mientras',
  // DEF-222: palabras de relleno frecuentes en descripciones generadas por la IA.
  ...INSTRUCCIONES_IA,
  // `paso`, `juego`, `puesto`, `nivel`, `pantalla`, `módulo` y `cápsula`
  // son objetos/términos buscables por el creador, no palabras vacías.
  'parte',
  'partes',
  'verse',
  'ver',
  'sirve',
  'colocado',
  'colocada',
  'colocados',
  'colocadas',
  'etapa',
  'actividad',
  'escena',
  'situacion',
  'ejemplo',
  'vista',
  'detalle',
  'elemento',
  'elementos',
  'dentro',
  'junto',
  'cerca',
  'alrededor',
  'haciendo',
  'realizando',
  'forma',
  'manera',
  'tipo',
  'vez',
  'veces',
  'correcto',
  'correcta',
  'correctamente',
  'adecuado',
  'adecuada',
  // Metadatos genéricos de imagen y capturas.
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
  'archivo',
]);

const PALABRAS_OBJETO_BUSCABLES = [
  'nivel',
  'pantalla',
  'modulo',
  'capsula',
  'juego',
  'puesto',
  'paso',
  'objeto',
];

/** DEF-226: prefijos y tokens técnicos frecuentes en nombres de archivo de cámaras y teléfonos. */
const PALABRAS_RUIDO_ARCHIVO = new Set([
  'img',
  'dsc',
  'pxl',
  'vid',
  'dcim',
  'screenshot',
  'screen',
  'shot',
  'photo',
  'pic',
  'camera',
  'cam',
  'mvimg',
  'burst',
  'hdr',
  'raw',
  'scan',
  'untitled',
  'copy',
  'copia',
  'edit',
  'edited',
  'final',
]);

const CODIGO_CAMARA_REGEX =
  /^(?:img|dsc|pxl|vid|wa|mvimg|dcim|screenshot|photo|pic|cam|captura|scan)[a-z]*\d+$/i;

const SIGLAS_TECNICAS_CON_DIGITOS = new Set(['co2', 'h2s', 'no2', 'so2']);

function quitarPrefijoFoto(texto: string): string {
  return texto
    .normalize('NFC')
    .trim()
    .replace(/^(?:(?:una|la|el|mi)\s+)?(?:foto|imagen)\s+(?:de|del)\s+/iu, '')
    .replace(/^(?:(?:una|la|el|mi)\s+)?(?:foto|imagen)\s+/iu, '')
    .trim();
}

/** Devuelve la forma comparable en minúsculas y sin tildes. */
export function claveEtiqueta(palabra: string): string {
  return palabra
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function tieneDiacriticos(palabra: string): boolean {
  const nfd = palabra.normalize('NFD');
  return nfd !== nfd.replace(/[\u0300-\u036f]/g, '');
}

function esRuidoTecnico(clave: string, esNombreArchivo: boolean): boolean {
  if (clave.length < 3) return true;
  if (/^\d+$/.test(clave)) return true;
  if (PALABRAS_RUIDO_ARCHIVO.has(clave)) return true;
  if (CODIGO_CAMARA_REGEX.test(clave)) return true;
  if (/\d{4,}/.test(clave)) return true;
  if (esNombreArchivo && /\d/.test(clave) && !SIGLAS_TECNICAS_CON_DIGITOS.has(clave)) {
    return true;
  }
  return false;
}

function tokenizarConDisplay(
  texto: string,
  esNombreArchivo: boolean,
  incluirPalabrasVacias = false,
): {
  clave: string;
  display: string;
}[] {
  const tokens = texto
    .normalize('NFC')
    .toLowerCase()
    .split(/[^a-záéíóúüñ0-9]+/u);

  const vistos = new Map<string, number>();
  const resultado: { clave: string; display: string }[] = [];

  for (const token of tokens) {
    if (!token) continue;
    const clave = claveEtiqueta(token);
    if (esRuidoTecnico(clave, esNombreArchivo)) continue;
    if (!incluirPalabrasVacias && PALABRAS_VACIAS.has(clave)) continue;
    const indicePrevio = vistos.get(clave);
    if (indicePrevio !== undefined) {
      if (!tieneDiacriticos(resultado[indicePrevio].display) && tieneDiacriticos(token)) {
        resultado[indicePrevio] = { clave, display: token };
      }
      continue;
    }
    vistos.set(clave, resultado.length);
    resultado.push({ clave, display: token });
  }

  return resultado;
}

/**
 * Normaliza un texto en español (sin tildes, minúsculas, sin palabras vacías ni códigos de cámara)
 * y devuelve todos los tokens únicos utilizables para comparar búsquedas.
 */
export function normalizarTextoEtiquetas(texto: string): string[] {
  const textoSinPrefijo = quitarPrefijoFoto(texto);
  const tokens = tokenizarConDisplay(textoSinPrefijo, false);
  const palabrasTexto = textoSinPrefijo
    .normalize('NFC')
    .toLowerCase()
    .split(/[^a-záéíóúüñ0-9]+/u)
    .filter(Boolean);
  if (/^(?:.*\b)?(?:con|sin)\s+(?:una\s+)?(?:foto|imagen)\b/i.test(textoSinPrefijo)) {
    return [];
  }
  if (palabrasTexto.length > 1 && DETERMINANTES.has(claveEtiqueta(palabrasTexto[0]))) {
    return tokenizarConDisplay(palabrasTexto.slice(1).join(' '), false).map(({ clave }) => clave);
  }
  if (palabrasTexto.length !== 1) {
    const claves = tokens.map(({ clave }) => clave);
    const tieneTerminoEspecifico = claves.some((clave) => !esPalabraObjetoBuscable(clave));
    return tieneTerminoEspecifico
      ? claves.filter((clave) => !esPalabraObjetoBuscable(clave))
      : claves;
  }
  return tokens.map(({ clave }) => clave);
}

/**
 * Extrae etiquetas legibles (conservando tildes y ñ) y sin duplicados ni códigos de cámara
 * a partir de las etiquetas previas, la descripción del espacio y el nombre original del archivo.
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
  const entradas: { clave: string; display: string }[] = [
    ...(etiquetasPrevias ?? []).flatMap((etiqueta) => tokenizarConDisplay(etiqueta, false)),
    ...tokenizarConDisplay(descripcion ?? '', false),
    ...tokenizarConDisplay(sinExtension, true),
  ];

  const unicas: string[] = [];
  const indicePorClave = new Map<string, number>();

  for (const { clave, display } of entradas) {
    const existente = indicePorClave.get(clave);
    if (existente !== undefined) {
      if (!tieneDiacriticos(unicas[existente]) && tieneDiacriticos(display)) {
        unicas[existente] = display;
      }
      continue;
    }
    if (unicas.length >= MAX_ETIQUETAS_IMAGEN) continue;
    indicePorClave.set(clave, unicas.length);
    unicas.push(display);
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

export interface SugerenciaImagenBanco<T extends CandidatoImagenBanco> {
  imagen: T;
  coincidencia: boolean;
}

/** OBS-162: relaciona plurales simples en español, incluyendo palabras de 3 letras (gas/gases, luz/luces). */
function sonPluralEquivalente(a: string, b: string): boolean {
  if (a.length < 3 || b.length < 3 || a === b) return false;
  const [corto, largo] = a.length <= b.length ? [a, b] : [b, a];
  if (`${corto}s` === largo || `${corto}es` === largo) return true;
  if (corto.endsWith('z') && `${corto.slice(0, -1)}ces` === largo) return true;
  return false;
}

function esPalabraObjetoBuscable(clave: string): boolean {
  return PALABRAS_OBJETO_BUSCABLES.some(
    (objeto) => objeto === clave || sonPluralEquivalente(objeto, clave),
  );
}

const DETERMINANTES = new Set(['la', 'el', 'lo', 'los', 'las', 'una', 'unos', 'unas', 'del']);

function tokensAlternativosDeObjeto(consulta: string, tokensPrincipales: readonly string[]) {
  // Un prefijo descriptivo no cambia el objeto pedido («foto de un puesto»).
  const frase = consulta.trim().replace(/^(?:fotos?|im[aá]gen(?:es)?)\s+(?:de|del)\s+/iu, '');
  const claves = tokenizarConDisplay(frase, false, true).map(({ clave }) => clave);
  if (claves.some((clave) => INSTRUCCIONES_IA.has(clave))) return [];

  // «El paso» es una búsqueda de objeto. Una frase de relleno como «paso con foto» no lo es.
  const objetos = claves.filter(esPalabraObjetoBuscable);
  const soloObjetos = claves.every((clave) => objetos.includes(clave) || DETERMINANTES.has(clave));
  return tokensPrincipales.length > 0 || soloObjetos
    ? objetos.filter((clave) => !tokensPrincipales.includes(clave))
    : [];
}

function claveNombreImagen(texto: string) {
  return claveEtiqueta(texto)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Relaciona masculino/femenino regular en español (ej. eléctrico/eléctrica, químico/química). */
function sonVarianteGenero(a: string, b: string): boolean {
  if (a.length < 5 || a.length !== b.length || a === b) return false;
  const raiz1 = a.slice(0, -1);
  if (raiz1 === b.slice(0, -1)) {
    const fin = `${a.slice(-1)}${b.slice(-1)}`;
    if (fin === 'oa' || fin === 'ao') return true;
  }
  if (a.length >= 6 && a.slice(0, -2) === b.slice(0, -2)) {
    const fin = `${a.slice(-2)}:${b.slice(-2)}`;
    if (fin === 'os:as' || fin === 'as:os') return true;
  }
  return false;
}

function pesoCoincidenciaToken(etiquetaClave: string, token: string): number {
  if (etiquetaClave === token) return 3;
  if (sonPluralEquivalente(etiquetaClave, token)) return 2.75;
  if (sonVarianteGenero(etiquetaClave, token)) return 2.5;
  if (
    token.length >= 4 &&
    etiquetaClave.length >= 4 &&
    (etiquetaClave.startsWith(token) || token.startsWith(etiquetaClave))
  ) {
    return 2;
  }
  if (token.length >= 4 && etiquetaClave.includes(token)) return 1;
  return 0;
}

function puntuarCoincidencia(
  etiquetasClave: readonly string[],
  tokensConsulta: readonly string[],
  idfPorToken: ReadonlyMap<string, number>,
) {
  if (tokensConsulta.length === 0 || etiquetasClave.length === 0) {
    return { puntaje: 0, coincidencias: 0 };
  }
  let puntaje = 0;
  let coincidencias = 0;

  for (const token of tokensConsulta) {
    let mejor = 0;
    for (const etiqueta of etiquetasClave) {
      const peso = pesoCoincidenciaToken(etiqueta, token);
      if (peso > mejor) mejor = peso;
      if (mejor === 3) break;
    }
    if (mejor > 0) {
      puntaje += mejor * (idfPorToken.get(token) ?? 1);
      coincidencias += 1;
    }
  }

  return { puntaje, coincidencias };
}

/**
 * Ordena las imágenes del banco de la empresa según su similitud por etiquetas
 * ponderada por especificidad (IDF) e indica en cada resultado si hubo coincidencia.
 */
export function sugerirImagenesConCoincidencia<T extends CandidatoImagenBanco>(
  imagenes: readonly T[],
  consulta: string,
  limite = LIMITE_SUGERENCIAS_BANCO,
): SugerenciaImagenBanco<T>[] {
  const literal = claveEtiqueta(consulta.trim());
  const palabraExplicita = PALABRAS_VACIAS.has(literal) ? literal : undefined;
  const tokensConsulta = palabraExplicita ? [palabraExplicita] : normalizarTextoEtiquetas(consulta);
  const preparadas = imagenes.map((imagen) => {
    if (palabraExplicita) {
      const coincide =
        [...imagen.etiquetas, imagen.descripcion ?? ''].some((texto) =>
          tokenizarConDisplay(texto, false, true).some(({ clave }) => clave === palabraExplicita),
        ) ||
        tokenizarConDisplay(imagen.nombreOriginal.replace(/\.[^./\\]+$/, ''), true, true).some(
          ({ clave }) => clave === palabraExplicita,
        );
      return { imagen, claves: coincide ? [palabraExplicita] : [] };
    }
    // Las fotos antiguas pueden tener etiquetas parciales. Sus datos originales siguen disponibles.
    const claves = extraerEtiquetasImagen({
      descripcion: imagen.descripcion,
      nombreOriginal: imagen.nombreOriginal,
      etiquetasPrevias: imagen.etiquetas,
    }).map(claveEtiqueta);
    return { imagen, claves };
  });

  const tokensObjeto = palabraExplicita ? [] : tokensAlternativosDeObjeto(consulta, tokensConsulta);
  let evaluadas = evaluarImagenes(preparadas, tokensConsulta, tokensObjeto);
  // DEF-260: los objetos también sirven como búsqueda alternativa si no hay coincidencias específicas.
  if (tokensObjeto.length > 0 && !evaluadas.some(({ puntaje }) => puntaje > 0)) {
    const porObjeto = preparadas.map(({ imagen, claves }) => ({
      imagen,
      claves: claves.filter(esPalabraObjetoBuscable),
    }));
    evaluadas = evaluarImagenes(porObjeto, tokensObjeto);
  }

  const nombreConsulta = claveNombreImagen(consulta);
  const ordenadas = evaluadas.map((evaluada) => {
    const { imagen, puntaje } = evaluada;
    const nombreSinExtension = imagen.nombreOriginal.replace(/\.[^./\\]+$/, '');
    const nombreExacto =
      puntaje > 0 &&
      (claveNombreImagen(imagen.descripcion ?? '') === nombreConsulta ||
        claveNombreImagen(nombreSinExtension) === nombreConsulta);
    return { ...evaluada, nombreExacto };
  });
  ordenadas.sort((a, b) => {
    if (a.nombreExacto !== b.nombreExacto) return a.nombreExacto ? -1 : 1;
    if (Math.abs(b.puntaje - a.puntaje) > 1e-9) return b.puntaje - a.puntaje;
    if (b.coincidencias !== a.coincidencias) return b.coincidencias - a.coincidencias;
    const diffFecha = b.imagen.creadoEn.getTime() - a.imagen.creadoEn.getTime();
    if (diffFecha !== 0) return diffFecha;
    return a.imagen.id.localeCompare(b.imagen.id);
  });

  return ordenadas.slice(0, Math.max(1, limite)).map(({ imagen, puntaje }) => ({
    imagen,
    coincidencia: puntaje > 0,
  }));
}

function evaluarImagenes<T extends CandidatoImagenBanco>(
  preparadas: readonly { imagen: T; claves: string[] }[],
  tokensConsulta: readonly string[],
  tokensObjeto: readonly string[] = [],
) {
  // DEF-222 y OBS-162: IDF da mayor peso a las palabras específicas frente a palabras muy repetidas.
  const totalImagenes = preparadas.length;
  const idfPorToken = new Map<string, number>();
  for (const token of [...tokensConsulta, ...tokensObjeto]) {
    let df = 0;
    for (const { claves } of preparadas) {
      if (claves.some((clave) => pesoCoincidenciaToken(clave, token) > 0)) {
        df += 1;
      }
    }
    idfPorToken.set(token, Math.log((totalImagenes + 1) / (df + 1)) + 1);
  }

  return preparadas.map(({ imagen, claves }) => {
    const principal = puntuarCoincidencia(claves, tokensConsulta, idfPorToken);
    if (principal.puntaje === 0 || tokensObjeto.length === 0) return { imagen, ...principal };

    // DEF-282: un objeto refuerza la relevancia de una imagen que ya coincide por otra etiqueta.
    const refuerzo = puntuarCoincidencia(
      claves.filter(esPalabraObjetoBuscable),
      tokensObjeto,
      idfPorToken,
    );
    return {
      imagen,
      puntaje: principal.puntaje + refuerzo.puntaje,
      coincidencias: principal.coincidencias + refuerzo.coincidencias,
    };
  });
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
  return sugerirImagenesConCoincidencia(imagenes, consulta, limite).map(({ imagen }) => imagen);
}
