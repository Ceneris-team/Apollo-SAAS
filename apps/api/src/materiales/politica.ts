import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';

// HU-18 detalle 1: 5 GB (decimal) por defecto y como tope configurable por empresa.
export const MAX_ARCHIVO = 5_000_000_000;
export const PARTE_BYTES = 16 * 1024 * 1024;

/**
 * DEF-09: con archivos de hasta 5 GB un plazo fijo de 180 s no alcanza. Se
 * conservan los 180 s de base y se suma 1 s por cada 5 MB (≈ 5 MB/s como
 * velocidad mínima aceptable entre el worker y S3): 5 GB ≈ 20 minutos.
 */
export function tiempoTransferenciaMs(bytes: number) {
  return 180_000 + Math.ceil(Math.max(0, bytes) / 5_000_000) * 1000;
}
export const FORMATOS = ['ppt', 'pptx', 'pdf', 'mp4', 'mov'] as const;
/** Igual que en la pantalla de materiales: «5 GB», «750 MB», «1,5 MB» (OBS-24). */
export function tamanoLegible(bytes: number) {
  if (bytes >= 1_000_000_000)
    return `${(bytes / 1_000_000_000).toLocaleString('es-PE', { maximumFractionDigits: 2 })} GB`;
  if (bytes >= 1_000_000)
    return `${(bytes / 1_000_000).toLocaleString('es-PE', { maximumFractionDigits: 1 })} MB`;
  return `${bytes.toLocaleString('es-PE')} bytes`;
}

export function validarArchivo(nombre: string, bytes: number, hashes: string[], limite: number) {
  const extension = nombre.split('.').pop()?.toLowerCase();
  if (!extension || !(FORMATOS as readonly string[]).includes(extension)) {
    throw new BadRequestException('Formato no permitido. Usa PPT, PPTX, PDF, MP4 o MOV.');
  }
  if (!Number.isSafeInteger(bytes) || bytes <= 0)
    throw new BadRequestException('El archivo está vacío o su tamaño es inválido.');
  if (bytes > limite)
    throw new PayloadTooLargeException(
      `El tamaño máximo por archivo de tu empresa es ${tamanoLegible(limite)}.`,
    );
  if (
    hashes.length !== Math.ceil(bytes / PARTE_BYTES) ||
    hashes.some((h) => !/^[A-Za-z0-9+/]{43}=$/.test(h))
  ) {
    throw new BadRequestException(
      'La verificación del archivo está incompleta. Selecciónalo nuevamente.',
    );
  }
  return extension;
}

export function validarPartes(
  partes: { numero: number; bytes: number; etag: string; checksum?: string }[],
  bytes: number,
  hashes: string[],
) {
  if (partes.length !== hashes.length)
    throw new BadRequestException('Todavía faltan partes por subir.');
  for (let i = 0; i < partes.length; i++) {
    const p = partes[i];
    const esperado = Math.min(PARTE_BYTES, bytes - i * PARTE_BYTES);
    if (p.numero !== i + 1 || p.bytes !== esperado || !p.etag || p.checksum !== hashes[i]) {
      throw new BadRequestException('Las partes no coinciden con el archivo original.');
    }
  }
}
