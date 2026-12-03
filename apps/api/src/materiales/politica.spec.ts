import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import {
  MAX_ARCHIVO,
  PARTE_BYTES,
  tiempoTransferenciaMs,
  validarArchivo,
  validarPartes,
} from './politica';

const hash = Buffer.alloc(32, 1).toString('base64');
describe('HU18: límites e integridad', () => {
  it.each(['ppt', 'pptx', 'pdf', 'mp4', 'mov'])('admite %s', (extension) => {
    expect(validarArchivo(`material.${extension.toUpperCase()}`, 10, [hash], MAX_ARCHIVO)).toBe(
      extension,
    );
  });
  it('admite exactamente 1 GB sin reservar un archivo gigante', () => {
    expect(
      validarArchivo(
        'video.mp4',
        MAX_ARCHIVO,
        Array(Math.ceil(MAX_ARCHIVO / PARTE_BYTES)).fill(hash),
        MAX_ARCHIVO,
      ),
    ).toBe('mp4');
  });
  it('rechaza un byte por encima del máximo e informa el límite', () => {
    expect(() => validarArchivo('video.mp4', MAX_ARCHIVO + 1, [], MAX_ARCHIVO)).toThrow(
      PayloadTooLargeException,
    );
  });
  it('DEF-09: el máximo es 5 GB y un archivo de 2 GB entra', () => {
    expect(MAX_ARCHIVO).toBe(5_000_000_000);
    const bytes = 2_000_000_000;
    expect(
      validarArchivo(
        'video.mp4',
        bytes,
        Array(Math.ceil(bytes / PARTE_BYTES)).fill(hash),
        MAX_ARCHIVO,
      ),
    ).toBe('mp4');
    expect(() => validarArchivo('video.mp4', MAX_ARCHIVO + 1, [], MAX_ARCHIVO)).toThrow(
      'El tamaño máximo por archivo de tu empresa es 5 GB.',
    );
    expect(() => validarArchivo('video.mp4', 1_500_000_000, [], 1_000_000_000)).toThrow('1 GB');
    expect(() => validarArchivo('video.mp4', 800_000_000, [], 750_000_000)).toThrow('750 MB');
  });

  it('DEF-09: el plazo de descarga crece con el tamaño', () => {
    expect(tiempoTransferenciaMs(1)).toBe(181_000);
    expect(tiempoTransferenciaMs(5_000_000_000)).toBe(1_180_000);
  });

  it('respeta un límite menor por empresa', () => {
    expect(() => validarArchivo('a.pdf', 101, [hash], 100)).toThrow('100 bytes');
  });
  it.each([0, -1, 1.5, NaN])('rechaza tamaño inválido %s', (bytes) => {
    expect(() => validarArchivo('a.pdf', bytes, [], MAX_ARCHIVO)).toThrow(BadRequestException);
  });
  it('rechaza una extensión camuflada', () => {
    expect(() => validarArchivo('a.pdf.exe', 10, [hash], MAX_ARCHIVO)).toThrow(BadRequestException);
  });
  it('exige un hash por cada parte', () => {
    expect(() => validarArchivo('a.pdf', PARTE_BYTES + 1, [hash], MAX_ARCHIVO)).toThrow(
      BadRequestException,
    );
  });
  const partes = () => [
    { numero: 1, bytes: PARTE_BYTES, etag: 'uno', checksum: hash },
    { numero: 2, bytes: 5, etag: 'dos', checksum: hash },
  ];
  it('acepta todas las partes confirmadas y la última parcial', () => {
    expect(() => validarPartes(partes(), PARTE_BYTES + 5, [hash, hash])).not.toThrow();
  });
  it('no finaliza una carga interrumpida', () => {
    expect(() => validarPartes(partes().slice(0, 1), PARTE_BYTES + 5, [hash, hash])).toThrow();
  });
  it.each(['numero', 'bytes', 'etag', 'checksum'])('rechaza alteración de %s', (campo) => {
    const p = partes();
    Object.assign(p[1], { [campo]: campo === 'numero' ? 1 : campo === 'bytes' ? 6 : '' });
    expect(() => validarPartes(p, PARTE_BYTES + 5, [hash, hash])).toThrow();
  });
});
