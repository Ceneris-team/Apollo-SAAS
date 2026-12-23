import { BadRequestException, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { archivoLogo, leerLogoDeS3, rutaLogo as rutaLogoArchivo } from '../empresas/logos';

/** HU-57 (APO-262): imágenes del certificado (logo de la empresa y firmas). */

const registro = new Logger('CertificadosImagenes');

export const FIRMA_MAX_BYTES = 1024 * 1024;
export const MSJ_FIRMA_MUY_GRANDE = 'La imagen de la firma no puede superar 1 MB';
export const MSJ_FIRMA_FORMATO = 'La firma debe ser una imagen PNG o JPG';
export const MSJ_LOGO_NO_DISPONIBLE =
  'No se pudo cargar el logo de la empresa para el certificado.';

/** Medida máxima con la que se guarda la firma: de sobra para 190×50 pt a 300 ppp. */
const FIRMA_ANCHO = 900;
const FIRMA_ALTO = 300;

export async function firmaTieneTrazoVisible(png: Uint8Array | null) {
  if (!png?.length) return false;
  try {
    const visible = await sharp(Buffer.from(png), {
      limitInputPixels: 8_000_000,
      failOn: 'warning',
    })
      .flatten({ background: 'white' })
      .toBuffer();
    const { channels } = await sharp(visible).stats();
    return channels.some(({ min, max }) => max - min >= 16);
  } catch {
    return false;
  }
}

/** URL del logo (HT-08: `/api/uploads/logos/<archivo>`) → ruta en disco, sin salir de LOGOS_DIR. */
export function rutaLogo(logoUrl: string) {
  return rutaLogoArchivo(logoUrl);
}

async function leerLogo(logoUrl: string): Promise<Buffer> {
  const archivo = archivoLogo(logoUrl);
  const ruta = rutaLogo(logoUrl);
  if (!archivo || !ruta) throw new Error(`${MSJ_LOGO_NO_DISPONIBLE} (${logoUrl})`);
  try {
    return await readFile(ruta);
  } catch (errorLocal) {
    // DEF-94: en AWS el API que guarda el logo y el worker que genera el PDF
    // son tareas distintas; si no está en disco se recupera de S3.
    try {
      const enS3 = await leerLogoDeS3(archivo);
      if (enS3) return enS3;
    } catch (errorS3) {
      registro.warn(`No se pudo leer el logo ${logoUrl} de S3: ${(errorS3 as Error).message}`);
      throw errorS3;
    }
    registro.warn(`No se pudo leer el logo ${logoUrl}: ${(errorLocal as Error).message}`);
    throw new Error(`${MSJ_LOGO_NO_DISPONIBLE} (${logoUrl})`);
  }
}

/**
 * Logo de la empresa en PNG para el PDF (pdf-lib no dibuja SVG). Si la empresa
 * no tiene logo devuelve null; si tiene uno pero no se puede cargar, lanza un
 * error para no generar el certificado sin logo (DEF-94).
 */
export async function cargarLogoPng(logoUrl: string | null | undefined) {
  if (!logoUrl) return null;
  const original = await leerLogo(logoUrl);
  try {
    return new Uint8Array(
      await sharp(original, { density: 300 })
        .resize({ width: 760, height: 248, fit: 'inside', withoutEnlargement: true })
        .png()
        .toBuffer(),
    );
  } catch (error) {
    const detalle = error instanceof Error ? error.message : String(error);
    throw new Error(`${MSJ_LOGO_NO_DISPONIBLE} (${detalle})`);
  }
}

/**
 * Normaliza una imagen de firma subida por el administrador: solo PNG o JPG,
 * se recorta el margen vacío, se limita su medida y se guarda en PNG. El hash
 * es del PNG resultante, así que la misma firma siempre da el mismo hash.
 */
export async function normalizarFirma(archivo: Buffer) {
  if (archivo.length > FIRMA_MAX_BYTES) throw new BadRequestException(MSJ_FIRMA_MUY_GRANDE);
  let formato: string | undefined;
  try {
    formato = (await sharp(archivo).metadata()).format;
  } catch {
    throw new BadRequestException(MSJ_FIRMA_FORMATO);
  }
  if (formato !== 'png' && formato !== 'jpeg') throw new BadRequestException(MSJ_FIRMA_FORMATO);

  const base = sharp(archivo).rotate();
  let recortada: Buffer;
  try {
    recortada = await base.clone().trim({ threshold: 12 }).toBuffer();
  } catch {
    // Imagen de un solo color: no hay margen que quitar.
    recortada = await base.clone().toBuffer();
  }
  const { data, info } = await sharp(recortada)
    .resize({ width: FIRMA_ANCHO, height: FIRMA_ALTO, fit: 'inside', withoutEnlargement: true })
    .png({ compressionLevel: 9 })
    .toBuffer({ resolveWithObject: true });
  if (data.length > FIRMA_MAX_BYTES) throw new BadRequestException(MSJ_FIRMA_MUY_GRANDE);
  return {
    png: data,
    sha256: createHash('sha256').update(data).digest('hex'),
    ancho: info.width,
    alto: info.height,
  };
}
