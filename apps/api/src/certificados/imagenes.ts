import { BadRequestException, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import sharp from 'sharp';
import { LOGOS_DIR } from '../empresas/empresas.service';

/** HU-57 (APO-262): imágenes del certificado (logo de la empresa y firmas). */

const registro = new Logger('CertificadosImagenes');

export const FIRMA_MAX_BYTES = 1024 * 1024;
export const MSJ_FIRMA_MUY_GRANDE = 'La imagen de la firma no puede superar 1 MB';
export const MSJ_FIRMA_FORMATO = 'La firma debe ser una imagen PNG o JPG';

/** Medida máxima con la que se guarda la firma: de sobra para 190×50 pt a 300 ppp. */
const FIRMA_ANCHO = 900;
const FIRMA_ALTO = 300;

/** URL del logo (HT-08: `/api/uploads/logos/<archivo>`) → ruta en disco, sin salir de LOGOS_DIR. */
export function rutaLogo(logoUrl: string) {
  const archivo = basename(logoUrl.split(/[?#]/)[0]);
  return /^[\w.-]+\.(png|svg)$/i.test(archivo) ? join(LOGOS_DIR, archivo) : null;
}

/**
 * Logo de la empresa en PNG para el PDF (pdf-lib no dibuja SVG). Si el archivo
 * falta o no se puede leer, el certificado sale con la razón social en su lugar.
 */
export async function cargarLogoPng(logoUrl: string | null | undefined) {
  const ruta = logoUrl ? rutaLogo(logoUrl) : null;
  if (!ruta) return null;
  try {
    const original = await readFile(ruta);
    return new Uint8Array(
      await sharp(original, { density: 300 })
        .resize({ width: 760, height: 248, fit: 'inside', withoutEnlargement: true })
        .png()
        .toBuffer(),
    );
  } catch (error) {
    registro.warn(`No se pudo leer el logo ${logoUrl}: ${(error as Error).message}`);
    return null;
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
