import {
  extraerEtiquetasImagen,
  LIMITE_SUGERENCIAS_BANCO,
  normalizarTextoEtiquetas,
  sugerirImagenesPorEtiquetas,
  type CandidatoImagenBanco,
} from './etiquetas-banco';

describe('HU-32 · extracción y búsqueda de imágenes del banco por etiquetas', () => {
  it('normaliza textos en español quitando tildes, stopwords, números y duplicados', () => {
    expect(
      normalizarTextoEtiquetas('Foto de señalización eléctrica para tablero 123 con candado rojo'),
    ).toEqual(['senalizacion', 'electrica', 'tablero', 'candado', 'rojo']);
  });

  it('extrae etiquetas combinando descripción, nombre de archivo sin extensión y previas', () => {
    expect(
      extraerEtiquetasImagen({
        descripcion: 'Guantes dieléctricos aislantes',
        nombreOriginal: 'WhatsApp Image_guantes_aislantes.webp',
        etiquetasPrevias: ['epp', 'guantes'],
      }),
    ).toEqual(['epp', 'guantes', 'dielectricos', 'aislantes']);
  });

  it('sugiere exactamente las 6 imágenes más parecidas ordenadas por relevancia de etiquetas', () => {
    const base = new Date('2026-12-23T10:00:00Z').getTime();
    const banco: CandidatoImagenBanco[] = [
      {
        id: 'img-1',
        nombreOriginal: 'extintor.webp',
        descripcion: 'Extintor de CO2',
        etiquetas: ['extintor', 'incendio'],
        creadoEn: new Date(base + 1000),
      },
      {
        id: 'img-2',
        nombreOriginal: 'tablero-candado.webp',
        descripcion: 'Tablero eléctrico principal con candado',
        etiquetas: ['tablero', 'electrico', 'principal', 'candado'],
        creadoEn: new Date(base + 2000),
      },
      {
        id: 'img-3',
        nombreOriginal: 'casco.webp',
        descripcion: 'Casco dieléctrico',
        etiquetas: ['casco', 'dielectrico'],
        creadoEn: new Date(base + 3000),
      },
      {
        id: 'img-4',
        nombreOriginal: 'tablero-simple.webp',
        descripcion: 'Tablero eléctrico abierto',
        etiquetas: ['tablero', 'electrico', 'abierto'],
        creadoEn: new Date(base + 4000),
      },
      {
        id: 'img-5',
        nombreOriginal: 'candado-rojo.webp',
        descripcion: 'Candado rojo de bloqueo',
        etiquetas: ['candado', 'rojo', 'bloqueo'],
        creadoEn: new Date(base + 5000),
      },
      {
        id: 'img-6',
        nombreOriginal: 'guantes.webp',
        descripcion: 'Guantes de seguridad',
        etiquetas: ['guantes', 'seguridad'],
        creadoEn: new Date(base + 6000),
      },
      {
        id: 'img-7',
        nombreOriginal: 'electrica.webp',
        descripcion: 'Señalización eléctrica',
        // Simula imagen histórica sin etiquetas guardadas (backfill desde descripción).
        etiquetas: [],
        creadoEn: new Date(base + 7000),
      },
      {
        id: 'img-8',
        nombreOriginal: 'botas.webp',
        descripcion: 'Botas punta de acero',
        etiquetas: ['botas', 'punta', 'acero'],
        creadoEn: new Date(base + 8000),
      },
      {
        id: 'img-9',
        nombreOriginal: 'arnes.webp',
        descripcion: 'Arnés de altura',
        etiquetas: ['arnes', 'altura'],
        creadoEn: new Date(base + 9000),
      },
    ];

    const sugeridas = sugerirImagenesPorEtiquetas(
      banco,
      'Foto de un tablero eléctrico con candado de bloqueo',
    );

    expect(sugeridas).toHaveLength(LIMITE_SUGERENCIAS_BANCO);
    // img-2 coincide en tablero + electrico + candado (3 exactas = 9 pts)
    expect(sugeridas[0].id).toBe('img-2');
    // img-4 (tablero + electrico = 6 pts) e img-5 (candado + bloqueo = 6 pts) van en 2° y 3° lugar
    expect(new Set([sugeridas[1].id, sugeridas[2].id])).toEqual(new Set(['img-4', 'img-5']));
  });
});
