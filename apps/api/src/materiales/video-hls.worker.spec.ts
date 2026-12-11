import { rendicionesParaFuente } from './video-hls.worker';

describe('HT-12: rendiciones HLS', () => {
  it('genera tres perfiles adaptativos y limita el tamaño al video original', () => {
    const rendiciones = rendicionesParaFuente(640, 360);

    expect(rendiciones).toHaveLength(3);
    expect(rendiciones.map(({ sufijo }) => sufijo)).toEqual(['_480p', '_720p', '_1080p']);
    expect(rendiciones.map(({ bitrate }) => bitrate)).toEqual([900_000, 2_500_000, 5_000_000]);
    expect(rendiciones.every(({ ancho, alto }) => ancho <= 640 && alto <= 360)).toBe(true);
    expect(rendiciones.every(({ ancho, alto }) => ancho % 2 === 0 && alto % 2 === 0)).toBe(true);
  });

  it('conserva la resolución y relación de aspecto de una fuente 1080p', () => {
    const rendiciones = rendicionesParaFuente(1920, 1080);

    expect(rendiciones.map(({ ancho, alto }) => [ancho, alto])).toEqual([
      [852, 480],
      [1280, 720],
      [1920, 1080],
    ]);
  });

  it('rechaza metadatos de dimensiones inválidas', () => {
    expect(() => rendicionesParaFuente(0, 1080)).toThrow('El video no tiene dimensiones válidas.');
  });
});
