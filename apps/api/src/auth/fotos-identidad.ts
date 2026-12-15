import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import sharp from 'sharp';

export const MAX_FOTO_IDENTIDAD = 10 * 1024 * 1024;
export const MSJ_FOTO_IDENTIDAD_GRANDE = 'Cada foto debe pesar como máximo 10 MB.';
export const FOTOS_IDENTIDAD = ['anverso', 'reverso', 'selfie'] as const;
type Campo = (typeof FOTOS_IDENTIDAD)[number];
export type FotosIdentidad = Partial<Record<Campo, Express.Multer.File[]>>;

async function normalizar(buffer: Buffer, campo: Campo) {
  try {
    // Mantener el límite de píxeles de Sharp (≈268 MP), que admite cámaras de 108 y 200 MP.
    const imagen = sharp(buffer, { failOn: 'warning' });
    const { format, pages } = await imagen.metadata();
    if (!format || !['jpeg', 'png', 'webp'].includes(format) || (pages ?? 1) > 1) {
      throw new Error('Formato no admitido');
    }
    // Decodificar el contenido real, corregir la orientación y eliminar metadatos como GPS.
    return await imagen
      .rotate()
      .resize(4096, 4096, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 92 })
      .toBuffer();
  } catch {
    throw new BadRequestException(
      'Foto no válida (' + campo + '). Usa una imagen JPG, PNG o WebP.',
    );
  }
}

export async function prepararFotos(archivos?: FotosIdentidad) {
  const fotos = {} as Record<Campo, Uint8Array<ArrayBuffer>>;
  for (const campo of FOTOS_IDENTIDAD) {
    const lista = archivos?.[campo];
    if (lista?.length !== 1 || !lista[0].buffer?.length) {
      throw new BadRequestException(
        'Se requiere una foto para cada campo: anverso, reverso y selfie.',
      );
    }
    if (lista[0].buffer.length > MAX_FOTO_IDENTIDAD) {
      throw new PayloadTooLargeException(MSJ_FOTO_IDENTIDAD_GRANDE);
    }
    // En serie para acotar la memoria al procesar fotos de alta resolución.
    fotos[campo] = new Uint8Array(await normalizar(lista[0].buffer, campo));
  }
  return fotos;
}
