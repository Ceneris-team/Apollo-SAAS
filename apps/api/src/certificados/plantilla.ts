import {
  PDFDocument,
  StandardFonts,
  degrees,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
  type RGB,
} from 'pdf-lib';
import { create as crearQr } from 'qrcode';

/**
 * HU-57 (APO-262): plantilla del certificado, versión 1.
 *
 * A4 horizontal con el logo, los colores y la razón social de la empresa;
 * nombre, documento, capacitación, nota y fecha (CA3); hasta tres firmas y un
 * QR vectorial que lleva a la verificación pública con el código único.
 *
 * Es una función pura: recibe los datos ya copiados en el certificado y las
 * imágenes en PNG, y devuelve los bytes del PDF. No lee la BD ni archivos.
 */

/** Tema Apollo por defecto (TEMA_APOLLO en @apollo/shared). */
const PRIMARIO_APOLLO = '#1a5fd0';

export interface FirmaPlantilla {
  nombre: string;
  cargo?: string | null;
  /** PNG de la firma ya normalizado; null = solo la línea con nombre y cargo. */
  imagenPng?: Uint8Array | null;
}

export interface DatosPlantilla {
  codigo: string;
  /** URL pública de verificación que va en el QR. */
  urlVerificacion: string;
  nombreCompleto: string;
  tipoDocumento: 'DNI' | 'CE' | null;
  numeroDocumento: string | null;
  capacitacionTitulo: string;
  /** Nota sobre 20. */
  nota: number;
  aprobadoEn: Date;
  empresaRazonSocial: string;
  logoPng?: Uint8Array | null;
  colorPrimario?: string | null;
  colorAcento?: string | null;
  firmas: FirmaPlantilla[];
  /** Marca de agua «VISTA PREVIA» para la pantalla de configuración. */
  vistaPrevia?: boolean;
}

const ANCHO = 841.89;
const ALTO = 595.28;
const MARGEN = 28;
const TINTA = rgb(0.13, 0.15, 0.2);
const GRIS = rgb(0.42, 0.45, 0.5);
const GRIS_CLARO = rgb(0.85, 0.87, 0.9);

/**
 * Pie de la firma (DEF-215). La raya de la firma, el filete del pie y el alto
 * libre entre ambos. El nombre y el cargo se reparten dentro de ese alto: nunca
 * pueden bajar hasta el filete ni hasta la fila de «Código:» y la URL.
 */
const LINEA_FIRMA = 104;
/** Filete gris del pie de página. */
const FILETE_PIE = MARGEN + 16;
/** Aire entre la última línea del cargo y el filete (deja sitio a las colas). */
const AIRE_PIE = 5;
/** Hueco entre la raya de la firma y la primera línea del nombre. */
const AIRE_FIRMA = 4;
/** Separación entre el bloque del nombre y el del cargo. */
const HUECO_NOMBRE_CARGO = 2;
/** Espacio añadido a cada línea del pie de la firma. */
const INTERLINEA_FIRMA = 0.5;
const MAX_FILAS_FIRMA = 3;
const SIZE_NOMBRE_FIRMA = 9;
const SIZE_CARGO_FIRMA = 8;
const SIZE_MIN_FIRMA = 5;

/** Geometría del pie de la firma; las pruebas comprueban que nada la invade. */
export const GEOMETRIA_FIRMA = {
  lineaFirma: LINEA_FIRMA,
  filetePie: FILETE_PIE,
  aireFirma: AIRE_FIRMA,
  airePie: AIRE_PIE,
  /** Alto libre para el nombre y el cargo bajo la raya de la firma. */
  alto: LINEA_FIRMA - AIRE_FIRMA - FILETE_PIE - AIRE_PIE,
} as const;

const formatoNota = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
const formatoFecha = new Intl.DateTimeFormat('es-PE', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'America/Lima',
});

export function notaCertificado(nota: number) {
  return `${formatoNota.format(nota)} / 20`;
}

export function fechaCertificado(fecha: Date) {
  return formatoFecha.format(fecha);
}

/** D3: sin documento registrado se imprime «—». */
export function documentoCertificado(tipo: 'DNI' | 'CE' | null, numero: string | null) {
  if (!numero) return 'Documento: —';
  return `${tipo === 'CE' ? 'Carné de extranjería' : 'DNI'} ${numero}`;
}

function color(hex: string | null | undefined, porDefecto: string): RGB {
  const valor = hex && /^#[0-9a-f]{6}$/i.test(hex) ? hex : porDefecto;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(valor.slice(i, i + 2), 16) / 255);
  return rgb(r, g, b);
}

/** Mezcla un color con blanco (peso 0 = color, 1 = blanco). */
function aclarar(c: RGB, peso: number): RGB {
  return rgb(
    c.red + (1 - c.red) * peso,
    c.green + (1 - c.green) * peso,
    c.blue + (1 - c.blue) * peso,
  );
}

/**
 * Las fuentes estándar del PDF solo traen el juego WinAnsi (español completo:
 * tildes, ñ, ü, ¿, ¡). Lo que no esté se quita la tilde o se reemplaza, para que
 * un carácter raro en un nombre no impida emitir el certificado.
 */
/** Letras que NFD no separa en letra base más tilde. */
const EQUIVALENCIAS: Record<string, string> = {
  Đ: 'D',
  đ: 'd',
  Ł: 'L',
  ł: 'l',
  Ħ: 'H',
  ħ: 'h',
  ı: 'i',
};
const TILDES = new RegExp('[\\u0300-\\u036f]', 'g');

export function textoImprimible(font: PDFFont, texto: string) {
  const disponibles = new Set(font.getCharacterSet());
  return Array.from(texto.replace(/[\r\n\t]+/g, ' '))
    .map((caracter) => {
      if (disponibles.has(caracter.codePointAt(0)!)) return caracter;
      const base = (EQUIVALENCIAS[caracter] ?? caracter).normalize('NFD').replace(TILDES, '');
      return Array.from(base).every((c) => disponibles.has(c.codePointAt(0)!)) ? base : '?';
    })
    .join('');
}

function centrado(
  page: PDFPage,
  texto: string,
  y: number,
  font: PDFFont,
  size: number,
  tinta: RGB,
  centroX = ANCHO / 2,
) {
  const limpio = textoImprimible(font, texto);
  page.drawText(limpio, {
    x: centroX - font.widthOfTextAtSize(limpio, size) / 2,
    y,
    size,
    font,
    color: tinta,
  });
}

/** Tamaño de letra que hace caber `texto` en `ancho`, sin bajar de `minimo`. */
function tamanoQueCabe(
  font: PDFFont,
  texto: string,
  maximo: number,
  minimo: number,
  ancho: number,
) {
  let size = maximo;
  while (size > minimo && font.widthOfTextAtSize(texto, size) > ancho) size -= 0.5;
  return size;
}

/** Corta `texto` en líneas que caben en `ancho`; la última lleva «…» si sobra. */
export function lineas(font: PDFFont, texto: string, size: number, ancho: number, maximo: number) {
  const palabras = textoImprimible(font, texto).split(/\s+/).filter(Boolean);
  const resultado: string[] = [];
  let actual = '';
  for (const palabra of palabras) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (font.widthOfTextAtSize(prueba, size) <= ancho || !actual) actual = prueba;
    else {
      resultado.push(actual);
      actual = palabra;
    }
  }
  if (actual) resultado.push(actual);
  return recortar(font, resultado, size, ancho, maximo);
}

/** Deja `maximo` filas como mucho; marca con «…» que se recortó texto. */
function recortar(font: PDFFont, filas: string[], size: number, ancho: number, maximo: number) {
  if (filas.length <= maximo) return filas;
  const visibles = filas.slice(0, maximo);
  let ultima = `${visibles[maximo - 1]}…`;
  while (font.widthOfTextAtSize(ultima, size) > ancho && ultima.length > 1)
    ultima = `${ultima.slice(0, -2).trimEnd()}…`;
  visibles[maximo - 1] = ultima;
  return visibles;
}

/** Corta `texto` en todas las líneas que hagan falta para `ancho`, sin recortar. */
function envolver(font: PDFFont, texto: string, size: number, ancho: number) {
  const palabras = texto.split(/\s+/).filter(Boolean);
  const filas: string[] = [];
  let actual = '';
  for (const palabra of palabras) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (font.widthOfTextAtSize(prueba, size) <= ancho || !actual) actual = prueba;
    else {
      filas.push(actual);
      actual = palabra;
    }
  }
  if (actual) filas.push(actual);
  return filas;
}

/**
 * DEF-95: el nombre se muestra COMPLETO, nunca recortado con «…». Se busca la
 * letra más grande que lo deje caber en dos líneas; si ni al mínimo entra (un
 * nombre de 240 caracteres, el máximo que admite Apollo), se pasa a tres.
 */
export function repartirNombre(font: PDFFont, texto: string, ancho: number) {
  const intentos: Array<{ maxFilas: number; desde: number; hasta: number }> = [
    { maxFilas: 1, desde: 30, hasta: 22 },
    { maxFilas: 2, desde: 22, hasta: 16 },
    { maxFilas: 3, desde: 16, hasta: 9 },
  ];
  for (const { maxFilas, desde, hasta } of intentos) {
    for (let size = desde; size >= hasta; size -= 0.5) {
      const filas = envolver(font, texto, size, ancho);
      const cabe = filas.every((f) => font.widthOfTextAtSize(f, size) <= ancho);
      if (filas.length <= maxFilas && cabe) return { size, filas };
    }
  }
  // Caso extremo (una sola palabra larguísima): la letra mínima, sin recortar.
  return { size: 9, filas: envolver(font, texto, 9, ancho) };
}

function encajar(imagen: PDFImage, anchoMax: number, altoMax: number) {
  const escala = Math.min(anchoMax / imagen.width, altoMax / imagen.height, 1);
  return { width: imagen.width * escala, height: imagen.height * escala };
}

/**
 * Corta `texto` en filas que caben en `ancho`, partiendo también las palabras
 * que por sí solas se pasan de ancho (un cargo sin espacios, por ejemplo).
 */
function filasFirma(font: PDFFont, texto: string, size: number, ancho: number) {
  return envolver(font, texto, size, ancho).flatMap((fila) => {
    const partes: string[] = [];
    let parte = '';
    for (const caracter of fila) {
      if (parte && font.widthOfTextAtSize(parte + caracter, size) > ancho) {
        partes.push(parte);
        parte = '';
      }
      parte += caracter;
    }
    return [...partes, parte];
  });
}

export interface TextoFirma {
  size: number;
  filas: string[];
}

export interface FilaFirma {
  texto: string;
  size: number;
  /** Base de la línea, en puntos del PDF. */
  y: number;
  esCargo: boolean;
}

export interface BloqueFirma {
  nombre: TextoFirma;
  cargo: TextoFirma | null;
  /** Alto que ocupa el bloque bajo la raya de la firma, en puntos. */
  alto: number;
  /** Cada línea ya situada; la más baja nunca llega al filete del pie. */
  filas: FilaFirma[];
}

function altoBloque(nombre: TextoFirma, cargo: TextoFirma | null) {
  const alto = nombre.filas.length * (nombre.size + INTERLINEA_FIRMA);
  if (!cargo?.filas.length) return alto;
  return alto + HUECO_NOMBRE_CARGO + cargo.filas.length * (cargo.size + INTERLINEA_FIRMA);
}

/** Sitúa las líneas del nombre y del cargo bajo la raya de la firma. */
function situar(nombre: TextoFirma, cargo: TextoFirma | null): FilaFirma[] {
  const filas: FilaFirma[] = [];
  let y = LINEA_FIRMA - AIRE_FIRMA;
  for (const [parte, esCargo] of [
    [nombre, false],
    [cargo, true],
  ] as const) {
    if (!parte?.filas.length) continue;
    for (const texto of parte.filas) {
      y -= parte.size + INTERLINEA_FIRMA;
      filas.push({ texto, size: parte.size, y, esCargo });
    }
    y -= HUECO_NOMBRE_CARGO;
  }
  return filas;
}

function bloque(nombre: TextoFirma, cargo: TextoFirma | null): BloqueFirma {
  return { nombre, cargo, alto: altoBloque(nombre, cargo), filas: situar(nombre, cargo) };
}

/**
 * DEF-215: reparte el nombre y el cargo de un firmante bajo la raya de la firma
 * sin pasar de `altoDisponible`, para que la última línea nunca caiga sobre el
 * filete del pie ni sobre «Código:» y la URL.
 *
 * Busca la letra más grande (de 9/8 pt a 5 pt) con la que ambos textos entren
 * completos en tres filas como mucho y quepan en el alto. Solo si ni al mínimo
 * caben — un ancho de columna ridículo— recorta con «…», que es preferible a
 * escribir encima del pie.
 */
export function repartirFirma(
  fuenteNombre: PDFFont,
  fuenteCargo: PDFFont,
  nombre: string,
  cargo: string | null | undefined,
  ancho: number,
  altoDisponible: number,
): BloqueFirma {
  const limpioNombre = textoImprimible(fuenteNombre, nombre);
  const limpioCargo = cargo ? textoImprimible(fuenteCargo, cargo) : '';
  const diferencia = SIZE_NOMBRE_FIRMA - SIZE_CARGO_FIRMA;

  for (let size = SIZE_NOMBRE_FIRMA; size >= SIZE_MIN_FIRMA; size -= 0.5) {
    const sizeCargo = Math.max(SIZE_MIN_FIRMA - 0.5, size - diferencia);
    const filasNombre = filasFirma(fuenteNombre, limpioNombre, size, ancho);
    const filasCargo = limpioCargo ? filasFirma(fuenteCargo, limpioCargo, sizeCargo, ancho) : [];
    if (filasNombre.length > MAX_FILAS_FIRMA || filasCargo.length > MAX_FILAS_FIRMA) continue;
    const parteNombre = { size, filas: filasNombre };
    const parteCargo = limpioCargo ? { size: sizeCargo, filas: filasCargo } : null;
    const alto = altoBloque(parteNombre, parteCargo);
    if (alto <= altoDisponible) return bloque(parteNombre, parteCargo);
  }

  // Ni con la letra más pequeña entra: se reparten las filas que sí caben.
  const size = SIZE_MIN_FIRMA;
  const sizeCargo = SIZE_MIN_FIRMA - 0.5;
  let maxNombre = MAX_FILAS_FIRMA;
  let maxCargo = limpioCargo ? MAX_FILAS_FIRMA : 0;
  const altoDe = (n: number, c: number) =>
    n * (size + INTERLINEA_FIRMA) +
    (c ? HUECO_NOMBRE_CARGO + c * (sizeCargo + INTERLINEA_FIRMA) : 0);
  while (altoDe(maxNombre, maxCargo) > altoDisponible && maxNombre + maxCargo > 1) {
    if (maxCargo > 1 && maxCargo >= maxNombre) maxCargo -= 1;
    else if (maxNombre > 1) maxNombre -= 1;
    else maxCargo -= 1;
  }
  const parteNombre = {
    size,
    filas: recortar(
      fuenteNombre,
      filasFirma(fuenteNombre, limpioNombre, size, ancho),
      size,
      ancho,
      maxNombre,
    ),
  };
  const parteCargo =
    limpioCargo && maxCargo
      ? {
          size: sizeCargo,
          filas: recortar(
            fuenteCargo,
            filasFirma(fuenteCargo, limpioCargo, sizeCargo, ancho),
            sizeCargo,
            ancho,
            maxCargo,
          ),
        }
      : null;
  return bloque(parteNombre, parteCargo);
}

function dibujarQr(page: PDFPage, contenido: string, x: number, y: number, lado: number) {
  const qr = crearQr(contenido, { errorCorrectionLevel: 'M' });
  const modulos = qr.modules.size;
  const celda = lado / modulos;
  page.drawRectangle({
    x: x - 4,
    y: y - 4,
    width: lado + 8,
    height: lado + 8,
    color: rgb(1, 1, 1),
  });
  for (let fila = 0; fila < modulos; fila++)
    for (let col = 0; col < modulos; col++)
      if (qr.modules.get(fila, col))
        page.drawRectangle({
          x: x + col * celda,
          // El QR crece hacia abajo; el PDF, hacia arriba.
          y: y + lado - (fila + 1) * celda,
          width: celda + 0.02,
          height: celda + 0.02,
          color: rgb(0, 0, 0),
        });
}

export async function renderCertificadoPdf(datos: DatosPlantilla): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Certificado ${datos.codigo}`);
  pdf.setAuthor(datos.empresaRazonSocial);
  pdf.setSubject(`Certificado de aprobación: ${datos.capacitacionTitulo}`);
  pdf.setKeywords([datos.codigo]);
  pdf.setCreator('Apollo');
  pdf.setProducer('Apollo');
  pdf.setLanguage('es-PE');
  pdf.setCreationDate(datos.aprobadoEn);
  pdf.setModificationDate(datos.aprobadoEn);

  const page = pdf.addPage([ANCHO, ALTO]);
  const [sans, negrita, serif] = await Promise.all([
    pdf.embedFont(StandardFonts.Helvetica),
    pdf.embedFont(StandardFonts.HelveticaBold),
    pdf.embedFont(StandardFonts.TimesRomanBold),
  ]);
  const primario = color(datos.colorPrimario, PRIMARIO_APOLLO);
  const acento = color(datos.colorAcento ?? datos.colorPrimario, PRIMARIO_APOLLO);

  // Marco: banda de color a la izquierda y doble filete.
  page.drawRectangle({ x: 0, y: 0, width: ANCHO, height: ALTO, color: rgb(1, 1, 1) });
  page.drawRectangle({ x: 0, y: 0, width: 14, height: ALTO, color: primario });
  page.drawRectangle({ x: 14, y: 0, width: 4, height: ALTO, color: aclarar(acento, 0.45) });
  page.drawRectangle({
    x: MARGEN,
    y: MARGEN - 8,
    width: ANCHO - MARGEN - 20,
    height: ALTO - 2 * MARGEN + 16,
    borderColor: primario,
    borderWidth: 1.6,
  });
  page.drawRectangle({
    x: MARGEN + 6,
    y: MARGEN - 2,
    width: ANCHO - MARGEN - 32,
    height: ALTO - 2 * MARGEN + 4,
    borderColor: aclarar(acento, 0.55),
    borderWidth: 0.6,
  });

  const centro = (MARGEN + 6 + (ANCHO - 26)) / 2;
  const anchoUtil = ANCHO - 2 * MARGEN - 120;

  // Encabezado: logo de la empresa (o su razón social si no tiene logo).
  const techo = ALTO - MARGEN - 14;
  if (datos.logoPng) {
    const logo = await pdf.embedPng(datos.logoPng);
    const medida = encajar(logo, 190, 62);
    page.drawImage(logo, { ...medida, x: centro - medida.width / 2, y: techo - medida.height });
  } else {
    const nombre = textoImprimible(negrita, datos.empresaRazonSocial.toUpperCase());
    centrado(
      page,
      nombre,
      techo - 26,
      negrita,
      tamanoQueCabe(negrita, nombre, 16, 9, 420),
      primario,
      centro,
    );
  }

  // Título.
  centrado(page, 'CERTIFICADO', 432, negrita, 38, primario, centro);
  const sub = 'D E   A P R O B A C I Ó N';
  centrado(page, sub, 410, sans, 11, acento, centro);
  page.drawLine({
    start: { x: centro - 60, y: 398 },
    end: { x: centro + 60, y: 398 },
    thickness: 1,
    color: aclarar(acento, 0.3),
  });

  // Persona (CA3: nombre y DNI).
  centrado(
    page,
    `${datos.empresaRazonSocial} otorga el presente certificado a`,
    374,
    sans,
    11.5,
    GRIS,
    centro,
  );
  const nombre = textoImprimible(serif, datos.nombreCompleto);
  // DEF-95: el nombre se reparte en las líneas que haga falta (hasta tres) en vez
  // de encogerse hasta ser ilegible, salirse del marco o quedar recortado.
  const { size: sizeNombre, filas: nombreLineas } = repartirNombre(serif, nombre, anchoUtil);
  nombreLineas.forEach((linea, i) =>
    centrado(page, linea, 340 - i * (sizeNombre + 4), serif, sizeNombre, TINTA, centro),
  );
  const yDocumento = 340 - (nombreLineas.length - 1) * (sizeNombre + 4) - 20;
  centrado(
    page,
    documentoCertificado(datos.tipoDocumento, datos.numeroDocumento),
    yDocumento,
    sans,
    11,
    GRIS,
    centro,
  );

  // Capacitación (CA3), hasta dos líneas.
  const yCurso = yDocumento - 26;
  const yTitulo = yDocumento - 52;
  centrado(
    page,
    'por haber completado y aprobado la capacitación',
    yCurso,
    sans,
    11.5,
    GRIS,
    centro,
  );
  const sizeCurso = tamanoQueCabe(negrita, datos.capacitacionTitulo, 18, 13, anchoUtil * 2);
  const titulo = lineas(negrita, datos.capacitacionTitulo, sizeCurso, anchoUtil, 2);
  titulo.forEach((linea, i) =>
    centrado(page, linea, yTitulo - i * (sizeCurso + 4), negrita, sizeCurso, primario, centro),
  );

  // Nota y fecha (CA3).
  const filaDatos = yTitulo - titulo.length * (sizeCurso + 4) - 14;
  const nota = `Nota final: ${notaCertificado(datos.nota)}`;
  const fecha = `Fecha de aprobación: ${fechaCertificado(datos.aprobadoEn)}`;
  const separador = '   ·   ';
  const filaCompleta = `${nota}${separador}${fecha}`;
  const inicioFila = centro - sans.widthOfTextAtSize(textoImprimible(sans, filaCompleta), 11) / 2;
  page.drawText(textoImprimible(negrita, nota), {
    x: inicioFila,
    y: filaDatos,
    size: 11,
    font: negrita,
    color: TINTA,
  });
  page.drawText(textoImprimible(sans, `${separador}${fecha}`), {
    x: inicioFila + negrita.widthOfTextAtSize(textoImprimible(negrita, nota), 11),
    y: filaDatos,
    size: 11,
    font: sans,
    color: TINTA,
  });

  // Firmas (CA3), centradas en el espacio que deja el QR.
  const firmas = datos.firmas.length
    ? datos.firmas.slice(0, 3)
    : [{ nombre: datos.empresaRazonSocial, cargo: 'Firma institucional', imagenPng: null }];
  const ladoQr = 74;
  const zonaFirmas = { desde: MARGEN + 30, hasta: ANCHO - MARGEN - 30 - ladoQr - 40 };
  const anchoFirma = Math.min(190, (zonaFirmas.hasta - zonaFirmas.desde) / firmas.length - 20);
  const paso = (zonaFirmas.hasta - zonaFirmas.desde) / firmas.length;
  // DEF-215: el nombre y el cargo se reparten dentro del alto que queda entre la
  // raya de la firma y el filete del pie, para que nunca lo tachen ni se encimen
  // con «Código:» y la URL.
  const altoFirma = GEOMETRIA_FIRMA.alto;
  for (const [i, firma] of firmas.entries()) {
    const cx = zonaFirmas.desde + paso * i + paso / 2;
    if (firma.imagenPng) {
      const imagen = await pdf.embedPng(firma.imagenPng);
      const medida = encajar(imagen, anchoFirma, 50);
      page.drawImage(imagen, { ...medida, x: cx - medida.width / 2, y: LINEA_FIRMA + 3 });
    }
    page.drawLine({
      start: { x: cx - anchoFirma / 2, y: LINEA_FIRMA },
      end: { x: cx + anchoFirma / 2, y: LINEA_FIRMA },
      thickness: 0.8,
      color: TINTA,
    });
    const pie = repartirFirma(negrita, sans, firma.nombre, firma.cargo, anchoFirma, altoFirma);
    for (const fila of pie.filas)
      centrado(
        page,
        fila.texto,
        fila.y,
        fila.esCargo ? sans : negrita,
        fila.size,
        fila.esCargo ? GRIS : TINTA,
        cx,
      );
  }

  // QR y código único para verificar.
  const xQr = ANCHO - MARGEN - 30 - ladoQr;
  const yQr = MARGEN + 30;
  dibujarQr(page, datos.urlVerificacion, xQr, yQr, ladoQr);
  const etiqueta = 'Verifica este certificado';
  centrado(page, etiqueta, yQr - 12, sans, 6.5, GRIS, xQr + ladoQr / 2);
  page.drawText(`Código: ${datos.codigo}`, {
    x: MARGEN + 30,
    y: MARGEN + 4,
    size: 7,
    font: sans,
    color: GRIS,
  });
  const url = textoImprimible(sans, datos.urlVerificacion);
  page.drawText(url, {
    x: ANCHO - MARGEN - 30 - sans.widthOfTextAtSize(url, 6.5),
    y: MARGEN + 4,
    size: 6.5,
    font: sans,
    color: GRIS,
  });
  page.drawLine({
    start: { x: MARGEN + 30, y: FILETE_PIE },
    end: { x: ANCHO - MARGEN - 30, y: FILETE_PIE },
    thickness: 0.4,
    color: GRIS_CLARO,
  });

  if (datos.vistaPrevia) {
    const marca = 'VISTA PREVIA';
    page.drawText(marca, {
      x: ANCHO / 2 - negrita.widthOfTextAtSize(marca, 90) / 2 + 60,
      y: ALTO / 2 - 140,
      size: 90,
      font: negrita,
      color: rgb(0.85, 0.1, 0.1),
      opacity: 0.12,
      rotate: degrees(20),
    });
  }

  return pdf.save();
}
