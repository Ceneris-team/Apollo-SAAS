import {
  conversionExcedioLimite,
  claveAudioTranscripcion,
  grupoAudioTranscripcion,
  rendicionesParaFuente,
} from './video-hls.worker';

describe('HT-12: rendiciones HLS', () => {
  it('DEF-192: no marca error mientras el trabajo terminó aunque pasaran 30 minutos', () => {
    const procesandoDesde = new Date('2026-12-21T12:00:00Z');
    expect(
      conversionExcedioLimite('FINISHED', procesandoDesde, Date.parse('2026-12-21T12:31:00Z')),
    ).toBe(false);
  });

  it('DEF-192: sí marca error si el trabajo sigue en progreso después de 30 minutos', () => {
    const procesandoDesde = new Date('2026-12-21T12:00:00Z');
    expect(
      conversionExcedioLimite('IN_PROGRESS', procesandoDesde, Date.parse('2026-12-21T12:31:00Z')),
    ).toBe(true);
  });

  it('genera tres perfiles adaptativos y limita el tamaño al video original', () => {
    const rendiciones = rendicionesParaFuente(640, 360);

    expect(rendiciones).toHaveLength(3);
    expect(rendiciones.map(({ sufijo }) => sufijo)).toEqual(['_480p', '_720p', '_1080p']);
    expect(rendiciones.map(({ bitrate }) => bitrate)).toEqual([400_000, 2_500_000, 5_000_000]);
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

  it('prepara un WAV mono de 16 kHz para transcribir videos MOV', () => {
    const grupo = grupoAudioTranscripcion('salidas-privadas', 'media/empresa/material/v1/');
    const salida = grupo.Outputs[0];

    expect(claveAudioTranscripcion('media/empresa/material/v1/')).toBe(
      'media/empresa/material/v1/audio_transcripcion.wav',
    );
    expect(grupo.OutputGroupSettings.FileGroupSettings.Destination).toBe(
      's3://salidas-privadas/media/empresa/material/v1/audio',
    );
    expect(salida.AudioDescriptions[0].CodecSettings).toEqual({
      Codec: 'WAV',
      WavSettings: { Format: 'RIFF', BitDepth: 16, Channels: 1, SampleRate: 16_000 },
    });
  });
});
