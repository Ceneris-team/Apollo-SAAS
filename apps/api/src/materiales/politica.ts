import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';

// GB decimal, igual que el límite visible de 1 GB.
export const MAX_ARCHIVO = 1_000_000_000;
export const PARTE_BYTES = 16 * 1024 * 1024;
export const FORMATOS = ['ppt', 'pptx', 'pdf', 'mp4', 'mov'] as const;
export function validarArchivo(nombre: string, bytes: number, hashes: string[], limite: number) {
  const extension = nombre.split('.').pop()?.toLowerCase();
  if (!extension || !(FORMATOS as readonly string[]).includes(extension)) {
    throw new BadRequestException('Formato no permitido. Usa PPT, PPTX, PDF, MP4 o MOV.');
  }
  if (!Number.isSafeInteger(bytes) || bytes <= 0)
    throw new BadRequestException('El archivo está vacío o su tamaño es inválido.');
  if (bytes > limite)
    throw new PayloadTooLargeException(
      `El tamaño máximo por archivo de tu empresa es ${limite.toLocaleString('es-PE')} bytes (${limite / 1_000_000} MB).`,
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
