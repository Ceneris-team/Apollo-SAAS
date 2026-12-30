import { BadRequestException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';

/** HU-31: tamaño máximo permitido por imagen (10 MB). */
export const MAX_IMAGEN_JUEGO_BYTES = 10 * 1024 * 1024;
/** HU-31: dimensiones uniformes (4:3) para todas las tarjetas de los juegos. */
export const IMAGEN_JUEGO_ANCHO = 960;
export const IMAGEN_JUEGO_ALTO = 720;
const CALIDAD_WEBP = 82;
export const MAX_IMAGEN_JUEGO_VARIANTE_BYTES = 200 * 1024;
export const IMAGEN_JUEGO_ANCHO_MOVIL = 480;
export const IMAGEN_JUEGO_ALTO_MOVIL = 360;
/** DEF-204: cubre cámaras móviles actuales (48 MP, 50 MP, 64 MP, 108 MP) protegiendo contra decompression bombs. */
const MAX_PIXELES_ENTRADA = 120_000_000;
/** OBS-158: umbral a partir del cual limpiamos la caché de libvips para no retener RAM alta. */
const UMBRAL_FOTO_GRANDE_PIXELES = 20_000_000;
// DEF-259: la recodificación histórica a resolución completa supera el presupuesto de RAM por encima de 64 MP.
const MAX_PIXELES_RECODIFICACION_HISTORICA = 64_000_000;
const UMBRAL_PROCESAMIENTO_EXCLUSIVO = 48_000_000;
// DEF-259: un WebP se descomprime entero en RAM. Por encima de 64 MP se reduce al abrirlo.
const PIXELES_WEBP_REDUCIDO = 24_000_000;

// OBS-158: acota la caché de libvips para mantener estable el consumo de RAM del proceso API.
sharp.cache({ memory: 32, files: 0, items: 10 });

// DEF-259: dos fotos pesadas nunca se procesan a la vez, porque juntas agotan la RAM del contenedor.
// - normal (< 20 MP): hasta dos a la vez.
// - pesada (de 20 a 48 MP): una a la vez; puede acompañarla una normal.
// - exclusiva (>= 48 MP): sola.
type CargaImagen = 'normal' | 'pesada' | 'exclusiva';
const MAX_PROCESOS_IMAGEN = 2;
const cargasActivas: CargaImagen[] = [];
const colaImagenLocal: Array<{ carga: CargaImagen; comenzar: () => void }> = [];
// DEF-279: rechazar la foto no detiene libvips, así que el tope solo corta casos anómalos. Con margen: una
// foto válida de 48 MP o más roza los 10 s si el servidor está ocupado.
const TIEMPO_MAXIMO_PROCESAMIENTO_MS = 30_000;
// DEF-279: buscar copias anteriores a HT-21 es opcional. No puede agotar el tiempo de guardar la foto.
const TIEMPO_MAXIMO_HUELLA_HISTORICA_MS = 5_000;
const TIEMPO_OBJETIVO_TOTAL_MS = 8_000;

function cargaImagen(pixeles: number): CargaImagen {
  if (pixeles >= UMBRAL_PROCESAMIENTO_EXCLUSIVO) return 'exclusiva';
  return pixeles >= UMBRAL_FOTO_GRANDE_PIXELES ? 'pesada' : 'normal';
}

function puedeComenzar(carga: CargaImagen): boolean {
  if (cargasActivas.length === 0) return true;
  if (carga === 'exclusiva' || cargasActivas.includes('exclusiva')) return false;
  if (cargasActivas.length >= MAX_PROCESOS_IMAGEN) return false;
  return carga === 'normal' || !cargasActivas.includes('pesada');
}

function admitirImagenes() {
  for (let i = 0; i < colaImagenLocal.length;) {
    const siguiente = colaImagenLocal[i];
    if (puedeComenzar(siguiente.carga)) {
      colaImagenLocal.splice(i, 1);
      cargasActivas.push(siguiente.carga);
      siguiente.comenzar();
    } else if (siguiente.carga === 'pesada') {
      // Una normal puede adelantar a la pesada que espera a otra pesada.
      i += 1;
    } else {
      // Nadie adelanta a una exclusiva: si no, podría no comenzar nunca.
      return;
    }
  }
}

async function conLimiteImagen<T>(pixeles: number, tarea: () => Promise<T>): Promise<T> {
  const carga = cargaImagen(pixeles);
  await new Promise<void>((comenzar) => {
    colaImagenLocal.push({ carga, comenzar });
    admitirImagenes();
  });
  // Un timeout HTTP no interrumpe libvips. La reserva dura hasta que libera el procesamiento.
  const ejecucion = Promise.resolve()
    .then(tarea)
    .finally(() => {
      cargasActivas.splice(cargasActivas.indexOf(carga), 1);
      admitirImagenes();
    });
  let temporizador: NodeJS.Timeout | undefined;
  const limite = new Promise<never>((_, rechazar) => {
    temporizador = setTimeout(
      () => rechazar(new BadRequestException('El procesamiento de la imagen tardó demasiado.')),
      TIEMPO_MAXIMO_PROCESAMIENTO_MS,
    );
  });
  try {
    return await Promise.race([ejecucion, limite]);
  } finally {
    if (temporizador) clearTimeout(temporizador);
  }
}

function dimensionesTrasRotacion(
  metadatos: sharp.Metadata,
): { width: number; height: number } | null {
  if (!metadatos.width || !metadatos.height) return null;
  const orientacion = metadatos.orientation ?? 1;
  if (orientacion >= 5 && orientacion <= 8) {
    return { width: metadatos.height, height: metadatos.width };
  }
  return { width: metadatos.width, height: metadatos.height };
}

export const MSJ_IMAGEN_MUY_GRANDE = 'La imagen no puede superar los 10 MB.';
export const MSJ_IMAGEN_MUY_GRANDE_PIXELES =
  'La imagen supera la resolución máxima permitida (120 megapíxeles).';
export const MSJ_IMAGEN_FORMATO = 'Selecciona una imagen JPG, PNG o WebP.';
export const MSJ_IMAGEN_INVALIDA = 'La imagen es inválida o está dañada.';
export const MSJ_IMAGEN_ANIMADA =
  'No se permiten imágenes animadas. Sube una imagen estática JPG, PNG o WebP.';
export const MSJ_RECORTE_INVALIDO = 'El área de recorte no es válida.';

export interface RecorteNormalizado {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

export interface ImagenJuegoProcesada {
  contenido: Uint8Array<ArrayBuffer>;
  contenidoMovil: Uint8Array<ArrayBuffer>;
  formato: 'webp';
  ancho: number;
  alto: number;
  anchoMovil: number;
  altoMovil: number;
  bytes: number;
  bytesMovil: number;
  sha256: string;
  /** DEF-243: huellas SHA-256 del formato WebP previo a HT-21 para evitar duplicar fotos históricas. */
  sha256Anteriores: string[];
  nombreOriginal: string;
}

async function crearVarianteWebp(
  origen: Buffer,
  ancho: number,
  alto: number,
): Promise<{ contenido: Uint8Array<ArrayBuffer>; ancho: number; alto: number; bytes: number }> {
  // DEF-5022/DEF-255: conserva las sombras y la transparencia gradualmente.
  // Baja alphaQuality antes de aplicar fondo blanco.
  for (const alphaQuality of [100, 60, 30]) {
    for (const calidad of [82, 74, 66, 58, 50, 42, 34]) {
      const { data, info } = await sharp(origen)
        .resize(ancho, alto, { fit: 'cover', position: 'centre' })
        .webp({
          quality: calidad,
          alphaQuality,
          effort: 4,
          smartSubsample: true,
        })
        .toBuffer({ resolveWithObject: true });
      if (data.length < MAX_IMAGEN_JUEGO_VARIANTE_BYTES) {
        return {
          contenido: Uint8Array.from(data),
          ancho: info.width,
          alto: info.height,
          bytes: data.length,
        };
      }
    }
  }

  // DEF-255: las transparencias complejas conservan gran parte del canal alfa
  // incluso a calidad baja. Si no alcanzan 200 KB, se aplana sobre blanco; así
  // el archivo queda rápido y visible sin rechazar la foto.
  const fondoBlanco = await sharp(origen)
    .flatten({ background: { r: 255, g: 255, b: 255 } })
    .png()
    .toBuffer();
  for (const calidad of [50, 42, 34, 26]) {
    const { data, info } = await sharp(fondoBlanco)
      .resize(ancho, alto, { fit: 'cover', position: 'centre' })
      .webp({ quality: calidad, effort: 4, smartSubsample: true })
      .toBuffer({ resolveWithObject: true });
    if (data.length < MAX_IMAGEN_JUEGO_VARIANTE_BYTES) {
      return {
        contenido: Uint8Array.from(data),
        ancho: info.width,
        alto: info.height,
        bytes: data.length,
      };
    }
  }

  throw new BadRequestException(
    'No se pudo optimizar la imagen por debajo de 200 KB. Prueba con otra imagen.',
  );
}

/**
 * DEF-243: reproduce el recorte anterior a OBS-158, que partía de la foto reorientada y recodificada
 * a resolución completa. Es lo más lento del proceso, así que tiene un plazo que cancela libvips de
 * verdad. Si no alcanza, devuelve `null`: la foto se guarda sin buscar esa copia histórica (DEF-279).
 */
async function recodificarRecorteHistorico(
  buffer: Buffer,
  formato: 'jpeg' | 'webp',
  region: sharp.Region,
  plazoMs: number,
): Promise<Buffer | null> {
  const fin = performance.now() + plazoMs;
  // `timeout` de sharp solo admite segundos enteros; 0 significaría sin límite.
  const segundosRestantes = () => Math.floor((fin - performance.now()) / 1000);
  let segundos = segundosRestantes();
  if (segundos < 1) return null;

  // Escribe el intermedio de alta resolución en disco para no retenerlo en RAM.
  const carpeta = await mkdtemp(join(tmpdir(), 'apollo-imagen-'));
  try {
    const archivoOrientado = join(carpeta, `orientada.${formato}`);
    const orientada = sharp(buffer, {
      limitInputPixels: MAX_PIXELES_ENTRADA,
      failOn: 'error',
      sequentialRead: true,
    })
      .rotate()
      .timeout({ seconds: segundos });
    // DEF-259: optimizar la codificación retiene la foto completa en RAM y no cambia ningún píxel.
    if (formato === 'jpeg') orientada.jpeg({ optimiseCoding: false });
    await orientada.toFile(archivoOrientado);

    segundos = segundosRestantes();
    if (segundos < 1) return null;
    return await sharp(archivoOrientado, {
      limitInputPixels: MAX_PIXELES_ENTRADA,
      sequentialRead: true,
    })
      .extract(region)
      .resize(IMAGEN_JUEGO_ANCHO, IMAGEN_JUEGO_ALTO, { fit: 'cover', position: 'centre' })
      .webp({ quality: CALIDAD_WEBP })
      .timeout({ seconds: segundos })
      .toBuffer();
  } catch (error) {
    if (error instanceof Error && /timeout/i.test(error.message)) return null;
    throw error;
  } finally {
    await rm(carpeta, { recursive: true, force: true });
  }
}

/**
 * DEF-259: abre un WebP gigante ya reducido, sin materializarlo a resolución completa. Conserva la
 * orientación EXIF y deja detalle de sobra para la tarjeta de 960×720, también con zoom.
 */
async function reducirWebpGigante(
  buffer: Buffer,
  metadatos: sharp.Metadata,
): Promise<{ buffer: Buffer; metadatos: sharp.Metadata }> {
  const pixeles = (metadatos.width ?? 0) * (metadatos.height ?? 0);
  const ancho = Math.round((metadatos.width ?? 0) * Math.sqrt(PIXELES_WEBP_REDUCIDO / pixeles));
  const reducida = await sharp(buffer, {
    limitInputPixels: MAX_PIXELES_ENTRADA,
    failOn: 'error',
    sequentialRead: true,
  })
    .resize({ width: ancho })
    .withMetadata({ orientation: metadatos.orientation ?? 1 })
    .png({ compressionLevel: 1 })
    .toBuffer();
  return { buffer: reducida, metadatos: await sharp(reducida).metadata() };
}

const FORMATOS_PERMITIDOS = new Set(['jpeg', 'png', 'webp']);

function numeroFinito(valor: unknown): number | null {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : null;
  if (typeof valor === 'string' && valor.trim() !== '') {
    const n = Number(valor);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/**
 * Valida las coordenadas opcionales de recorte manual (normalizadas en [0, 1]).
 * Si no se envía ningún campo de recorte, retorna `undefined` para aplicar
 * recorte automático centrado.
 */
export function parsearRecorteOpcional(cuerpo: unknown): RecorteNormalizado | undefined {
  if (cuerpo === undefined || cuerpo === null) return undefined;
  if (typeof cuerpo !== 'object' || Array.isArray(cuerpo))
    throw new BadRequestException(MSJ_RECORTE_INVALIDO);

  const registro = cuerpo as Record<string, unknown>;
  const claves = ['x', 'y', 'ancho', 'alto'] as const;
  const presentes = claves.filter(
    (k) => registro[k] !== undefined && registro[k] !== null && registro[k] !== '',
  );
  if (presentes.length === 0) return undefined;
  if (presentes.length !== claves.length) throw new BadRequestException(MSJ_RECORTE_INVALIDO);

  const x = numeroFinito(registro.x);
  const y = numeroFinito(registro.y);
  const ancho = numeroFinito(registro.ancho);
  const alto = numeroFinito(registro.alto);
  if (x === null || y === null || ancho === null || alto === null)
    throw new BadRequestException(MSJ_RECORTE_INVALIDO);

  const tolerancia = 1e-4;
  if (
    x < 0 ||
    y < 0 ||
    x >= 1 ||
    y >= 1 ||
    ancho <= 0 ||
    alto <= 0 ||
    ancho > 1 + tolerancia ||
    alto > 1 + tolerancia ||
    x + ancho > 1 + tolerancia ||
    y + alto > 1 + tolerancia
  ) {
    throw new BadRequestException(MSJ_RECORTE_INVALIDO);
  }

  return { x, y, ancho: Math.min(ancho, 1 - x), alto: Math.min(alto, 1 - y) };
}

const decodificadorUtf8Estricto = new TextDecoder('utf-8', { fatal: true });

function repararNombreUtf8(nombre: string): string {
  // DEF-208: Multer/Busboy entrega `originalname` decodificado como latin1;
  // si los bytes forman UTF-8 válido (p. ej. "seÃ±alizaciÃ³n.jpg"), lo reparamos.
  let soloLatin1 = true;
  for (let i = 0; i < nombre.length; i++) {
    if (nombre.charCodeAt(i) > 0xff) {
      soloLatin1 = false;
      break;
    }
  }
  if (!soloLatin1) return nombre;
  try {
    return decodificadorUtf8Estricto.decode(Buffer.from(nombre, 'latin1'));
  } catch {
    return nombre;
  }
}

export function sanitizarNombreArchivo(nombre?: string): string {
  if (!nombre) return 'imagen.webp';
  const decodificado = repararNombreUtf8(nombre);
  const base = decodificado
    .replace(/^.*[/\\]/, '')
    .replace(/\p{Cc}/gu, '')
    .trim();
  if (!base) return 'imagen.webp';
  return base.slice(0, 255);
}

/**
 * Valida una imagen JPG/PNG/WebP de hasta 10 MB, aplica recorte automático
 * centrado (o el recorte manual indicado) a proporción 4:3 (960×720) y la
 * optimiza en formato WebP.
 */
export async function procesarImagenJuego(
  archivo: Pick<Express.Multer.File, 'buffer' | 'originalname'>,
  recorte?: RecorteNormalizado,
): Promise<ImagenJuegoProcesada> {
  if (!archivo?.buffer || archivo.buffer.length === 0) {
    throw new BadRequestException(MSJ_IMAGEN_INVALIDA);
  }
  if (archivo.buffer.length > MAX_IMAGEN_JUEGO_BYTES) {
    throw new BadRequestException(MSJ_IMAGEN_MUY_GRANDE);
  }

  let metadatos: sharp.Metadata;
  try {
    metadatos = await sharp(archivo.buffer, {
      limitInputPixels: MAX_PIXELES_ENTRADA,
      failOn: 'error',
    }).metadata();
  } catch (error) {
    if (error instanceof Error && /pixel limit/i.test(error.message)) {
      throw new BadRequestException(MSJ_IMAGEN_MUY_GRANDE_PIXELES);
    }
    throw new BadRequestException(MSJ_IMAGEN_INVALIDA);
  }

  if (!metadatos.format || !FORMATOS_PERMITIDOS.has(metadatos.format)) {
    throw new BadRequestException(MSJ_IMAGEN_FORMATO);
  }
  if (metadatos.pages && metadatos.pages > 1) {
    throw new BadRequestException(MSJ_IMAGEN_ANIMADA);
  }

  const pixeles = (metadatos.width ?? 0) * (metadatos.height ?? 0);

  return conLimiteImagen(pixeles, async () => {
    const inicio = performance.now();
    try {
      const entrada =
        metadatos.format === 'webp' && pixeles > MAX_PIXELES_RECODIFICACION_HISTORICA
          ? await reducirWebpGigante(archivo.buffer, metadatos)
          : { buffer: archivo.buffer, metadatos };
      const pipeline = sharp(entrada.buffer, {
        limitInputPixels: MAX_PIXELES_ENTRADA,
        failOn: 'error',
        sequentialRead: true,
      }).rotate();

      let region: sharp.Region | undefined;
      if (recorte) {
        const dims = dimensionesTrasRotacion(entrada.metadatos);
        if (!dims) throw new BadRequestException(MSJ_IMAGEN_INVALIDA);
        const left = Math.max(0, Math.min(dims.width - 1, Math.round(recorte.x * dims.width)));
        const top = Math.max(0, Math.min(dims.height - 1, Math.round(recorte.y * dims.height)));
        const width = Math.max(
          1,
          Math.min(dims.width - left, Math.round(recorte.ancho * dims.width)),
        );
        const height = Math.max(
          1,
          Math.min(dims.height - top, Math.round(recorte.alto * dims.height)),
        );
        region = { left, top, width, height };
        pipeline.extract(region);
      }

      // HT-21 + OBS-158: redimensiona una sola vez al tamaño máximo (960×720) en streaming
      // antes de generar las variantes WebP de PC y móvil, evitando materializar 108 MP en RAM.
      const origen = await pipeline
        .resize(IMAGEN_JUEGO_ANCHO, IMAGEN_JUEGO_ALTO, {
          fit: 'cover',
          position: 'centre',
        })
        .png({ compressionLevel: 1 })
        .toBuffer();

      const pc = await crearVarianteWebp(origen, IMAGEN_JUEGO_ANCHO, IMAGEN_JUEGO_ALTO);
      const movil = await crearVarianteWebp(
        origen,
        IMAGEN_JUEGO_ANCHO_MOVIL,
        IMAGEN_JUEGO_ALTO_MOVIL,
      );

      const sha256 = createHash('sha256').update(pc.contenido).digest('hex');
      const sha256Anteriores: string[] = [];

      // DEF-243: calcula la huella del WebP previo a HT-21 (quality: 82 sin effort/smartSubsample)
      // reutilizando el buffer 960×720 ya en memoria para mantener el límite de RAM de OBS-158.
      const legacyWebp = await sharp(origen).webp({ quality: CALIDAD_WEBP }).toBuffer();
      const sha256Legacy = createHash('sha256').update(legacyWebp).digest('hex');
      if (sha256Legacy !== sha256) {
        sha256Anteriores.push(sha256Legacy);
      }

      // El recorte anterior a OBS-158 partía de una imagen reorientada y recodificada.
      if (
        region &&
        pixeles <= MAX_PIXELES_RECODIFICACION_HISTORICA &&
        (metadatos.format === 'jpeg' || metadatos.format === 'webp')
      ) {
        const legacyRecorte = await recodificarRecorteHistorico(
          archivo.buffer,
          metadatos.format,
          region,
          Math.min(
            TIEMPO_MAXIMO_HUELLA_HISTORICA_MS,
            TIEMPO_OBJETIVO_TOTAL_MS - (performance.now() - inicio),
          ),
        );
        if (legacyRecorte) {
          const sha256LegacyRecorte = createHash('sha256').update(legacyRecorte).digest('hex');
          if (sha256LegacyRecorte !== sha256 && !sha256Anteriores.includes(sha256LegacyRecorte)) {
            sha256Anteriores.push(sha256LegacyRecorte);
          }
        }
      }

      if (pixeles >= UMBRAL_FOTO_GRANDE_PIXELES) {
        // Libera buffers temporales acumulados en libvips tras decodificar fotos de alta resolución.
        sharp.cache(false);
        sharp.cache({ memory: 32, files: 0, items: 10 });
      }

      return {
        ...pc,
        contenidoMovil: movil.contenido,
        formato: 'webp',
        anchoMovil: movil.ancho,
        altoMovil: movil.alto,
        bytesMovil: movil.bytes,
        sha256,
        sha256Anteriores,
        nombreOriginal: sanitizarNombreArchivo(archivo.originalname),
      };
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      if (error instanceof Error && /pixel limit/i.test(error.message)) {
        throw new BadRequestException(MSJ_IMAGEN_MUY_GRANDE_PIXELES);
      }
      throw new BadRequestException(MSJ_IMAGEN_INVALIDA);
    }
  });
}
